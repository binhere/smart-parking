from collections.abc import Generator
from io import BytesIO
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.session import Base, get_db
from app.main import app
from app.services.detector import DetectionResult


def _make_dummy_jpeg_bytes() -> bytes:
    """Tao 1 anh JPEG 10x10 gia ngay trong RAM de gui vao API khi test."""
    buf = BytesIO()
    Image.new("RGB", (10, 10), color=(255, 255, 255)).save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    # 1. Tao database SQLite tam nam trong RAM (khong dung vao Postgres that)
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    # 2. Mock cac thanh phan ngoai (MinIO, Detector ONNX, OCR ONNX)
    mock_storage = MagicMock()
    mock_storage.bucket = "parking-images"
    mock_storage.check_connection.return_value = True
    mock_storage.upload_bytes.side_effect = lambda data, object_name, content_type="image/jpeg": (
        object_name
    )
    mock_storage.get_presigned_url.side_effect = (
        lambda object_name: f"http://localhost:9000/parking-images/{object_name}"
    )

    mock_detector = MagicMock()
    mock_detector.is_loaded = True
    mock_detector.detect.return_value = DetectionResult(
        confidence=0.92,
        bbox=(10, 20, 100, 80),
        plate_image_bytes=_make_dummy_jpeg_bytes(),
    )

    mock_ocr = MagicMock()
    mock_ocr.is_loaded = True
    mock_ocr.read.return_value = "59E121500"

    monkeypatch.setattr("app.main.engine", test_engine)
    monkeypatch.setattr("app.main.storage_service", mock_storage)
    monkeypatch.setattr("app.main.plate_detector", mock_detector)
    monkeypatch.setattr("app.main.plate_ocr", mock_ocr)
    monkeypatch.setattr("app.api.v1.routes_health.storage_service", mock_storage)
    monkeypatch.setattr("app.api.v1.routes_health.plate_detector", mock_detector)
    monkeypatch.setattr("app.api.v1.routes_health.plate_ocr", mock_ocr)
    monkeypatch.setattr("app.services.parking_service.storage_service", mock_storage)
    monkeypatch.setattr("app.services.parking_service.plate_detector", mock_detector)
    monkeypatch.setattr("app.services.parking_service.plate_ocr", mock_ocr)

    with TestClient(app) as test_client:
        test_client.mock_detector = mock_detector  # type: ignore[attr-defined]
        test_client.mock_ocr = mock_ocr  # type: ignore[attr-defined]
        test_client.mock_storage = mock_storage  # type: ignore[attr-defined]
        yield test_client

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)


def test_health_ok(client: TestClient) -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["storage"] == "connected"
    assert body["detector"] == "loaded"
    assert body["ocr"] == "loaded"


def test_detect_plate_uses_ocr_when_no_manual_plate(client: TestClient) -> None:
    res = client.post(
        "/api/v1/parking/detect",
        files={"file": ("bike.jpg", _make_dummy_jpeg_bytes(), "image/jpeg")},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["plate_number"] == "59E121500"
    assert body["confidence"] == 0.92
    assert body["bbox"] == {"x1": 10, "y1": 20, "x2": 100, "y2": 80}
    client.mock_ocr.read.assert_called_once()  # type: ignore[attr-defined]
    assert client.mock_storage.upload_bytes.call_count == 2  # type: ignore[attr-defined]


def test_detect_plate_manual_override_skips_ocr(client: TestClient) -> None:
    res = client.post(
        "/api/v1/parking/detect",
        files={"file": ("bike.jpg", _make_dummy_jpeg_bytes(), "image/jpeg")},
        data={"plate_number": "47-C1 056.44"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["plate_number"] == "47-C1 056.44"
    client.mock_ocr.read.assert_not_called()  # type: ignore[attr-defined]


def test_detect_rejects_non_image(client: TestClient) -> None:
    res = client.post(
        "/api/v1/parking/detect",
        files={"file": ("note.txt", b"not an image", "text/plain")},
    )
    assert res.status_code == 400


def test_detect_no_plate_found(client: TestClient) -> None:
    client.mock_detector.detect.return_value = None  # type: ignore[attr-defined]
    res = client.post(
        "/api/v1/parking/detect",
        files={"file": ("empty.jpg", _make_dummy_jpeg_bytes(), "image/jpeg")},
    )
    assert res.status_code == 422


def test_list_records_returns_saved_item(client: TestClient) -> None:
    client.post(
        "/api/v1/parking/detect",
        files={"file": ("bike.jpg", _make_dummy_jpeg_bytes(), "image/jpeg")},
    )
    res = client.get("/api/v1/parking/records?limit=10")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 1
    assert items[0]["plate_number"] == "59E121500"
    assert items[0]["confidence"] == 0.92

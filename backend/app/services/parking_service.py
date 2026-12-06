from uuid import uuid4

from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.db.models import ParkingRecord
from app.schemas.parking import BBoxSchema, ParkingRecordResponse
from app.services.detector import plate_detector
from app.services.ocr import plate_ocr
from app.services.storage import storage_service


class PlateNotFoundError(Exception):
    """Khong phat hien duoc bien so trong anh."""


def _to_response(record: ParkingRecord) -> ParkingRecordResponse:
    return ParkingRecordResponse(
        id=record.id,
        plate_number=record.plate_number,
        confidence=record.confidence,
        bbox=BBoxSchema(
            x1=record.bbox_x1,
            y1=record.bbox_y1,
            x2=record.bbox_x2,
            y2=record.bbox_y2,
        ),
        raw_image_key=record.raw_image_key,
        plate_image_key=record.plate_image_key,
        raw_image_url=storage_service.get_presigned_url(record.raw_image_key),
        plate_image_url=(
            storage_service.get_presigned_url(record.plate_image_key)
            if record.plate_image_key
            else None
        ),
        created_at=record.created_at,
    )


def process_vehicle_image(
    db: Session,
    image_bytes: bytes,
    content_type: str = "image/jpeg",
    plate_number: str | None = None,
) -> ParkingRecordResponse:
    # 1. Nhan dien & cat bien so bang ONNX CPU
    detection = plate_detector.detect(image_bytes)
    if detection is None:
        raise PlateNotFoundError("No license plate detected in the uploaded image.")

    # 2. Doc chu bien so bang PaddleOCR neu nguoi dung khong nhap tay
    manual_plate = plate_number.strip() if plate_number and plate_number.strip() else None
    resolved_plate = manual_plate or plate_ocr.read(detection.plate_image_bytes)

    # 3. Luu anh goc + anh crop bien so len MinIO voi ten duy nhat
    file_id = uuid4().hex
    raw_key = f"raw/{file_id}.jpg"
    plate_key = f"plates/{file_id}.jpg"

    storage_service.upload_bytes(image_bytes, raw_key, content_type=content_type)
    storage_service.upload_bytes(detection.plate_image_bytes, plate_key, content_type="image/jpeg")

    # 4. Luu thong tin ban ghi vao PostgreSQL
    x1, y1, x2, y2 = detection.bbox
    record = ParkingRecord(
        plate_number=resolved_plate,
        confidence=detection.confidence,
        bbox_x1=x1,
        bbox_y1=y1,
        bbox_x2=x2,
        bbox_y2=y2,
        raw_image_key=raw_key,
        plate_image_key=plate_key,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return _to_response(record)


def list_records(db: Session, limit: int = 20) -> list[ParkingRecordResponse]:
    records = (
        db.query(ParkingRecord)
        .order_by(desc(ParkingRecord.created_at), desc(ParkingRecord.id))
        .limit(limit)
        .all()
    )
    return [_to_response(r) for r in records]

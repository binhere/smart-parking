from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.db.models import ParkingRecord
from app.schemas.parking import BBoxSchema, ParkingRecordResponse
from app.services.detector import plate_detector
from app.services.ocr import plate_ocr
from app.services.storage import storage_service


class PlateNotFoundError(Exception):
    """Khong phat hien duoc khung bien so trong anh."""


class PlateUnreadableError(Exception):
    """Phat hien duoc khung bien so nhung OCR khong doc duoc chu khi EXIT."""


class VehicleAlreadyInsideError(Exception):
    """Bien so nay dang co 1 luot ENTRY chua ra khoi bai."""


class ActiveEntryNotFoundError(Exception):
    """Khong tim thay luot ENTRY dang mo khop bien so de cho xe ra."""


def _to_response(record: ParkingRecord) -> ParkingRecordResponse:
    exit_bbox = (
        BBoxSchema(
            x1=record.exit_bbox_x1,
            y1=record.exit_bbox_y1,
            x2=record.exit_bbox_x2,
            y2=record.exit_bbox_y2,
        )
        if record.exit_bbox_x1 is not None
        and record.exit_bbox_y1 is not None
        and record.exit_bbox_x2 is not None
        and record.exit_bbox_y2 is not None
        else None
    )

    return ParkingRecordResponse(
        id=record.id,
        plate_number=record.plate_number,
        status=record.status,  # type: ignore[arg-type]
        entry_confidence=record.entry_confidence,
        entry_bbox=BBoxSchema(
            x1=record.entry_bbox_x1,
            y1=record.entry_bbox_y1,
            x2=record.entry_bbox_x2,
            y2=record.entry_bbox_y2,
        ),
        entry_raw_key=record.entry_raw_key,
        entry_plate_key=record.entry_plate_key,
        entry_raw_url=storage_service.get_presigned_url(record.entry_raw_key),
        entry_plate_url=(
            storage_service.get_presigned_url(record.entry_plate_key)
            if record.entry_plate_key
            else None
        ),
        entry_at=record.entry_at,
        exit_confidence=record.exit_confidence,
        exit_bbox=exit_bbox,
        exit_raw_key=record.exit_raw_key,
        exit_plate_key=record.exit_plate_key,
        exit_raw_url=(
            storage_service.get_presigned_url(record.exit_raw_key)
            if record.exit_raw_key
            else None
        ),
        exit_plate_url=(
            storage_service.get_presigned_url(record.exit_plate_key)
            if record.exit_plate_key
            else None
        ),
        exit_at=record.exit_at,
        duration_minutes=record.duration_minutes,
    )


def _compute_duration_minutes(entry_at: datetime, exit_at: datetime) -> int:
    start = entry_at if entry_at.tzinfo is not None else entry_at.replace(tzinfo=UTC)
    end = exit_at if exit_at.tzinfo is not None else exit_at.replace(tzinfo=UTC)
    seconds = max(0.0, (end - start).total_seconds())
    return round(seconds / 60)


def process_entry(
    db: Session,
    image_bytes: bytes,
    content_type: str = "image/jpeg",
    plate_number: str | None = None,
) -> ParkingRecordResponse:
    """Xu ly xe vao bai (ENTRY): Detect -> OCR -> chong trung -> luu MinIO & DB."""
    detection = plate_detector.detect(image_bytes)
    if detection is None:
        raise PlateNotFoundError("No license plate detected in the uploaded image.")

    manual_plate = plate_number.strip().upper() if plate_number and plate_number.strip() else None
    resolved_plate = manual_plate or plate_ocr.read(detection.plate_image_bytes)

    if resolved_plate:
        existing = (
            db.query(ParkingRecord)
            .filter(
                ParkingRecord.plate_number == resolved_plate,
                ParkingRecord.status == "ENTRY",
            )
            .first()
        )
        if existing is not None:
            raise VehicleAlreadyInsideError(
                f"Vehicle '{resolved_plate}' is already inside the parking lot "
                f"(record #{existing.id})."
            )

    file_id = uuid4().hex
    entry_raw_key = f"entry/raw/{file_id}.jpg"
    entry_plate_key = f"entry/plates/{file_id}.jpg"

    storage_service.upload_bytes(image_bytes, entry_raw_key, content_type=content_type)
    storage_service.upload_bytes(
        detection.plate_image_bytes, entry_plate_key, content_type="image/jpeg"
    )

    x1, y1, x2, y2 = detection.bbox
    record = ParkingRecord(
        plate_number=resolved_plate,
        status="ENTRY",
        entry_confidence=detection.confidence,
        entry_bbox_x1=x1,
        entry_bbox_y1=y1,
        entry_bbox_x2=x2,
        entry_bbox_y2=y2,
        entry_raw_key=entry_raw_key,
        entry_plate_key=entry_plate_key,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return _to_response(record)


def process_exit(
    db: Session,
    image_bytes: bytes,
    content_type: str = "image/jpeg",
    plate_number: str | None = None,
) -> ParkingRecordResponse:
    """Xu ly xe ra bai (EXIT): Detect -> OCR -> khop luot ENTRY -> luu anh ra -> tra du 4 anh."""
    detection = plate_detector.detect(image_bytes)
    if detection is None:
        raise PlateNotFoundError("No license plate detected in the uploaded image.")

    manual_plate = plate_number.strip().upper() if plate_number and plate_number.strip() else None
    resolved_plate = manual_plate or plate_ocr.read(detection.plate_image_bytes)
    if not resolved_plate:
        raise PlateUnreadableError(
            "License plate detected but OCR could not read characters. "
            "Please enter plate_number manually."
        )

    record = (
        db.query(ParkingRecord)
        .filter(
            ParkingRecord.plate_number == resolved_plate,
            ParkingRecord.status == "ENTRY",
        )
        .order_by(desc(ParkingRecord.entry_at), desc(ParkingRecord.id))
        .first()
    )
    if record is None:
        raise ActiveEntryNotFoundError(
            f"No active ENTRY record found for plate '{resolved_plate}'."
        )

    file_id = uuid4().hex
    exit_raw_key = f"exit/raw/{file_id}.jpg"
    exit_plate_key = f"exit/plates/{file_id}.jpg"

    storage_service.upload_bytes(image_bytes, exit_raw_key, content_type=content_type)
    storage_service.upload_bytes(
        detection.plate_image_bytes, exit_plate_key, content_type="image/jpeg"
    )

    ex1, ey1, ex2, ey2 = detection.bbox
    now_utc = datetime.now(UTC)
    record.status = "EXIT"
    record.exit_confidence = detection.confidence
    record.exit_bbox_x1 = ex1
    record.exit_bbox_y1 = ey1
    record.exit_bbox_x2 = ex2
    record.exit_bbox_y2 = ey2
    record.exit_raw_key = exit_raw_key
    record.exit_plate_key = exit_plate_key
    record.exit_at = now_utc
    record.duration_minutes = _compute_duration_minutes(record.entry_at, now_utc)

    db.commit()
    db.refresh(record)

    return _to_response(record)


def list_records(
    db: Session,
    limit: int = 20,
    status: str | None = None,
    plate: str | None = None,
) -> list[ParkingRecordResponse]:
    query = db.query(ParkingRecord)
    if status:
        query = query.filter(ParkingRecord.status == status.upper())
    if plate and plate.strip():
        query = query.filter(ParkingRecord.plate_number.ilike(f"%{plate.strip()}%"))

    records = (
        query.order_by(desc(ParkingRecord.entry_at), desc(ParkingRecord.id))
        .limit(limit)
        .all()
    )
    return [_to_response(r) for r in records]

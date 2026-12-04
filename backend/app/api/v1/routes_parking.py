from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.parking import ParkingRecordResponse
from app.services.parking_service import (
    PlateNotFoundError,
    list_records,
    process_vehicle_image,
)

router = APIRouter(prefix="/parking", tags=["Parking"])


@router.post(
    "/detect",
    response_model=ParkingRecordResponse,
    status_code=status.HTTP_201_CREATED,
)
async def detect_license_plate(
    file: UploadFile = File(..., description="Anh chup xe may chua bien so"),
    plate_number: str | None = Form(default=None, description="Bien so nhap tay (tuy chon)"),
    db: Session = Depends(get_db),
) -> ParkingRecordResponse:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must be an image.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    try:
        return process_vehicle_image(
            db=db,
            image_bytes=image_bytes,
            content_type=file.content_type,
            plate_number=plate_number,
        )
    except PlateNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc


@router.get("/records", response_model=list[ParkingRecordResponse])
def get_parking_records(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[ParkingRecordResponse]:
    return list_records(db=db, limit=limit)

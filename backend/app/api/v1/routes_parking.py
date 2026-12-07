from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.parking import ParkingRecordResponse
from app.services.parking_service import (
    ActiveEntryNotFoundError,
    PlateNotFoundError,
    PlateUnreadableError,
    VehicleAlreadyInsideError,
    list_records,
    process_entry,
    process_exit,
)

router = APIRouter(prefix="/parking", tags=["Parking"])


async def _read_image_upload(file: UploadFile) -> tuple[bytes, str]:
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
    return image_bytes, file.content_type


@router.post(
    "/entry",
    response_model=ParkingRecordResponse,
    status_code=status.HTTP_201_CREATED,
)
async def vehicle_entry(
    file: UploadFile = File(..., description="Anh chup xe may tai cong vao"),
    plate_number: str | None = Form(default=None, description="Bien so nhap tay (tuy chon)"),
    db: Session = Depends(get_db),
) -> ParkingRecordResponse:
    image_bytes, content_type = await _read_image_upload(file)
    try:
        return process_entry(
            db=db,
            image_bytes=image_bytes,
            content_type=content_type,
            plate_number=plate_number,
        )
    except PlateNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except VehicleAlreadyInsideError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.post(
    "/exit",
    response_model=ParkingRecordResponse,
    status_code=status.HTTP_200_OK,
)
async def vehicle_exit(
    file: UploadFile = File(..., description="Anh chup xe may tai cong ra"),
    plate_number: str | None = Form(default=None, description="Bien so nhap tay (tuy chon)"),
    db: Session = Depends(get_db),
) -> ParkingRecordResponse:
    image_bytes, content_type = await _read_image_upload(file)
    try:
        return process_exit(
            db=db,
            image_bytes=image_bytes,
            content_type=content_type,
            plate_number=plate_number,
        )
    except (PlateNotFoundError, PlateUnreadableError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except ActiveEntryNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


@router.get("/records", response_model=list[ParkingRecordResponse])
def get_parking_records(
    limit: int = Query(default=20, ge=1, le=100),
    record_status: Literal["ENTRY", "EXIT"] | None = Query(default=None, alias="status"),
    plate: str | None = Query(default=None, description="Loc theo ma bien so"),
    db: Session = Depends(get_db),
) -> list[ParkingRecordResponse]:
    return list_records(db=db, limit=limit, status=record_status, plate=plate)

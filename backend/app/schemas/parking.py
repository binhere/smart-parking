from datetime import datetime

from pydantic import BaseModel


class BBoxSchema(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int


class ParkingRecordResponse(BaseModel):
    id: int
    plate_number: str | None
    confidence: float
    bbox: BBoxSchema
    raw_image_key: str
    plate_image_key: str | None
    raw_image_url: str
    plate_image_url: str | None
    created_at: datetime

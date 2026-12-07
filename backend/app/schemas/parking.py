from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class BBoxSchema(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int


class ParkingRecordResponse(BaseModel):
    id: int
    plate_number: str | None
    status: Literal["ENTRY", "EXIT"]

    # Luc vao (ENTRY)
    entry_confidence: float
    entry_bbox: BBoxSchema
    entry_raw_key: str
    entry_plate_key: str | None
    entry_raw_url: str
    entry_plate_url: str | None
    entry_at: datetime

    # Luc ra (EXIT) — du 4 link anh + exit_confidence + exit_bbox de bao ve doi chieu
    exit_confidence: float | None = None
    exit_bbox: BBoxSchema | None = None
    exit_raw_key: str | None = None
    exit_plate_key: str | None = None
    exit_raw_url: str | None = None
    exit_plate_url: str | None = None
    exit_at: datetime | None = None
    duration_minutes: int | None = None

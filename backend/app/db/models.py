from datetime import datetime

from sqlalchemy import DateTime, Float, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ParkingRecord(Base):
    __tablename__ = "parking_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    plate_number: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    status: Mapped[str] = mapped_column(
        String(16),
        default="ENTRY",
        server_default="ENTRY",
        nullable=False,
        index=True,
    )

    # Thong tin luc vao (ENTRY)
    entry_confidence: Mapped[float] = mapped_column(Float, nullable=False)
    entry_bbox_x1: Mapped[int] = mapped_column(Integer, nullable=False)
    entry_bbox_y1: Mapped[int] = mapped_column(Integer, nullable=False)
    entry_bbox_x2: Mapped[int] = mapped_column(Integer, nullable=False)
    entry_bbox_y2: Mapped[int] = mapped_column(Integer, nullable=False)
    entry_raw_key: Mapped[str] = mapped_column(String(255), nullable=False)
    entry_plate_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    entry_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Thong tin luc ra (EXIT)
    exit_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    exit_bbox_x1: Mapped[int | None] = mapped_column(Integer, nullable=True)
    exit_bbox_y1: Mapped[int | None] = mapped_column(Integer, nullable=True)
    exit_bbox_x2: Mapped[int | None] = mapped_column(Integer, nullable=True)
    exit_bbox_y2: Mapped[int | None] = mapped_column(Integer, nullable=True)
    exit_raw_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    exit_plate_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    exit_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)

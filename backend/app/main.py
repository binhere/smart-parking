from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.routes_health import router as health_router
from app.api.v1.routes_parking import router as parking_router
from app.core.config import settings
from app.db import models  # noqa: F401 - nap model de Base biet cac bang can tao
from app.db.migrations import migrate_parking_records
from app.db.session import Base, engine
from app.services.detector import plate_detector
from app.services.ocr import plate_ocr
from app.services.storage import storage_service


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    # Nang cap bang cu (neu co), tao bang moi, tao bucket MinIO va nap Detector + OCR
    migrate_parking_records(engine)
    Base.metadata.create_all(bind=engine)
    storage_service.init_bucket_if_not_exists()
    plate_detector.load()
    plate_ocr.load()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(parking_router, prefix="/api/v1")

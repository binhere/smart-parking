from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.services.detector import plate_detector
from app.services.ocr import plate_ocr
from app.services.storage import storage_service

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database connection failed: {exc}") from exc

    try:
        if not storage_service.check_connection():
            raise RuntimeError(f"Bucket '{storage_service.bucket}' not found")
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"MinIO connection failed: {exc}") from exc

    if not plate_detector.is_loaded:
        raise HTTPException(status_code=503, detail="Detector ONNX model is not loaded")

    if not plate_ocr.is_loaded:
        raise HTTPException(status_code=503, detail="OCR ONNX model is not loaded")

    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database": "connected",
        "storage": "connected",
        "detector": "loaded",
        "ocr": "loaded",
    }

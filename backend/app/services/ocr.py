import os
import re
from io import BytesIO
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from app.core.config import settings


class PlateOCR:
    """Doc ky tu bien so 2 dong Viet Nam bang PaddleOCR PP-OCRv6 (engine=onnxruntime)."""

    def __init__(
        self,
        det_model_name: str | None = None,
        rec_model_name: str | None = None,
        det_model_dir: str | Path | None = None,
        rec_model_dir: str | Path | None = None,
    ) -> None:
        self.det_model_name = det_model_name or settings.OCR_DET_MODEL_NAME
        self.rec_model_name = rec_model_name or settings.OCR_REC_MODEL_NAME
        self.det_model_dir = Path(det_model_dir or settings.OCR_DET_MODEL_DIR)
        self.rec_model_dir = Path(rec_model_dir or settings.OCR_REC_MODEL_DIR)
        self._ocr: Any = None

    @property
    def is_loaded(self) -> bool:
        return self._ocr is not None

    def load(self) -> None:
        """Nap 2 model PP-OCRv6 ONNX offline vao RAM 1 lan duy nhat."""
        if not self.det_model_dir.is_dir():
            raise FileNotFoundError(f"OCR det model dir not found: {self.det_model_dir}")
        if not self.rec_model_dir.is_dir():
            raise FileNotFoundError(f"OCR rec model dir not found: {self.rec_model_dir}")

        os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")
        from paddleocr import PaddleOCR

        self._ocr = PaddleOCR(
            text_detection_model_name=self.det_model_name,
            text_detection_model_dir=str(self.det_model_dir),
            text_recognition_model_name=self.rec_model_name,
            text_recognition_model_dir=str(self.rec_model_dir),
            engine="onnxruntime",
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False,
        )

    def read(self, plate_image_bytes: bytes, normalize: bool = True) -> str | None:
        """Doc chuoi bien so tu anh da crop (sap xep dong tren -> dong duoi)."""
        if self._ocr is None:
            self.load()

        plate_img = Image.open(BytesIO(plate_image_bytes)).convert("RGB")
        w, h = plate_img.size
        if w < 160:
            scale = 160 / w
            plate_img = plate_img.resize(
                (round(w * scale), round(h * scale)),
                Image.Resampling.BICUBIC,
            )

        img_bgr = np.asarray(plate_img)[:, :, ::-1].copy()
        results = list(self._ocr.predict(img_bgr))
        if not results:
            return None

        res = results[0]
        texts = res.get("rec_texts", []) if isinstance(res, dict) else getattr(res, "rec_texts", [])
        polys = res.get("dt_polys", []) if isinstance(res, dict) else getattr(res, "dt_polys", [])
        if not texts:
            return None

        items: list[tuple[float, str]] = []
        for idx, text in enumerate(texts):
            poly = polys[idx] if idx < len(polys) else None
            y_center = float(np.mean([pt[1] for pt in poly])) if poly is not None else float(idx)
            items.append((y_center, str(text)))

        items.sort(key=lambda x: x[0])
        pattern = r"[^A-Z0-9]" if normalize else r"[^A-Z0-9.-]"
        cleaned_parts = [
            clean for _, text in items if (clean := re.sub(pattern, "", text.upper()))
        ]
        if not cleaned_parts:
            return None

        sep = "" if normalize else " "
        return sep.join(cleaned_parts)


plate_ocr = PlateOCR()

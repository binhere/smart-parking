from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

from app.core.config import settings


@dataclass(frozen=True)
class DetectionResult:
    confidence: float
    bbox: tuple[int, int, int, int]  # (x1, y1, x2, y2) tren anh goc
    plate_image_bytes: bytes


class PlateDetector:
    """Chay suy luan YOLO26n ONNX (da tich hop nms=True) tren CPU."""

    def __init__(
        self,
        model_path: str | Path | None = None,
        conf_threshold: float | None = None,
    ) -> None:
        self.model_path = Path(model_path or settings.MODEL_PATH)
        self.conf_threshold = (
            conf_threshold if conf_threshold is not None else settings.DETECTION_CONF_THRESHOLD
        )
        self._session: ort.InferenceSession | None = None
        self._input_name: str = ""
        self._input_h: int = 480
        self._input_w: int = 480

    @property
    def is_loaded(self) -> bool:
        return self._session is not None

    def load(self) -> None:
        """Nap file best.onnx vao RAM 1 lan duy nhat."""
        if not self.model_path.is_file():
            raise FileNotFoundError(f"ONNX model not found: {self.model_path}")

        self._session = ort.InferenceSession(
            str(self.model_path),
            providers=["CPUExecutionProvider"],
        )
        input_meta = self._session.get_inputs()[0]
        self._input_name = input_meta.name
        _, _, self._input_h, self._input_w = input_meta.shape

    def detect(self, image_bytes: bytes) -> DetectionResult | None:
        """Phat hien bien so co do tin cay cao nhat va tra ve anh da crop."""
        if self._session is None:
            self.load()
        assert self._session is not None

        orig_img = Image.open(BytesIO(image_bytes)).convert("RGB")
        orig_w, orig_h = orig_img.size

        # 1. Letterbox giu nguyen ti le anh goc
        scale = min(self._input_w / orig_w, self._input_h / orig_h)
        new_w, new_h = round(orig_w * scale), round(orig_h * scale)
        pad_x = (self._input_w - new_w) // 2
        pad_y = (self._input_h - new_h) // 2

        resized = orig_img.resize((new_w, new_h), Image.Resampling.BILINEAR)
        canvas = Image.new("RGB", (self._input_w, self._input_h), (114, 114, 114))
        canvas.paste(resized, (pad_x, pad_y))

        tensor = np.asarray(canvas, dtype=np.float32) / 255.0
        tensor = np.transpose(tensor, (2, 0, 1))[None, ...]

        # 2. Chay inference -> output shape (1, 300, 6): [x1, y1, x2, y2, conf, class_id]
        raw_out = self._session.run(None, {self._input_name: tensor})[0]
        preds = raw_out[0]
        valid = preds[preds[:, 4] >= self.conf_threshold]
        if len(valid) == 0:
            return None

        # 3. Lay bien so co confidence cao nhat & quy doi toa do ve anh goc
        best = valid[int(np.argmax(valid[:, 4]))]
        x1 = max(0, min(orig_w, round(float((best[0] - pad_x) / scale))))
        y1 = max(0, min(orig_h, round(float((best[1] - pad_y) / scale))))
        x2 = max(0, min(orig_w, round(float((best[2] - pad_x) / scale))))
        y2 = max(0, min(orig_h, round(float((best[3] - pad_y) / scale))))
        if x2 <= x1 or y2 <= y1:
            return None

        # 4. Crop vung bien so va xuat JPEG bytes
        crop_buf = BytesIO()
        orig_img.crop((x1, y1, x2, y2)).save(crop_buf, format="JPEG", quality=95)

        return DetectionResult(
            confidence=round(float(best[4]), 4),
            bbox=(x1, y1, x2, y2),
            plate_image_bytes=crop_buf.getvalue(),
        )


plate_detector = PlateDetector()

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Tim file .env o thu muc goc du an (D:\AI_CICD\.env) khi chay local
ROOT_ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    APP_NAME: str = "Smart Parking API"
    APP_VERSION: str = "0.1.0"

    # PostgreSQL
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "smart_parking"

    # MinIO
    MINIO_HOST: str = "localhost"
    MINIO_API_PORT: int = 9000
    MINIO_PUBLIC_ENDPOINT: str | None = None
    MINIO_ROOT_USER: str = "minioadmin"
    MINIO_ROOT_PASSWORD: str = "minioadmin"
    MINIO_BUCKET: str = "parking-images"
    MINIO_SECURE: bool = False

    # Model (Detector + OCR)
    MODEL_PATH: str = str(Path(__file__).resolve().parents[3] / "models" / "detector" / "best.onnx")
    DETECTION_CONF_THRESHOLD: float = 0.4
    OCR_DET_MODEL_NAME: str = "PP-OCRv6_tiny_det"
    OCR_REC_MODEL_NAME: str = "PP-OCRv6_tiny_rec"
    OCR_DET_MODEL_DIR: str = str(
        Path(__file__).resolve().parents[3] / "models" / "ocr" / "PP-OCRv6_tiny_det_onnx"
    )
    OCR_REC_MODEL_DIR: str = str(
        Path(__file__).resolve().parents[3] / "models" / "ocr" / "PP-OCRv6_tiny_rec_onnx"
    )

    # CORS (danh sach origin duoc phep goi API, ngan cach bang dau phay)
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def DATABASE_URL(self) -> str:
        return (
            f"postgresql+psycopg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )

    @property
    def MINIO_ENDPOINT(self) -> str:
        return f"{self.MINIO_HOST}:{self.MINIO_API_PORT}"

    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_FILE) if ROOT_ENV_FILE.is_file() else None,
        extra="ignore",
    )


settings = Settings()

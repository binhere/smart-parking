from datetime import timedelta
from io import BytesIO

from minio import Minio

from app.core.config import settings


class StorageService:
    def __init__(self) -> None:
        self.bucket = settings.MINIO_BUCKET
        # Client noi bo (trong Docker la minio:9000) dung de upload & kiem tra ket noi
        self.client = Minio(
            endpoint=settings.MINIO_ENDPOINT,
            access_key=settings.MINIO_ROOT_USER,
            secret_key=settings.MINIO_ROOT_PASSWORD,
            secure=settings.MINIO_SECURE,
        )

        # Client cong khai (VD: localhost:9000) dung de ky presigned URL cho trinh duyet
        # region="us-east-1" giup ky offline, khong goi mang ra public endpoint tu container
        public_endpoint = settings.MINIO_PUBLIC_ENDPOINT or settings.MINIO_ENDPOINT
        if public_endpoint != settings.MINIO_ENDPOINT:
            self.public_client = Minio(
                endpoint=public_endpoint,
                access_key=settings.MINIO_ROOT_USER,
                secret_key=settings.MINIO_ROOT_PASSWORD,
                secure=settings.MINIO_SECURE,
                region="us-east-1",
            )
        else:
            self.public_client = self.client

    def init_bucket_if_not_exists(self) -> None:
        """Kiem tra bucket da ton tai chua; neu chua thi tu dong tao moi."""
        if not self.client.bucket_exists(self.bucket):
            self.client.make_bucket(self.bucket)

    def upload_bytes(
        self,
        data: bytes,
        object_name: str,
        content_type: str = "image/jpeg",
    ) -> str:
        """Upload du lieu anh (dang bytes) len MinIO va tra ve object_name."""
        self.client.put_object(
            bucket_name=self.bucket,
            object_name=object_name,
            data=BytesIO(data),
            length=len(data),
            content_type=content_type,
        )
        return object_name

    def get_presigned_url(self, object_name: str, expires_hours: int = 1) -> str:
        """Tao link xem anh tam thoi (co thoi han) tu MinIO."""
        return self.public_client.presigned_get_object(
            bucket_name=self.bucket,
            object_name=object_name,
            expires=timedelta(hours=expires_hours),
        )

    def check_connection(self) -> bool:
        """Kiem tra ket noi toi MinIO va bucket co san sang khong."""
        return self.client.bucket_exists(self.bucket)


storage_service = StorageService()

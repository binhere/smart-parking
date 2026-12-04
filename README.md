```text
smart-parking/
├── .github/
│   └── workflows/
│       ├── ci.yml                  # Chạy trên PR & push: lint, test backend/frontend, build test
│       └── cd.yml                  # Chạy khi push vào main: build & push Docker image -> deploy local
│
├── backend/                        # FastAPI service (API + Inference + Postgres + MinIO)
│   ├── app/
│   │   ├── main.py                 # Entrypoint FastAPI + /health endpoint
│   │   ├── core/
│   │   │   ├── config.py           # Đọc biến môi trường (Pydantic Settings)
│   │   │   └── logging.py          # Structured logging
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── routes_parking.py   # POST /check-in, /check-out, GET /records
│   │   │       └── routes_health.py    # GET /health, /ready (cho Docker & CD healthcheck)
│   │   ├── db/
│   │   │   ├── session.py          # SQLAlchemy engine & session
│   │   │   └── models.py           # Bảng parking_records (plate, image_key, time_in/out...)
│   │   ├── services/
│   │   │   ├── detector.py         # Load model (ONNX/PT) phát hiện & crop biển số
│   │   │   ├── storage.py          # Upload / presigned URL với MinIO
│   │   │   └── parking_service.py  # Business logic check-in/out
│   │   └── schemas/
│   │       └── parking.py          # Pydantic request/response schemas
│   ├── alembic/                    # DB migration cho PostgreSQL
│   ├── tests/
│   │   ├── unit/                   # Test logic, mock MinIO & detector
│   │   └── integration/            # Test API với FastAPI TestClient
│   ├── Dockerfile                  # Multi-stage build (slim image)
│   ├── pyproject.toml              # Dependencies + ruff/pytest config
│   └── .dockerignore
│
├── frontend/                       # UI minh họa (React + Vite hoặc Next.js, serve bằng Nginx)
│   ├── src/
│   │   ├── components/             # Upload ảnh, hiển thị biển số & lịch sử xe ra/vào
│   │   └── services/api.ts         # Gọi API backend
│   ├── nginx.conf                  # Config Nginx (SPA fallback + reverse proxy /api)
│   ├── Dockerfile                  # Multi-stage: node build -> nginx:alpine
│   ├── package.json
│   └── .dockerignore
│
├── training/                       # Tách riêng khỏi Docker runtime (chỉ dùng offline/Colab)
│   ├── convert_to_yolo.py          # Script chuyển đổi GreenParking -> YOLO
│   ├── finetune.py                 # Script train YOLO26n
│   ├── export_onnx.py              # Export best.pt -> best.onnx
│   └── README.md
│
├── infra/                          # Hạ tầng & cấu hình môi trường
│   ├── nginx/
│   │   └── default.conf            # Reverse proxy chung (port 80 -> frontend + backend /api)
│   ├── postgres/
│   │   └── init.sql                # Script khởi tạo DB nếu cần
│   └── scripts/
│       └── deploy.sh               # Script deploy + healthcheck + rollback nếu lỗi
│
├── models/                         # Chứa weights runtime (gitignored)
│   └── .gitkeep                    # VD: best.onnx
│
├── data/                           # Dataset local (gitignored)
│   └── GreenParking/
│
├── docker-compose.yml              # Chạy full stack local dev
├── docker-compose.prod.yml         # Override cho production deploy
├── .env.example                    # Mẫu biến môi trường
├── .gitignore
└── README.md
```

# Smart Parking — Motorcycle License Plate Recognition & Full-Stack CI/CD

Hệ thống **nhận diện biển số xe máy (2 bánh)** cho bãi giữ xe tự động (chung cư, siêu thị) theo mô hình **Monorepo** kết hợp **Docker** và **GitHub Actions CI/CD (Self-hosted Runner)**.

### Chức năng chính
- **Ghi nhận xe vào bãi**: ghi nhận ảnh chụp xe máy ở cổng vào, tự động phát hiện vị trí biển số, đọc ký tự trên biển số xe máy, lưu lại ảnh toàn cảnh cùng ảnh cắt biển số và ghi nhận thời điểm xe vào. Hệ thống tự động cảnh báo nếu biển số đó đang được gửi trong bãi.
- **Đối chiếu xe ra bãi**: ghi nhận ảnh chụp ở cổng ra, nhận diện biển số để tự động khớp với lượt gửi đang có trong bãi, tính tổng thời gian gửi xe và hiển thị đủ 4 ảnh đối chiếu (ảnh toàn cảnh và ảnh biển số lúc vào lẫn lúc ra) để bảo vệ kiểm tra nhanh.
- **Tra cứu lịch sử ra vào**: cho phép tìm kiếm lượt xe theo biển số, lọc theo trạng thái (đang gửi trong bãi hoặc đã ra), điều chỉnh số lượng bản ghi hiển thị và bấm xem chi tiết từng lượt theo dạng đối chiếu hai cột vào – ra.
- **Tự động kiểm thử và triển khai**: mỗi khi cập nhật mã nguồn lên GitHub, hệ thống tự động kiểm tra chất lượng, chỉ đóng gói và cập nhật lại đúng phần có thay đổi rồi kiểm tra hoạt động của toàn bộ dịch vụ trước khi hoàn tất.

---

## 1. Tech Stack

| Thành phần | Công nghệ |
|---|---|
| **AI Inference (CPU)** | YOLO26n ONNX (`nms=True`) + PaddleOCR `PP-OCRv6_tiny` (`engine="onnxruntime"`) |
| **Backend API** | FastAPI, SQLAlchemy 2.0, Pydantic Settings, MinIO SDK, `ruff`, `pytest` |
| **Frontend UI** | Next.js `16.1.6`, React `19.2.4`, Tailwind CSS `4.2.0`, Radix UI (`@radix-ui/react-slot`), `node --test` |
| **Database & Storage** | PostgreSQL `16-alpine` (dữ liệu lượt xe), MinIO (lưu ảnh + Presigned URL) |
| **Container & CI/CD** | Docker, Multi-stage Build, Docker Compose Override, GitHub Actions, GHCR (`ghcr.io`), Windows Self-hosted Runner |

---

## 2. Sơ đồ Kiến trúc & Luồng CI/CD

### 2.1 Kiến trúc Runtime (4 Container Docker)

```mermaid
flowchart LR
    User["Trình duyệt / Bảo vệ (:3000)"] --> FE["parking_frontend (Next.js 16)"]
    User -- "POST /entry, /exit & GET /records" --> BE["parking_backend (FastAPI :8000)"]
    User -- "Tải ảnh qua Presigned URL (:9000)" --> MINIO["parking_minio (MinIO :9000/:9001)"]

    BE --> AI["ONNX CPU: YOLO26n + PP-OCRv6_tiny"]
    AI -. "Mount chỉ đọc (./models:/app/models:ro)" .-> MODELS[("models/ local")]
    BE -- "Upload ảnh vào/ra" --> MINIO
    BE -- "Đọc/ghi parking_records" --> PG[("parking_postgres (PostgreSQL :5432)")]
```

### 2.2 Pipeline CI/CD Monorepo (3-Filter: `backend` / `frontend` / `infra`)

```mermaid
flowchart TD
    PR["Pull Request -> main"] --> CI["ci.yml (GitHub Ubuntu)"]
    CI --> C1["changes (paths-filter)"]
    C1 -- "backend/**" --> BT1["ruff + pytest -> docker build"]
    C1 -- "frontend/**" --> FT1["npm test + next build -> docker build"]

    MAIN["Merge / Push -> main"] --> CD["cd.yml"]
    CD --> C2["changes (backend / frontend / infra)"]
    C2 -- "backend/**" --> B2["Backend Test -> Build & Push GHCR"]
    C2 -- "frontend/**" --> F2["Frontend Test -> Build & Push GHCR"]
    C2 -- "docker-compose*.yml" --> DEP
    B2 --> DEP["deploy-local (Windows Self-hosted Runner)"]
    F2 --> DEP
    DEP --> SMOKE["Smoke Test (:8000/health & :3000) -> docker image prune -af"]
```

---

## 3. Cấu trúc thư mục

```text
smart-parking/
├── .github/workflows/
│   ├── ci.yml                     # Chạy trên PR -> main (test + build thử)
│   └── cd.yml                     # Chạy trên push -> main (build GHCR + deploy local + Smoke Test)
├── backend/
│   ├── app/
│   │   ├── main.py                # Khởi tạo FastAPI, CORS, lifespan (migration + load model)
│   │   ├── core/config.py         # Đọc toàn bộ biến cấu hình từ .env
│   │   ├── db/
│   │   │   ├── session.py         # Kết nối PostgreSQL (engine, SessionLocal, get_db)
│   │   │   ├── models.py          # Schema bảng parking_records (entry_* / exit_*)
│   │   │   └── migrations.py      # Auto-migration idempotent (không mất dữ liệu cũ)
│   │   ├── schemas/parking.py     # Schema JSON trả về API (ParkingRecordResponse, BBoxSchema)
│   │   ├── services/
│   │   │   ├── detector.py        # YOLO26n ONNX detect & crop biển số
│   │   │   ├── ocr.py             # PaddleOCR PP-OCRv6_tiny đọc biển số 2 dòng
│   │   │   ├── storage.py         # Upload MinIO + ký Presigned URL (internal vs public endpoint)
│   │   │   └── parking_service.py # Logic ENTRY / EXIT / lọc lịch sử
│   │   └── api/v1/
│   │       ├── routes_health.py   # GET /health (DB + MinIO + Detector + OCR)
│   │       └── routes_parking.py  # POST /entry, POST /exit, GET /records
│   ├── tests/test_api.py          # 9 unit/API test (SQLite RAM + Mock)
│   ├── Dockerfile                 # Python 3.12-slim + OpenCV libs + Layer Caching
│   ├── pyproject.toml             # Cấu hình pytest & ruff
│   ├── requirements.txt           # Thư viện production (không chứa pytest/ruff)
│   └── requirements-dev.txt       # Thư viện dev/CI (pytest, httpx, ruff)
├── frontend/
│   ├── app/                       # Next.js App Router (layout.jsx, page.jsx, globals.css)
│   ├── components/
│   │   ├── gate-monitor.jsx       # Giao diện chính 2 tab (Nhận Diện Biển Số & Lịch Sử Ra Vào)
│   │   └── ui/button.jsx          # Button chuẩn Radix UI / Tailwind 4
│   ├── lib/
│   │   ├── parking.mjs            # Hàm gọi API + tính bbox overlay % + format thời lượng/confidence
│   │   ├── parking.test.mjs       # 8 unit test chạy bằng node --test
│   │   └── utils.js               # Helper cn()
│   ├── Dockerfile                 # Multi-stage Build (deps -> builder -> runner ~150MB)
│   ├── next.config.mjs            # output: "standalone"
│   └── package.json
├── training/                      # Training & thử nghiệm (không đưa vào Docker runtime)
│   ├── convert_to_yolo.py         # Chuyển đổi GreenParking -> YOLO format
│   ├── train_and_export.ipynb     # Train YOLO26n trên Kaggle & export ONNX (nms=True)
│   ├── test_detect_ocr_onnx.ipynb # Test end-to-end YOLO26n + PP-OCRv6 trên CPU
│   ├── requirements.txt
│   └── README.md                  # Hướng dẫn chi tiết bước convert & train
├── models/                        # (Gitignored) Chứa weights chạy runtime, mount vào container
│   ├── detector/best.onnx
│   └── ocr/PP-OCRv6_tiny_{det,rec}_onnx/
├── data/                          # (Gitignored) Dataset GreenParking
├── docker-compose.yml             # Cấu hình chạy full-stack local dev
├── docker-compose.prod.yml        # Override cho CD (pull image từ ghcr.io theo tag riêng)
├── .env.example                   # Mẫu biến môi trường (copy thành .env khi cài máy mới)
└── README.md
```

### Bảng tra cứu nhanh: "Muốn sửa gì thì mở file nào?"

| Nhu cầu thay đổi | Mở file |
|---|---|
| Đổi ngưỡng confidence, đường dẫn model, CORS | [backend/app/core/config.py](backend/app/core/config.py) và [docker-compose.yml](docker-compose.yml) |
| Nâng model OCR từ `tiny` lên `small`/`medium` | Chép model vào `models/ocr/` + sửa biến `OCR_*` trong [docker-compose.yml](docker-compose.yml) *(CD chỉ chạy `infra`, không build lại image!)* |
| Sửa logic chống trùng xe, khớp `EXIT`, chuẩn hóa biển số | [backend/app/services/parking_service.py](backend/app/services/parking_service.py) và [backend/app/services/ocr.py](backend/app/services/ocr.py) |
| Thêm/sửa cột bảng `parking_records` | [backend/app/db/models.py](backend/app/db/models.py) + [backend/app/db/migrations.py](backend/app/db/migrations.py) + [backend/app/schemas/parking.py](backend/app/schemas/parking.py) |
| Sửa giao diện web, nút bấm, bảng lịch sử | [frontend/components/gate-monitor.jsx](frontend/components/gate-monitor.jsx) |
| Sửa luồng CI/CD, bộ lọc đường dẫn, Smoke Test | [.github/workflows/ci.yml](.github/workflows/ci.yml) và [.github/workflows/cd.yml](.github/workflows/cd.yml) |

---

## 4. Tóm tắt API & Database

### Endpoints chính (Swagger UI tại `http://localhost:8000/docs`)

| Method & URL | Tham số | Chức năng |
|---|---|---|
| `GET /health` | Không có | Kiểm tra tình trạng hoạt động của cơ sở dữ liệu, kho lưu ảnh, mô hình AI và phiên bản hiện tại |
| `POST /api/v1/parking/entry` | `file` (ảnh xe vào, bắt buộc)<br>`plate_number` (biển số nhập tay, tùy chọn) | Ghi nhận xe vào bãi: nhận diện & đọc biển số, lưu ảnh, tạo lượt gửi mới và tự chặn nếu xe đang gửi |
| `POST /api/v1/parking/exit` | `file` (ảnh xe ra, bắt buộc)<br>`plate_number` (biển số nhập tay, tùy chọn) | Ghi nhận xe ra bãi: khớp biển số với lượt đang gửi, lưu ảnh lúc ra, tính thời gian gửi và trả về đủ 4 ảnh đối chiếu |
| `GET /api/v1/parking/records` | `limit` (số lượt tối đa)<br>`status` (lọc đang gửi / đã ra)<br>`plate` (tìm theo biển số)<br>*(đều tùy chọn)* | Tra cứu danh sách lịch sử xe ra vào kèm ảnh và thông tin chi tiết từng lượt |

### Bảng `parking_records` (PostgreSQL)
- **Chung**: `id`, `plate_number`, `status` (`ENTRY` | `EXIT`), `duration_minutes`
- **Nhóm vào (`entry_*`)**: `entry_confidence`, `entry_bbox_x1..y2`, `entry_raw_key`, `entry_plate_key`, `entry_at`
- **Nhóm ra (`exit_*`)**: `exit_confidence`, `exit_bbox_x1..y2`, `exit_raw_key`, `exit_plate_key`, `exit_at`

---

## 5. Sổ tay Vận hành (Runbook)

### 5.1 Cài đặt lần đầu trên máy mới
1. Cài **Docker Desktop** và bật lên.
2. Tạo file `.env` từ mẫu `.env.example` (chỉnh mật khẩu / cổng nếu cần.
3. Đặt weights vào thư mục `models/` (vì không lưu trên Git):
   - `models/detector/best.onnx`
   - `models/ocr/PP-OCRv6_tiny_det_onnx/`
   - `models/ocr/PP-OCRv6_tiny_rec_onnx/`

### 5.2 Chạy hệ thống hằng ngày (Docker)

```powershell
# Bật toàn bộ 4 container (không sửa code)
docker compose up -d

# Bật & build lại khi có sửa code local
docker compose up -d --build

# Kiểm tra cả 4 container đều (healthy)
docker compose ps

# Xem log trực tiếp (Ctrl+C để thoát, không tắt container)
docker compose logs -f backend

# Tắt và dọn container (GIỮ NGUYÊN dữ liệu Postgres & MinIO)
docker compose down
```

### Danh sách cổng truy cập local
| Dịch vụ | Địa chỉ | Ghi chú |
|---|---|---|
| **Frontend (Gate Monitor)** | `http://localhost:3000` | Giao diện chính |
| **Backend Swagger UI** | `http://localhost:8000/docs` | Test API trực tiếp |
| **Backend Healthcheck** | `http://localhost:8000/health` | Xem `version` (commit SHA) & trạng thái 4 thành phần |
| **MinIO Console** | `http://localhost:9001` | Xem ảnh trong bucket `parking-images` (`entry/`, `exit/`) |
| **PostgreSQL (pgAdmin)** | `localhost:5433` | DB `smart_parking` (cổng nội bộ Docker là `5432`) |

### 5.3 Chạy Test & Dev local (không cần build Docker)

```powershell
# Backend — tạo môi trường & cài thư viện (chỉ làm lần đầu)
conda create -n parking-backend python=3.12 -y
conda activate parking-backend
pip install -r backend/requirements-dev.txt   # đã gồm cả requirements.txt + pytest, httpx, ruff

# Backend — kích hoạt & chạy lint/test
conda activate parking-backend
ruff check backend
pytest backend -v

# Frontend
cd frontend
npm install                                   # chỉ làm lần đầu
npm test
npm run dev
```
*(Nếu cần host frontend mới trong khi container frontend cũ đang chạy ở cổng `3000`, nhớ `docker compose stop frontend` trước để tránh trùng cổng rồi mới chạy `npm run dev`)*

### 5.4 Quy trình Git + Self-hosted Runner (CI/CD Auto-Deploy)

1. Mở PowerShell bật **Self-hosted Runner** (để nguyên cửa sổ chạy `Listening for Jobs`):
   ```powershell
   cd C:\actions-runner
   ./run.cmd
   ```
2. Tạo **Pull Request** trên GitHub → đợi `ci.yml` xanh ✅ → bấm **Merge pull request** → `cd.yml` tự động build, push lên `ghcr.io` và deploy về máy bạn!

## 6. Huấn luyện Model AI & Nguồn Dataset
- Hướng dẫn chuyển đổi dataset GreenParking, huấn luyện YOLO26n trên Kaggle và test ONNX CPU: xem tại [training/README.md](training/README.md).
- **Dataset GreenParking** (nguồn: [Thị Giác Máy Tính](https://thigiacmaytinh.com/tai-nguyen-xu-ly-anh/tong-hop-data-xu-ly-anh/)): tải trực tiếp tại [GreenParking.zip (GitHub)](https://github.com/thigiacmaytinh/DataThiGiacMayTinh/blob/main/GreenParking.zip).

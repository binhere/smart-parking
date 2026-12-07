# Training & AI Pipeline — Motorcycle License Plate Recognition

Pipeline chuyển đổi dataset **GreenParking** (biển số xe máy / tay ga / 2 bánh) sang định dạng **Ultralytics YOLO**, huấn luyện & xuất mô hình **YOLO26n ONNX** trên Kaggle GPU, và kiểm thử end-to-end **Detect + OCR (PaddleOCR PP-OCRv6_tiny)** trên CPU trước khi đưa vào Docker backend.

---

## 1. Cấu trúc thư mục

```text
smart-parking/
├── data/                                # (Gitignored) Dữ liệu huấn luyện
│   ├── GreenParking/                    # Dataset gốc (1.748 ảnh 472x303 + location.txt)
│   └── GreenParking_YOLO/               # Dataset sau khi convert sang YOLO format
│       ├── data.yaml
│       ├── images/{train,val,test}/
│       └── labels/{train,val,test}/
├── models/                              # (Gitignored) Weights runtime cho Backend & Notebook test
│   ├── detector/
│   │   ├── best.onnx                    # YOLO26n ONNX (nms=True, output [1, 300, 6])
│   │   └── best.pt                      # PyTorch checkpoint tải về từ Kaggle
│   └── ocr/
│       ├── PP-OCRv6_tiny_det_onnx/      # PaddleOCR text detection (ONNX)
│       └── PP-OCRv6_tiny_rec_onnx/      # PaddleOCR text recognition (ONNX)
└── training/
    ├── convert_to_yolo.py               # 1. Chuyển đổi nhãn & chia train/val/test
    ├── train_and_export.ipynb           # 2. Fine-tune YOLO26n trên Kaggle & export ONNX
    ├── test_detect_ocr_onnx.ipynb       # 3. Kiểm thử Detect + OCR trên CPU bằng ONNX Runtime
    ├── requirements.txt                 # Thư viện Python cho môi trường training/test local
    └── README.md
```

---

## 2. Cài đặt môi trường (chỉ dùng cho script local)

Máy local chỉ cần Python 3.10+ (CPU) để chạy `convert_to_yolo.py` và `test_detect_ocr_onnx.ipynb`:

```powershell
pip install -r training/requirements.txt
```

*(Bước huấn luyện YOLO26n chạy trực tiếp trên **Kaggle Notebook** — không cần Conda hay GPU local; cell đầu của `train_and_export.ipynb` đã tự cài `!pip install -q -U ultralytics`.)*

---

## 3. Bước 1 — Chuyển đổi dataset sang YOLO format (`convert_to_yolo.py`)

File nhãn gốc `data/GreenParking/location.txt` có định dạng:

```text
<image_name> <num_boxes> <x1> <y1> <w1> <h1> [<x2> <y2> <w2> <h2> ...]
```

### Lệnh chạy

```powershell
python training/convert_to_yolo.py --train-ratio 0.7 --val-ratio 0.15 --test-ratio 0.15 --seed 42 --overwrite
```

Kết quả chia với `1.748` ảnh:
- `train`: `1.224` ảnh (70.0%)
- `val`: `262` ảnh (15.0%)
- `test`: `262` ảnh (15.0%)

*(File `data.yaml` sinh ra không ghi cứng `path:` tuyệt đối để đảm bảo chạy được trên cả Windows, Kaggle và Linux.)*

### Các tham số chính của `convert_to_yolo.py`

| Tham số | Mặc định | Mô tả |
|---|---|---|
| `--input-dir` | `data/GreenParking` | Thư mục chứa ảnh gốc và `location.txt` |
| `--output-dir` | `data/GreenParking_YOLO` | Thư mục xuất dataset YOLO |
| `--train-ratio` | `0.7` | Tỉ lệ tập train |
| `--val-ratio` | `0.2` | Tỉ lệ tập validation |
| `--test-ratio` | `0.1` | Tỉ lệ tập test (đặt `0` nếu không cần tập test) |
| `--seed` | `42` | Seed cố định đảm bảo kết quả chia lặp lại 100% |
| `--min-box-size` | `5` | Lọc bỏ box nhiễu nhỏ hơn ngưỡng px (ví dụ box lỗi `1×1` ở `0429_05554_b.jpg`) |
| `--class-name` | `license_plate` | Tên class ghi trong `data.yaml` |
| `--overwrite` | `False` | Xóa và tạo lại `--output-dir` nếu thư mục đã tồn tại |
| `--dry-run` | `False` | Chạy thử để kiểm tra cảnh báo và số lượng chia, không ghi file |

---

## 4. Bước 2 — Fine-tune YOLO26n & Export ONNX trên Kaggle (`train_and_export.ipynb`)

1. Nén thư mục `data/GreenParking_YOLO` thành `GreenParking_YOLO.zip`, upload lên **Kaggle Dataset** và gắn vào notebook `train_and_export.ipynb`.
2. Kiểm tra đường dẫn `ORIG_DATA_YAML` ở cell cấu hình (mặc định `/kaggle/input/greenparking-yolo/data.yaml`) cho khớp với dataset của bạn rồi chạy lần lượt các cell.

### Cấu hình huấn luyện & Augmentation trong notebook
- **Model & siêu tham số**: `yolo26n.pt`, `epochs=100`, `imgsz=480` (phù hợp ảnh gốc `472×303`), `batch=64`, `patience=10`, `seed=42`, `deterministic=True`.
- **Ánh sáng & màu sắc**: `hsv_h=0.015`, `hsv_s=0.4`, `hsv_v=0.4` (xử lý đèn pha, bóng râm, thiếu sáng trong bãi xe).
- **Hình học nhẹ**: `degrees=10.0`, `translate=0.1`, `scale=0.35`, `shear=2.0`, `perspective=0.0005`.
- **Không lật ảnh**: `flipud=0.0`, `fliplr=0.0` (biển số không lộn ngược hoặc lật gương).
- **Mosaic & che khuất**: `mosaic=0.8`, `close_mosaic=10`, `erasing=0.1`, `mixup=0.0`, `copy_paste=0.0`.

### Xuất mô hình ONNX & Tải về máy
Các cell cuối tự động đánh giá trên tập `test` (`split="test"`), hiển thị biểu đồ `results.png`, xuất ONNX với `nms=True` và `simplify=True`, rồi chép 2 file ra `/kaggle/working/`:
- `/kaggle/working/best.pt`
- `/kaggle/working/best.onnx` *(input `[1, 3, 480, 480]`, output `[1, 300, 6]` dạng `[x1, y1, x2, y2, conf, cls]`)*

Tải 2 file này về và đặt vào thư mục `models/detector/` của dự án.

---

## 5. Bước 3 — Kiểm thử Detect + OCR trên CPU (`test_detect_ocr_onnx.ipynb`)

Notebook `training/test_detect_ocr_onnx.ipynb` mô phỏng đúng pipeline AI chạy trong Backend trước khi đóng gói Docker:
1. Nạp `models/detector/best.onnx` bằng `onnxruntime` để phát hiện và cắt (crop) vùng biển số.
2. Nạp **PaddleOCR `PP-OCRv6_tiny`** (`engine="onnxruntime"`) để đọc biển số xe máy 2 dòng và chuẩn hóa chuỗi (ví dụ `59-E1 215.00` → `59E121500`).
3. Để Docker backend khởi động offline (không phải tải model từ mạng khi bật container), copy 2 thư mục model từ cache `~/.paddlex/official_models/` vào:
   - `models/ocr/PP-OCRv6_tiny_det_onnx/`
   - `models/ocr/PP-OCRv6_tiny_rec_onnx/`

---

## 6. Nguồn Dataset

Dataset **GreenParking** (biển số xe máy Việt Nam) được sử dụng trong dự án này được tải từ cộng đồng **Thị Giác Máy Tính**:

- **Link tải trực tiếp (GitHub):** https://github.com/thigiacmaytinh/DataThiGiacMayTinh/blob/main/GreenParking.zip
- **Trang tổng hợp tài nguyên:** https://thigiacmaytinh.com/tai-nguyen-xu-ly-anh/tong-hop-data-xu-ly-anh/

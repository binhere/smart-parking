# Motorcycle License Plate Detection

Pipeline chuyển đổi dataset **GreenParking** (biển số xe máy / tay ga / 2 bánh) sang định dạng **Ultralytics YOLO** và fine-tune mô hình **YOLO26n** (kích thước nhỏ nhất).

## 1. Cấu trúc thư mục

```text
AI_CICD/
├── data/
│   ├── GreenParking/           # Dataset gốc (1.748 ảnh 472x303 + location.txt)
│   └── GreenParking_YOLO/      # Dataset sau khi convert sang YOLO format
│       ├── data.yaml
│       ├── images/{train,val,test}/
│       └── labels/{train,val,test}/
└── training/
    ├── convert_to_yolo.py      # Script chuyển đổi nhãn & chia train/val/test
    ├── finetune.py             # Script huấn luyện & đánh giá YOLO26n
    └── README.md
```

## 2. Cài đặt môi trường

Yêu cầu Python 3.10+ và bản `ultralytics` mới nhất hỗ trợ **YOLO26**:

```bash
pip install -U ultralytics pillow
```

*(Nếu train trên máy có GPU NVIDIA, hãy cài PyTorch bản hỗ trợ CUDA. Nếu không có GPU, có thể chạy trên Google Colab với T4 GPU theo mục 5.)*

---

## 3. Bước 1 — Chuyển đổi dataset sang YOLO format

File nhãn gốc `GreenParking/location.txt` có định dạng:

```text
<image_name> <num_boxes> <x1> <y1> <w1> <h1> [<x2> <y2> <w2> <h2> ...]
```

### Lệnh chạy

```bash
python training/convert_to_yolo.py --train-ratio 0.7 --val-ratio 0.15 --test-ratio 0.15 --seed 42 --overwrite
```

Kết quả chia với `1.748` ảnh:
- `train`: `1.224` ảnh (70.0%)
- `val`: `262` ảnh (15.0%)
- `test`: `262` ảnh (15.0%)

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

## 4. Bước 2 — Fine-tune YOLO26n

Script `finetune.py` tải pretrained weights `yolo26n.pt`, áp dụng cấu hình augmentation tối ưu cho nhận diện biển số xe máy và tự động đánh giá trên tập `test` (khi bật `--eval-test`).

### Lệnh chạy

```bash
python training/finetune.py --data data/GreenParking_YOLO/data.yaml --epochs 100 --imgsz 480 --batch 16 --seed 42 --eval-test
```

### Các tham số chính của `finetune.py`

| Tham số | Mặc định | Mô tả |
|---|---|---|
| `--data` | `data/GreenParking_YOLO/data.yaml` | Đường dẫn tới file `data.yaml` |
| `--model` | `yolo26n.pt` | Pretrained model YOLO26 (mặc định bản nhỏ nhất `n`) |
| `--epochs` | `100` | Số epoch huấn luyện |
| `--imgsz` | `480` | Kích thước ảnh đầu vào (phù hợp với ảnh gốc `472×303`) |
| `--batch` | `16` | Batch size (`-1` để dùng AutoBatch trên GPU) |
| `--device` | Tự động | `'0'` nếu có GPU CUDA, ngược lại `'cpu'` |
| `--workers` | `4` | Số luồng DataLoader (nên dùng `2` trên Colab) |
| `--patience` | `10` | Early stopping nếu val metric không cải thiện |
| `--seed` | `42` | Seed cố định để tái lập kết quả |
| `--project` | `runs/detect` | Thư mục lưu kết quả train |
| `--name` | `yolo26n_license_plate` | Tên thư mục con của lần chạy |
| `--eval-test` | `False` | Tự động chạy `val(split="test")` bằng `best.pt` sau khi train xong |

### Cấu hình Augmentation áp dụng
- **Ánh sáng & màu sắc**: `hsv_h=0.015`, `hsv_s=0.4`, `hsv_v=0.4` (xử lý đèn pha, bóng râm, thiếu sáng trong bãi xe).
- **Hình học nhẹ**: `degrees=10.0`, `translate=0.1`, `scale=0.35`, `shear=2.0`, `perspective=0.0005`.
- **Không lật ảnh**: `flipud=0.0`, `fliplr=0.0` (biển số không lộn ngược hoặc lật gương).
- **Mosaic & che khuất**: `mosaic=0.8`, `close_mosaic=10`, `erasing=0.1`, `mixup=0.0`.

### Kết quả đầu ra
Sau khi train hoàn tất, weights và biểu đồ đánh giá được lưu tại:

```text
runs/detect/yolo26n_license_plate/
├── weights/
│   ├── best.pt      # Model tốt nhất theo val mAP
│   └── last.pt      # Model ở epoch cuối
└── results.png      # Biểu đồ loss và mAP
```

---

## 5. Chạy nhanh trên Google Colab (T4 GPU)

1. Upload `GreenParking.zip`, `convert_to_yolo.py`, `finetune.py` lên Google Drive (ví dụ `MyDrive/AI_CICD/`).
2. Chọn **Runtime → Change runtime type → T4 GPU** và chạy:

```python
!pip install -q -U ultralytics

from google.colab import drive
drive.mount('/content/drive')

!unzip -q /content/drive/MyDrive/AI_CICD/GreenParking.zip -d /content/

!python /content/drive/MyDrive/AI_CICD/convert_to_yolo.py \
  --input-dir /content/GreenParking \
  --output-dir /content/GreenParking_YOLO \
  --train-ratio 0.7 --val-ratio 0.15 --test-ratio 0.15 \
  --seed 42 --overwrite

!python /content/drive/MyDrive/AI_CICD/finetune.py \
  --data /content/GreenParking_YOLO/data.yaml \
  --project /content/drive/MyDrive/AI_CICD/runs \
  --epochs 100 --imgsz 480 --batch 64 --workers 2 --seed 42 --eval-test
```

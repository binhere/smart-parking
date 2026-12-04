"""Convert GreenParking license plate dataset to YOLO object detection format.

Annotation format in location.txt:
    <image_name> <num_boxes> <x1> <y1> <w1> <h1> [<x2> <y2> <w2> <h2> ...]

Where (x, y) is the top-left corner and (w, h) are width and height in pixels.
"""

from __future__ import annotations

import argparse
import random
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path

from PIL import Image


@dataclass(frozen=True)
class Sample:
    image_name: str
    boxes: list[tuple[int, int, int, int]]  # (x, y, w, h)


def parse_annotations(
    annotation_path: Path,
    input_dir: Path,
    min_box_size: int,
) -> tuple[list[Sample], list[str]]:
    """Parse location.txt, filter invalid/tiny boxes, and return valid samples + warnings."""
    samples: list[Sample] = []
    warnings: list[str] = []
    seen_images: set[str] = set()

    with annotation_path.open("r", encoding="utf-8") as f:
        for line_no, raw_line in enumerate(f, start=1):
            line = raw_line.strip()
            if not line:
                continue

            parts = line.split()
            if len(parts) < 2:
                warnings.append(f"Line {line_no}: malformed line skipped -> {line}")
                continue

            image_name = parts[0]
            if image_name in seen_images:
                warnings.append(f"Line {line_no}: duplicate image '{image_name}' skipped.")
                continue
            seen_images.add(image_name)

            image_path = input_dir / image_name
            if not image_path.is_file():
                warnings.append(f"Line {line_no}: image not found '{image_path}', skipped.")
                continue

            try:
                num_boxes = int(parts[1])
                coords = [int(v) for v in parts[2:]]
            except ValueError:
                warnings.append(f"Line {line_no}: non-integer values in '{image_name}', skipped.")
                continue

            if len(coords) != 4 * num_boxes:
                warnings.append(
                    f"Line {line_no}: expected {4 * num_boxes} coords for '{image_name}', "
                    f"got {len(coords)}, skipped."
                )
                continue

            valid_boxes: list[tuple[int, int, int, int]] = []
            for i in range(num_boxes):
                x, y, w, h = coords[4 * i : 4 * i + 4]
                if w < min_box_size or h < min_box_size:
                    warnings.append(
                        f"Line {line_no} ({image_name}): filtered tiny box "
                        f"(x={x}, y={y}, w={w}, h={h}) < min_box_size={min_box_size}."
                    )
                    continue
                valid_boxes.append((x, y, w, h))

            if not valid_boxes:
                warnings.append(
                    f"Line {line_no} ({image_name}): no valid boxes remaining after filtering, skipped."
                )
                continue

            samples.append(Sample(image_name=image_name, boxes=valid_boxes))

    # Sort deterministically before shuffling so split only depends on seed.
    samples.sort(key=lambda s: s.image_name)
    return samples, warnings


def to_yolo_line(
    box: tuple[int, int, int, int],
    img_w: int,
    img_h: int,
    class_id: int = 0,
) -> str | None:
    """Convert pixel (x, y, w, h) to normalized YOLO 'class x_c y_c w h'."""
    x, y, w, h = box
    x1 = max(0, min(x, img_w))
    y1 = max(0, min(y, img_h))
    x2 = max(0, min(x + w, img_w))
    y2 = max(0, min(y + h, img_h))

    bw = x2 - x1
    bh = y2 - y1
    if bw <= 0 or bh <= 0:
        return None

    x_center = (x1 + x2) / 2.0 / img_w
    y_center = (y1 + y2) / 2.0 / img_h
    norm_w = bw / img_w
    norm_h = bh / img_h
    return f"{class_id} {x_center:.6f} {y_center:.6f} {norm_w:.6f} {norm_h:.6f}"


def split_samples(
    samples: list[Sample],
    train_ratio: float,
    val_ratio: float,
    test_ratio: float,
    seed: int,
) -> dict[str, list[Sample]]:
    """Deterministically shuffle and split samples into train/val(/test)."""
    shuffled = list(samples)
    rng = random.Random(seed)
    rng.shuffle(shuffled)

    total = len(shuffled)
    n_train = round(total * train_ratio)
    if test_ratio > 0:
        n_val = round(total * val_ratio)
        n_test = total - n_train - n_val
        if n_test < 0:
            n_val += n_test
            n_test = 0
    else:
        n_val = total - n_train
        n_test = 0

    splits: dict[str, list[Sample]] = {
        "train": shuffled[:n_train],
        "val": shuffled[n_train : n_train + n_val],
    }
    if test_ratio > 0:
        splits["test"] = shuffled[n_train + n_val :]

    return splits


def write_data_yaml(output_dir: Path, has_test: bool, class_name: str) -> None:
    """Write portable Ultralytics-compatible data.yaml (resolved relative to data.yaml location)."""
    lines = [
        "train: images/train",
        "val: images/val",
    ]
    if has_test:
        lines.append("test: images/test")
    lines.extend(
        [
            "",
            "nc: 1",
            "names:",
            f"  0: {class_name}",
            "",
        ]
    )
    (output_dir / "data.yaml").write_text("\n".join(lines), encoding="utf-8")


def convert_dataset(
    input_dir: Path,
    annotation_path: Path,
    output_dir: Path,
    train_ratio: float,
    val_ratio: float,
    test_ratio: float,
    seed: int,
    min_box_size: int,
    class_name: str,
    overwrite: bool,
    dry_run: bool,
) -> None:
    if not input_dir.is_dir():
        raise FileNotFoundError(f"Input directory not found: {input_dir}")
    if not annotation_path.is_file():
        raise FileNotFoundError(f"Annotation file not found: {annotation_path}")

    for name, val in [("train", train_ratio), ("val", val_ratio), ("test", test_ratio)]:
        if val < 0 or val > 1:
            raise ValueError(f"{name}_ratio must be between 0 and 1, got {val}")
    ratio_sum = train_ratio + val_ratio + test_ratio
    if abs(ratio_sum - 1.0) > 1e-6:
        raise ValueError(
            f"train_ratio + val_ratio + test_ratio must equal 1.0, got {ratio_sum:.6f}"
        )

    samples, warnings = parse_annotations(annotation_path, input_dir, min_box_size)
    if not samples:
        raise RuntimeError("No valid samples found to convert.")

    splits = split_samples(samples, train_ratio, val_ratio, test_ratio, seed)

    print(f"Input dir      : {input_dir}")
    print(f"Annotation file: {annotation_path}")
    print(f"Output dir     : {output_dir}")
    print(f"Seed           : {seed}")
    print(f"Min box size   : {min_box_size}px")
    print(f"Valid samples  : {len(samples)}")
    for split_name, split_items in splits.items():
        pct = len(split_items) / len(samples) * 100
        print(f"  - {split_name:<5}: {len(split_items):>4} ({pct:.1f}%)")

    if warnings:
        print(f"\nWarnings ({len(warnings)}):")
        for w in warnings:
            print(f"  [!] {w}")

    if dry_run:
        print("\nDry run enabled — no files were written.")
        return

    if output_dir.exists():
        if overwrite:
            shutil.rmtree(output_dir)
        else:
            raise FileExistsError(
                f"Output directory already exists: {output_dir}. "
                "Use --overwrite to replace it."
            )

    total_boxes = 0
    for split_name, split_items in splits.items():
        img_out_dir = output_dir / "images" / split_name
        lbl_out_dir = output_dir / "labels" / split_name
        img_out_dir.mkdir(parents=True, exist_ok=True)
        lbl_out_dir.mkdir(parents=True, exist_ok=True)

        for sample in split_items:
            src_img = input_dir / sample.image_name
            with Image.open(src_img) as im:
                img_w, img_h = im.size

            yolo_lines: list[str] = []
            for box in sample.boxes:
                yline = to_yolo_line(box, img_w, img_h, class_id=0)
                if yline is not None:
                    yolo_lines.append(yline)

            if not yolo_lines:
                continue

            shutil.copy2(src_img, img_out_dir / sample.image_name)
            label_name = Path(sample.image_name).with_suffix(".txt").name
            (lbl_out_dir / label_name).write_text("\n".join(yolo_lines) + "\n", encoding="utf-8")
            total_boxes += len(yolo_lines)

    write_data_yaml(output_dir, has_test=("test" in splits), class_name=class_name)
    print(f"\nDone! Wrote {len(samples)} images and {total_boxes} boxes to {output_dir}")
    print(f"YOLO config: {output_dir / 'data.yaml'}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Convert GreenParking dataset to YOLO format with reproducible train/val/test split."
    )
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=Path("data/GreenParking"),
        help="Path to raw GreenParking directory (default: data/GreenParking)",
    )
    parser.add_argument(
        "--annotation-file",
        type=Path,
        default=None,
        help="Path to location.txt (default: <input-dir>/location.txt)",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("data/GreenParking_YOLO"),
        help="Output directory for YOLO dataset (default: data/GreenParking_YOLO)",
    )
    parser.add_argument(
        "--train-ratio",
        type=float,
        default=0.7,
        help="Train split ratio (default: 0.7)",
    )
    parser.add_argument(
        "--val-ratio",
        type=float,
        default=0.2,
        help="Validation split ratio (default: 0.2)",
    )
    parser.add_argument(
        "--test-ratio",
        type=float,
        default=0.1,
        help="Test split ratio; set 0 to omit test split (default: 0.1)",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Fixed random seed for reproducible split (default: 42)",
    )
    parser.add_argument(
        "--min-box-size",
        type=int,
        default=5,
        help="Minimum box width and height in pixels; smaller boxes are filtered out (default: 5)",
    )
    parser.add_argument(
        "--class-name",
        type=str,
        default="license_plate",
        help="Class name for data.yaml (default: license_plate)",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="Overwrite output directory if it already exists",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate annotations and preview split without writing files",
    )
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    annotation_path = args.annotation_file or (args.input_dir / "location.txt")

    try:
        convert_dataset(
            input_dir=args.input_dir,
            annotation_path=annotation_path,
            output_dir=args.output_dir,
            train_ratio=args.train_ratio,
            val_ratio=args.val_ratio,
            test_ratio=args.test_ratio,
            seed=args.seed,
            min_box_size=args.min_box_size,
            class_name=args.class_name,
            overwrite=args.overwrite,
            dry_run=args.dry_run,
        )
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

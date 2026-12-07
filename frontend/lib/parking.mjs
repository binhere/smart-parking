export const DEFAULT_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function buildApiUrl(baseUrl, path) {
  const cleanBase = String(baseUrl || "").replace(/\/+$/, "");
  const cleanPath = String(path || "").replace(/^\/+/, "");
  return `${cleanBase}/${cleanPath}`;
}

export function formatConfidence(score) {
  const numeric = Number(score);
  if (!Number.isFinite(numeric)) {
    return "0.0%";
  }
  const clamped = Math.max(0, Math.min(1, numeric));
  return `${(clamped * 100).toFixed(1)}%`;
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(Number(minutes))) {
    return "—";
  }
  const total = Math.max(0, Math.round(Number(minutes)));
  if (total === 0) return "< 1 phút";
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins} phút`;
  if (mins === 0) return `${hours} giờ`;
  return `${hours} giờ ${mins} phút`;
}

export function toOverlayBoxPercent(bbox, imgWidth, imgHeight) {
  if (!bbox || !imgWidth || !imgHeight || imgWidth <= 0 || imgHeight <= 0) {
    return null;
  }
  const x1 = Math.max(0, Math.min(imgWidth, Number(bbox.x1)));
  const y1 = Math.max(0, Math.min(imgHeight, Number(bbox.y1)));
  const x2 = Math.max(0, Math.min(imgWidth, Number(bbox.x2)));
  const y2 = Math.max(0, Math.min(imgHeight, Number(bbox.y2)));

  if (x2 <= x1 || y2 <= y1) {
    return null;
  }

  return {
    left: Number(((x1 / imgWidth) * 100).toFixed(2)),
    top: Number(((y1 / imgHeight) * 100).toFixed(2)),
    width: Number((((x2 - x1) / imgWidth) * 100).toFixed(2)),
    height: Number((((y2 - y1) / imgHeight) * 100).toFixed(2)),
  };
}

export function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: "Vui lòng chọn một ảnh xe máy." };
  }
  if (!file.type || !file.type.startsWith("image/")) {
    return { valid: false, error: "Tệp tải lên phải là định dạng ảnh (JPG, PNG, WebP)." };
  }
  if (file.size === 0) {
    return { valid: false, error: "Tệp ảnh đang rỗng." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { valid: false, error: "Kích thước ảnh vượt quá giới hạn 10 MB." };
  }
  return { valid: true, error: null };
}

export function formatTimestamp(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  return d.toLocaleString("vi-VN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export async function fetchHealth(baseUrl = DEFAULT_API_URL) {
  const res = await fetch(buildApiUrl(baseUrl, "/health"), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Healthcheck HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchRecords(
  baseUrl = DEFAULT_API_URL,
  { limit = 20, status = "", plate = "" } = {},
) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (status === "ENTRY" || status === "EXIT") {
    params.set("status", status);
  }
  if (plate && plate.trim()) {
    params.set("plate", plate.trim());
  }

  const res = await fetch(buildApiUrl(baseUrl, `/api/v1/parking/records?${params.toString()}`), {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Không tải được lịch sử (HTTP ${res.status})`);
  }
  return res.json();
}

export async function submitVehicleGate(
  baseUrl = DEFAULT_API_URL,
  mode = "ENTRY",
  file,
  plateNumber = "",
) {
  const endpoint = mode === "EXIT" ? "/api/v1/parking/exit" : "/api/v1/parking/entry";
  const formData = new FormData();
  formData.append("file", file);
  if (plateNumber && plateNumber.trim()) {
    formData.append("plate_number", plateNumber.trim());
  }

  const res = await fetch(buildApiUrl(baseUrl, endpoint), {
    method: "POST",
    body: formData,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.detail || `Xử lý thất bại (HTTP ${res.status})`);
  }
  return payload;
}

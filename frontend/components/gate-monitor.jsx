"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  ScanLine,
  Search,
  Upload,
} from "lucide-react";

import { Button } from "./ui/button";
import {
  DEFAULT_API_URL,
  fetchHealth,
  fetchRecords,
  formatConfidence,
  formatDuration,
  formatTimestamp,
  submitVehicleGate,
  toOverlayBoxPercent,
  validateImageFile,
} from "../lib/parking.mjs";

function AnnotatedImage({ src, alt, bbox, label, maxHeightClass = "max-h-[320px]" }) {
  const [dims, setDims] = useState({ width: 0, height: 0 });
  const overlay = bbox ? toOverlayBoxPercent(bbox, dims.width, dims.height) : null;

  return (
    <div className="relative inline-block max-w-full">
      <img
        src={src}
        alt={alt}
        onLoad={(e) =>
          setDims({
            width: e.currentTarget.naturalWidth,
            height: e.currentTarget.naturalHeight,
          })
        }
        className={`block ${maxHeightClass} w-auto object-contain`}
      />
      {overlay && (
        <div
          style={{
            left: `${overlay.left}%`,
            top: `${overlay.top}%`,
            width: `${overlay.width}%`,
            height: `${overlay.height}%`,
          }}
          className="pointer-events-none absolute border-2 border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
        >
          <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-xs">
            {label || "PLATE"}
          </span>
        </div>
      )}
    </div>
  );
}

function ExitComparisonPanel({ record }) {
  return (
    <section className="rounded-lg border border-blue-200 bg-white p-4 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
            Đối Chiếu 4 Ảnh — Lượt #{record.id} ({record.plate_number || "—"})
          </h3>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
            <Clock className="h-3.5 w-3.5" />
            Thời lượng: {formatDuration(record.duration_minutes)}
          </span>
          <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
            EXIT
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Cot 1: Luc VAO (ENTRY) */}
        <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="font-semibold text-emerald-700">LÚC VÀO (ENTRY)</span>
            <span className="text-slate-500">{formatTimestamp(record.entry_at)}</span>
          </div>
          <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900">
            <AnnotatedImage
              src={record.entry_raw_url}
              alt={`Entry full #${record.id}`}
              bbox={record.entry_bbox}
              label={record.plate_number}
              maxHeightClass="max-h-[240px]"
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900 p-1">
              {record.entry_plate_url ? (
                <img
                  src={record.entry_plate_url}
                  alt="Entry plate crop"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="font-mono text-[10px] text-slate-400">—</span>
              )}
            </div>
            <div className="flex-1 space-y-1 font-mono text-xs">
              <div className="text-slate-500">
                Confidence:{" "}
                <span className="font-semibold text-emerald-600">
                  {formatConfidence(record.entry_confidence)}
                </span>
              </div>
              <div className="text-slate-500">
                BBox: [{record.entry_bbox.x1}, {record.entry_bbox.y1}, {record.entry_bbox.x2},{" "}
                {record.entry_bbox.y2}]
              </div>
              <div className="flex gap-2 pt-1">
                <a
                  href={record.entry_raw_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  Toàn cảnh
                </a>
                {record.entry_plate_url && (
                  <a
                    href={record.entry_plate_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Biển số
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Cot 2: Luc RA (EXIT) */}
        <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="font-semibold text-blue-700">LÚC RA (EXIT)</span>
            <span className="text-slate-500">{formatTimestamp(record.exit_at)}</span>
          </div>
          <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900">
            {record.exit_raw_url ? (
              <AnnotatedImage
                src={record.exit_raw_url}
                alt={`Exit full #${record.id}`}
                bbox={record.exit_bbox}
                label={record.plate_number}
                maxHeightClass="max-h-[240px]"
              />
            ) : (
              <span className="font-mono text-xs text-slate-400">Không có ảnh lúc ra</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900 p-1">
              {record.exit_plate_url ? (
                <img
                  src={record.exit_plate_url}
                  alt="Exit plate crop"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="font-mono text-[10px] text-slate-400">—</span>
              )}
            </div>
            <div className="flex-1 space-y-1 font-mono text-xs">
              <div className="text-slate-500">
                Confidence:{" "}
                <span className="font-semibold text-blue-600">
                  {record.exit_confidence !== null
                    ? formatConfidence(record.exit_confidence)
                    : "—"}
                </span>
              </div>
              <div className="text-slate-500">
                BBox:{" "}
                {record.exit_bbox
                  ? `[${record.exit_bbox.x1}, ${record.exit_bbox.y1}, ${record.exit_bbox.x2}, ${record.exit_bbox.y2}]`
                  : "—"}
              </div>
              <div className="flex gap-2 pt-1">
                {record.exit_raw_url && (
                  <a
                    href={record.exit_raw_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Toàn cảnh
                  </a>
                )}
                {record.exit_plate_url && (
                  <a
                    href={record.exit_plate_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Biển số
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function GateMonitor() {
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState("camera"); // "camera" | "history"
  const [gateMode, setGateMode] = useState("ENTRY"); // "ENTRY" | "EXIT"

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState(null);
  const [plateNote, setPlateNote] = useState("");
  const [activeRecord, setActiveRecord] = useState(null);

  const [records, setRecords] = useState([]);
  const [recordLimit, setRecordLimit] = useState(20);
  const [statusFilter, setStatusFilter] = useState(""); // "" | "ENTRY" | "EXIT"
  const [plateSearch, setPlateSearch] = useState("");
  const [selectedHistory, setSelectedHistory] = useState(null);

  const [loadingRecords, setLoadingRecords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const loadHealth = useCallback(async () => {
    try {
      const data = await fetchHealth(DEFAULT_API_URL);
      setHealth(data);
      setHealthError(null);
    } catch (err) {
      setHealth(null);
      setHealthError(err.message);
    }
  }, []);

  const loadRecords = useCallback(
    async (opts = {}) => {
      setLoadingRecords(true);
      setErrorMsg(null);
      try {
        const data = await fetchRecords(DEFAULT_API_URL, {
          limit: opts.limit ?? recordLimit,
          status: opts.status ?? statusFilter,
          plate: opts.plate ?? plateSearch,
        });
        setRecords(data);
        setSelectedHistory((prev) => {
          if (!data.length) return null;
          if (prev) {
            const found = data.find((item) => item.id === prev.id);
            if (found) return found;
          }
          return data[0];
        });
      } catch (err) {
        setErrorMsg(err.message);
      } finally {
        setLoadingRecords(false);
      }
    },
    [recordLimit, statusFilter, plateSearch],
  );

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  useEffect(() => {
    if (activeTab === "history") {
      loadRecords();
    }
  }, [activeTab, loadRecords]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const handleFilePick = (file) => {
    const check = validateImageFile(file);
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }
    setErrorMsg(null);
    setSelectedFile(file);
    setActiveRecord(null);
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmitGate = async () => {
    if (!selectedFile) {
      setErrorMsg("Hãy chọn ảnh chụp xe máy trước khi quét.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await submitVehicleGate(DEFAULT_API_URL, gateMode, selectedFile, plateNote);
      setActiveRecord(result);
      setPlateNote("");
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const currentCamUrl =
    activeRecord?.status === "EXIT"
      ? activeRecord.exit_raw_url
      : activeRecord?.entry_raw_url || localPreviewUrl;
  const currentCamBBox =
    activeRecord?.status === "EXIT" ? activeRecord.exit_bbox : activeRecord?.entry_bbox;
  const currentPlateUrl =
    activeRecord?.status === "EXIT"
      ? activeRecord.exit_plate_url
      : activeRecord?.entry_plate_url;
  const currentConfidence =
    activeRecord?.status === "EXIT"
      ? activeRecord.exit_confidence
      : activeRecord?.entry_confidence;

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-900">
      {/* Top Gate Telemetry Bar */}
      <header className="border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-wide text-slate-900">
                  SMART PARKING — GATE-01 MONITOR
                </h1>
                <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                  MOTORCYCLE LANE
                </span>
              </div>
              <p className="font-mono text-xs text-slate-500">
                API: {DEFAULT_API_URL}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {health ? (
              <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono text-xs font-medium text-emerald-700">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>ONLINE</span>
                <span className="text-emerald-300">|</span>
                <span className="text-slate-700">{health.version}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 font-mono text-xs font-medium text-rose-700">
                <Activity className="h-3.5 w-3.5" />
                <span>{healthError ? "BACKEND OFFLINE" : "CHECKING..."}</span>
              </div>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                loadHealth();
                if (activeTab === "history") loadRecords();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Segmented Control: Tab 1 vs Tab 2 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Chế độ hiển thị"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-200/70 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "camera"}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab("camera");
              }}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "camera"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ScanLine className="h-4 w-4 text-emerald-600" />
              Nhận Diện Biển Số
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab("history");
              }}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "history"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <History className="h-4 w-4 text-emerald-600" />
              Nhật Ký Xe Vào Bãi (PostgreSQL)
            </button>
          </div>

          {/* Cong tac chon Cong Vao (ENTRY) / Cong Ra (EXIT) khi o Tab 1 */}
          {activeTab === "camera" && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setGateMode("ENTRY");
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-all ${
                  gateMode === "ENTRY"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Cổng Vào (ENTRY)
              </button>
              <button
                type="button"
                onClick={() => {
                  setGateMode("EXIT");
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-all ${
                  gateMode === "EXIT"
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                Cổng Ra (EXIT)
              </button>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* TAB 1: Nhan Dien Bien So (POST /entry hoac POST /exit) */}
        {activeTab === "camera" && (
          <div className="space-y-6">
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Camera Input */}
              <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ScanLine className="h-4 w-4 text-emerald-600" />
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                      Ảnh Toàn Cảnh ({gateMode})
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {activeRecord
                      ? `RECORD #${activeRecord.id} • ${activeRecord.status}`
                      : `API: POST /parking/${gateMode.toLowerCase()}`}
                  </span>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFilePick(file);
                  }}
                  className="relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-md border border-slate-300 bg-slate-900"
                >
                  {currentCamUrl ? (
                    <AnnotatedImage
                      src={currentCamUrl}
                      alt="Motorcycle gate capture"
                      bbox={currentCamBBox}
                      label={activeRecord?.plate_number}
                      maxHeightClass="max-h-[360px]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-col items-center gap-2 p-8 text-center text-slate-300 transition-colors hover:text-white"
                    >
                      <Upload className="h-8 w-8 text-slate-400" />
                      <span className="text-sm font-medium">
                        Chọn hoặc kéo thả ảnh xe máy vào đây
                      </span>
                      <span className="font-mono text-xs text-slate-400">
                        JPG / PNG / WebP — tối đa 10 MB
                      </span>
                    </button>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFilePick(file);
                      e.target.value = "";
                    }}
                  />
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-4 w-4" />
                    Chọn ảnh khác
                  </Button>

                  <input
                    type="text"
                    value={plateNote}
                    onChange={(e) => setPlateNote(e.target.value)}
                    placeholder="Ghi đè biển số thủ công (để trống để tự động OCR)"
                    className="h-10 flex-1 rounded-md border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />

                  <Button
                    type="button"
                    disabled={!selectedFile || submitting}
                    onClick={handleSubmitGate}
                    className={
                      gateMode === "EXIT"
                        ? "bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500/40"
                        : ""
                    }
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Đang xử lý...
                      </>
                    ) : gateMode === "EXIT" ? (
                      <>
                        <ArrowUpFromLine className="h-4 w-4" />
                        Cho Xe Ra (EXIT)
                      </>
                    ) : (
                      <>
                        <ArrowDownToLine className="h-4 w-4" />
                        Cho Xe Vào (ENTRY)
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Right: Plate Crop & Telemetry */}
              <div className="flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                      Ảnh Biển Số (MinIO)
                    </h2>
                    {activeRecord ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-xs font-medium ${
                          activeRecord.status === "EXIT"
                            ? "border-blue-200 bg-blue-50 text-blue-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {activeRecord.status}
                      </span>
                    ) : (
                      <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-500">
                        WAITING
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
                    <div className="flex h-32 w-36 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900 p-1.5">
                      {currentPlateUrl ? (
                        <img
                          src={currentPlateUrl}
                          alt="Cropped license plate"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <p className="text-center font-mono text-[11px] text-slate-400">
                          Chưa có ảnh
                        </p>
                      )}
                    </div>

                    <div className="flex-1 space-y-3 font-mono">
                      <div>
                        <div className="text-[11px] text-slate-500">BIỂN SỐ (OCR)</div>
                        <div className="mt-0.5 truncate text-2xl font-bold tracking-wider text-slate-900">
                          {activeRecord
                            ? activeRecord.plate_number || "Không đọc được"
                            : "—"}
                        </div>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[11px] text-slate-500">ĐỘ TIN CẬY:</span>
                        <span className="text-base font-bold text-emerald-600">
                          {currentConfidence !== null && currentConfidence !== undefined
                            ? formatConfidence(currentConfidence)
                            : "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 font-mono text-xs">
                    <div className="rounded border border-slate-200 bg-slate-50 p-3">
                      <dt className="text-slate-500">GIỜ VÀO (ENTRY)</dt>
                      <dd className="mt-1 text-slate-800">
                        {activeRecord ? formatTimestamp(activeRecord.entry_at) : "—"}
                      </dd>
                    </div>
                    {activeRecord?.status === "EXIT" && (
                      <div className="rounded border border-blue-200 bg-blue-50/60 p-3">
                        <dt className="text-blue-700">GIỜ RA (EXIT) & THỜI LƯỢNG</dt>
                        <dd className="mt-1 text-slate-900">
                          {formatTimestamp(activeRecord.exit_at)} •{" "}
                          <strong>{formatDuration(activeRecord.duration_minutes)}</strong>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                {activeRecord && (
                  <div className="flex gap-2 border-t border-slate-200 pt-3">
                    <Button asChild variant="secondary" size="sm" className="flex-1">
                      <a href={currentCamUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Ảnh gốc
                      </a>
                    </Button>
                    {currentPlateUrl && (
                      <Button asChild variant="secondary" size="sm" className="flex-1">
                        <a href={currentPlateUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Ảnh biển số
                        </a>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Khi xe vua EXIT xong: hien luon khu vuc doi chieu du 4 anh ben duoi */}
            {activeRecord?.status === "EXIT" && <ExitComparisonPanel record={activeRecord} />}
          </div>
        )}

        {/* TAB 2: Nhat Ky Xe Vao/Ra (GET /api/v1/parking/records) */}
        {activeTab === "history" && (
          <div className="space-y-6">
            {selectedHistory?.status === "EXIT" ? (
              <ExitComparisonPanel record={selectedHistory} />
            ) : (
              <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Camera className="h-4 w-4 text-emerald-600" />
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                        Ảnh Toàn Cảnh (ENTRY)
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-slate-500">
                      {selectedHistory ? `RECORD #${selectedHistory.id}` : "CHƯA CHỌN LƯỢT XE"}
                    </span>
                  </div>

                  <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-md border border-slate-300 bg-slate-900">
                    {selectedHistory?.entry_raw_url ? (
                      <AnnotatedImage
                        src={selectedHistory.entry_raw_url}
                        alt={`Full capture #${selectedHistory.id}`}
                        bbox={selectedHistory.entry_bbox}
                        label={selectedHistory.plate_number}
                        maxHeightClass="max-h-[340px]"
                      />
                    ) : (
                      <p className="font-mono text-xs text-slate-400">
                        Chọn một dòng trong bảng bên dưới để xem ảnh toàn cảnh
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                        Ảnh Biển Số (ENTRY)
                      </h2>
                      {selectedHistory && (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700">
                          ĐANG GỬI
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
                      <div className="flex h-32 w-36 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900 p-1.5">
                        {selectedHistory?.entry_plate_url ? (
                          <img
                            src={selectedHistory.entry_plate_url}
                            alt={`Plate #${selectedHistory.id}`}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <p className="text-center font-mono text-[11px] text-slate-400">
                            Chưa có ảnh
                          </p>
                        )}
                      </div>

                      <div className="flex-1 space-y-3 font-mono">
                        <div>
                          <div className="text-[11px] text-slate-500">BIỂN SỐ (OCR)</div>
                          <div className="mt-0.5 truncate text-2xl font-bold tracking-wider text-slate-900">
                            {selectedHistory
                              ? selectedHistory.plate_number || "Không đọc được"
                              : "—"}
                          </div>
                        </div>
                        <div className="text-xs text-slate-600">
                          {selectedHistory ? formatTimestamp(selectedHistory.entry_at) : "—"}
                        </div>
                      </div>
                    </div>

                    <div className="rounded border border-slate-200 bg-slate-50 p-3 font-mono text-xs">
                      <div className="text-slate-500">TỌA ĐỘ BBOX & ĐỘ TIN CẬY</div>
                      <div className="mt-1 text-slate-800">
                        {selectedHistory
                          ? `conf=${formatConfidence(selectedHistory.entry_confidence)} • [${selectedHistory.entry_bbox.x1}, ${selectedHistory.entry_bbox.y1}, ${selectedHistory.entry_bbox.x2}, ${selectedHistory.entry_bbox.y2}]`
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {selectedHistory && (
                    <div className="flex gap-2 border-t border-slate-200 pt-3">
                      <Button asChild variant="secondary" size="sm" className="flex-1">
                        <a href={selectedHistory.entry_raw_url} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Ảnh gốc
                        </a>
                      </Button>
                      {selectedHistory.entry_plate_url && (
                        <Button asChild variant="secondary" size="sm" className="flex-1">
                          <a
                            href={selectedHistory.entry_plate_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Ảnh biển số
                          </a>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Bang lich su + bo loc */}
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                    Nhật Ký Xe Vào/Ra (PostgreSQL)
                  </h2>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                    {records.length} lượt
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={plateSearch}
                      onChange={(e) => setPlateSearch(e.target.value)}
                      placeholder="Tìm biển số..."
                      className="h-8 w-40 rounded-md border border-slate-300 bg-white pr-2 pl-8 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="ENTRY">Đang gửi (ENTRY)</option>
                    <option value="EXIT">Đã ra (EXIT)</option>
                  </select>

                  <select
                    value={recordLimit}
                    onChange={(e) => setRecordLimit(Number(e.target.value))}
                    className="h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>

                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={loadingRecords}
                    onClick={() => loadRecords()}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingRecords ? "animate-spin" : ""}`} />
                    Tải lại
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-mono text-xs uppercase text-slate-500">
                      <th className="px-3 py-2.5">ID</th>
                      <th className="px-3 py-2.5">Ảnh biển số</th>
                      <th className="px-3 py-2.5">Biển số</th>
                      <th className="px-3 py-2.5">Trạng thái</th>
                      <th className="px-3 py-2.5">Giờ vào</th>
                      <th className="px-3 py-2.5">Giờ ra</th>
                      <th className="px-3 py-2.5">Thời lượng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {loadingRecords && records.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                          Đang tải lịch sử...
                        </td>
                      </tr>
                    ) : records.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                          Không có lượt xe nào khớp bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      records.map((rec) => {
                        const isSelected = selectedHistory?.id === rec.id;
                        return (
                          <tr
                            key={rec.id}
                            onClick={() => setSelectedHistory(rec)}
                            className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                              isSelected ? "bg-emerald-50/70" : ""
                            }`}
                          >
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                              #{rec.id}
                            </td>
                            <td className="px-3 py-2.5">
                              {rec.entry_plate_url ? (
                                <img
                                  src={rec.entry_plate_url}
                                  alt={`Plate #${rec.id}`}
                                  className="h-10 w-16 rounded border border-slate-200 bg-slate-100 object-contain"
                                />
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-900">
                              {rec.plate_number || (
                                <span className="font-normal text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs">
                              {rec.status === "EXIT" ? (
                                <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                                  EXIT
                                </span>
                              ) : (
                                <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                                  ENTRY
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                              {formatTimestamp(rec.entry_at)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                              {formatTimestamp(rec.exit_at)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs font-medium text-slate-800">
                              {formatDuration(rec.duration_minutes)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

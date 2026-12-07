"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  ScanLine,
  Upload,
} from "lucide-react";

import { Button } from "./ui/button";
import {
  DEFAULT_API_URL,
  detectPlate,
  fetchHealth,
  fetchRecords,
  formatConfidence,
  formatTimestamp,
  toOverlayBoxPercent,
  validateImageFile,
} from "../lib/parking.mjs";

export function GateMonitor() {
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState("camera"); // "camera" | "history"

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState(null);
  const [plateNote, setPlateNote] = useState("");

  const [activeRecord, setActiveRecord] = useState(null);
  const [imgDims, setImgDims] = useState({ width: 0, height: 0 });

  const [records, setRecords] = useState([]);
  const [recordLimit, setRecordLimit] = useState(20);
  const [selectedHistory, setSelectedHistory] = useState(null);
  const [historyImgDims, setHistoryImgDims] = useState({ width: 0, height: 0 });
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

  const loadRecords = useCallback(async (limit = recordLimit) => {
    setLoadingRecords(true);
    setErrorMsg(null);
    try {
      const data = await fetchRecords(DEFAULT_API_URL, limit);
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
  }, [recordLimit]);

  // Chi kiem tra /health luc mo trang; KHONG tu dong goi /records o tab Camera
  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  // Chi goi GET /api/v1/parking/records khi nguoi dung chuyen sang tab Lich su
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
    setImgDims({ width: 0, height: 0 });
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  // Chi goi duy nhat 1 API POST /api/v1/parking/detect
  const handleDetect = async () => {
    if (!selectedFile) {
      setErrorMsg("Hãy chọn ảnh chụp xe máy trước khi quét.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await detectPlate(DEFAULT_API_URL, selectedFile, plateNote);
      setActiveRecord(result);
      setPlateNote("");
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectHistory = (rec) => {
    setErrorMsg(null);
    setHistoryImgDims({ width: 0, height: 0 });
    setSelectedHistory(rec);
  };

  const displayImageUrl = activeRecord?.raw_image_url || localPreviewUrl;
  const overlayBox = activeRecord
    ? toOverlayBoxPercent(activeRecord.bbox, imgDims.width, imgDims.height)
    : null;
  const historyOverlayBox = selectedHistory
    ? toOverlayBoxPercent(selectedHistory.bbox, historyImgDims.width, historyImgDims.height)
    : null;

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
        {/* Segmented Control: Chuyen giua Tab Camera va Tab Nhat Ky */}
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
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* TAB 1: Quet Camera (chi goi POST /api/v1/parking/detect) */}
        {activeTab === "camera" && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Camera Feed & Upload */}
            <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ScanLine className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                    Ảnh Toàn Cảnh
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500">
                  {activeRecord ? `RECORD #${activeRecord.id}` : "SIMULATED CAM INPUT"}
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
                {displayImageUrl ? (
                  <div className="relative inline-block max-w-full">
                    <img
                      src={displayImageUrl}
                      alt="Motorcycle gate capture"
                      onLoad={(e) =>
                        setImgDims({
                          width: e.currentTarget.naturalWidth,
                          height: e.currentTarget.naturalHeight,
                        })
                      }
                      className="block max-h-[360px] w-auto object-contain"
                    />
                    {overlayBox && (
                      <div
                        style={{
                          left: `${overlayBox.left}%`,
                          top: `${overlayBox.top}%`,
                          width: `${overlayBox.width}%`,
                          height: `${overlayBox.height}%`,
                        }}
                        className="pointer-events-none absolute border-2 border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
                      >
                        <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-xs">
                          {activeRecord.plate_number || "PLATE"}
                        </span>
                      </div>
                    )}
                  </div>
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
                  onClick={handleDetect}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang quét...
                    </>
                  ) : (
                    <>
                      <ScanLine className="h-4 w-4" />
                      Quét biển số
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Right: Plate Crop & Telemetry Readout */}
            <div className="flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                    Ảnh Biển Số (MinIO)
                  </h2>
                  {activeRecord ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      DETECTED
                    </span>
                  ) : (
                    <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-500">
                      WAITING
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
                  <div className="flex h-32 w-36 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900 p-1.5">
                    {activeRecord?.plate_image_url ? (
                      <img
                        src={activeRecord.plate_image_url}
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
                        {activeRecord ? formatConfidence(activeRecord.confidence) : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-3 font-mono text-xs">
                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <dt className="text-slate-500">TỌA ĐỘ BBOX (PIXEL)</dt>
                    <dd className="mt-1 text-slate-800">
                      {activeRecord
                        ? `x1=${activeRecord.bbox.x1}, y1=${activeRecord.bbox.y1}, x2=${activeRecord.bbox.x2}, y2=${activeRecord.bbox.y2}`
                        : "—"}
                    </dd>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 p-3">
                    <dt className="text-slate-500">THỜI GIAN GHI NHẬN</dt>
                    <dd className="mt-1 text-slate-800">
                      {activeRecord ? formatTimestamp(activeRecord.created_at) : "—"}
                    </dd>
                  </div>
                </dl>
              </div>

              {activeRecord && (
                <div className="flex gap-2 border-t border-slate-200 pt-3">
                  <Button asChild variant="secondary" size="sm" className="flex-1">
                    <a href={activeRecord.raw_image_url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Ảnh gốc
                    </a>
                  </Button>
                  {activeRecord.plate_image_url && (
                    <Button asChild variant="secondary" size="sm" className="flex-1">
                      <a href={activeRecord.plate_image_url} target="_blank" rel="noreferrer">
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

        {/* TAB 2: Nhat Ky Xe Vao Bai (chi goi GET /api/v1/parking/records) */}
        {activeTab === "history" && (
          <div className="space-y-6">
            {/* 2 khung xem chi tiet: Toan canh (trai) + Anh bien so (phai) */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-emerald-600" />
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                      Ảnh Toàn Cảnh
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {selectedHistory ? `RECORD #${selectedHistory.id}` : "CHƯA CHỌN LƯỢT XE"}
                  </span>
                </div>

                <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden rounded-md border border-slate-300 bg-slate-900">
                  {selectedHistory?.raw_image_url ? (
                    <div className="relative inline-block max-w-full">
                      <img
                        src={selectedHistory.raw_image_url}
                        alt={`Full capture #${selectedHistory.id}`}
                        onLoad={(e) =>
                          setHistoryImgDims({
                            width: e.currentTarget.naturalWidth,
                            height: e.currentTarget.naturalHeight,
                          })
                        }
                        className="block max-h-[340px] w-auto object-contain"
                      />
                      {historyOverlayBox && (
                        <div
                          style={{
                            left: `${historyOverlayBox.left}%`,
                            top: `${historyOverlayBox.top}%`,
                            width: `${historyOverlayBox.width}%`,
                            height: `${historyOverlayBox.height}%`,
                          }}
                          className="pointer-events-none absolute border-2 border-emerald-400 shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
                        >
                          <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white shadow-xs">
                            {selectedHistory.plate_number || "PLATE"}
                          </span>
                        </div>
                      )}
                    </div>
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
                      Ảnh Biển Số
                    </h2>
                    {selectedHistory && (
                      <span className="font-mono text-xs font-semibold text-emerald-600">
                        {formatConfidence(selectedHistory.confidence)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
                    <div className="flex h-32 w-36 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-slate-900 p-1.5">
                      {selectedHistory?.plate_image_url ? (
                        <img
                          src={selectedHistory.plate_image_url}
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
                        {selectedHistory ? formatTimestamp(selectedHistory.created_at) : "—"}
                      </div>
                    </div>
                  </div>

                  <div className="rounded border border-slate-200 bg-slate-50 p-3 font-mono text-xs">
                    <div className="text-slate-500">TỌA ĐỘ BBOX (PIXEL)</div>
                    <div className="mt-1 text-slate-800">
                      {selectedHistory
                        ? `x1=${selectedHistory.bbox.x1}, y1=${selectedHistory.bbox.y1}, x2=${selectedHistory.bbox.x2}, y2=${selectedHistory.bbox.y2}`
                        : "—"}
                    </div>
                  </div>
                </div>

                {selectedHistory && (
                  <div className="flex gap-2 border-t border-slate-200 pt-3">
                    <Button asChild variant="secondary" size="sm" className="flex-1">
                      <a href={selectedHistory.raw_image_url} target="_blank" rel="noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        Ảnh gốc
                      </a>
                    </Button>
                    {selectedHistory.plate_image_url && (
                      <Button asChild variant="secondary" size="sm" className="flex-1">
                        <a href={selectedHistory.plate_image_url} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Ảnh biển số
                        </a>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Bang lich su */}
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800">
                    Nhật Ký Xe Vào Bãi (PostgreSQL)
                  </h2>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                    {records.length} lượt gần nhất
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 font-mono text-xs text-slate-600">
                    <span>Hiển thị:</span>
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
                  </label>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={loadingRecords}
                    onClick={() => loadRecords(recordLimit)}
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
                      <th className="px-3 py-2.5">Độ tin cậy</th>
                      <th className="px-3 py-2.5">BBox</th>
                      <th className="px-3 py-2.5">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {loadingRecords && records.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                          Đang tải lịch sử...
                        </td>
                      </tr>
                    ) : records.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                          Chưa có lượt xe nào được ghi nhận.
                        </td>
                      </tr>
                    ) : (
                      records.map((rec) => {
                        const isSelected = selectedHistory?.id === rec.id;
                        return (
                          <tr
                            key={rec.id}
                            onClick={() => handleSelectHistory(rec)}
                            className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                              isSelected ? "bg-emerald-50/70" : ""
                            }`}
                          >
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                              #{rec.id}
                            </td>
                            <td className="px-3 py-2.5">
                              {rec.plate_image_url ? (
                                <img
                                  src={rec.plate_image_url}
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
                            <td className="px-3 py-2.5 font-mono text-xs font-semibold text-emerald-600">
                              {formatConfidence(rec.confidence)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                              [{rec.bbox.x1}, {rec.bbox.y1}, {rec.bbox.x2}, {rec.bbox.y2}]
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs text-slate-700">
                              {formatTimestamp(rec.created_at)}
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

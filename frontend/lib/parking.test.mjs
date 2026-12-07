import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildApiUrl,
  formatConfidence,
  formatDuration,
  toOverlayBoxPercent,
  validateImageFile,
} from "./parking.mjs";

describe("buildApiUrl", () => {
  it("joins base URL and path without duplicate slashes", () => {
    assert.equal(
      buildApiUrl("http://localhost:8000/", "/api/v1/parking/entry"),
      "http://localhost:8000/api/v1/parking/entry",
    );
    assert.equal(
      buildApiUrl("http://localhost:8000", "health"),
      "http://localhost:8000/health",
    );
  });
});

describe("formatConfidence", () => {
  it("formats scores into percentages with 1 decimal place", () => {
    assert.equal(formatConfidence(0.9066), "90.7%");
    assert.equal(formatConfidence(1), "100.0%");
    assert.equal(formatConfidence(0), "0.0%");
  });

  it("clamps out-of-range or invalid values safely", () => {
    assert.equal(formatConfidence(1.5), "100.0%");
    assert.equal(formatConfidence(-0.2), "0.0%");
    assert.equal(formatConfidence(NaN), "0.0%");
  });
});

describe("formatDuration", () => {
  it("formats parking durations in Vietnamese", () => {
    assert.equal(formatDuration(null), "—");
    assert.equal(formatDuration(0), "< 1 phút");
    assert.equal(formatDuration(45), "45 phút");
    assert.equal(formatDuration(60), "1 giờ");
    assert.equal(formatDuration(125), "2 giờ 5 phút");
  });
});

describe("toOverlayBoxPercent", () => {
  it("converts pixel bbox into responsive percentage coordinates", () => {
    const res = toOverlayBoxPercent({ x1: 100, y1: 50, x2: 300, y2: 150 }, 500, 250);
    assert.deepEqual(res, {
      left: 20,
      top: 20,
      width: 40,
      height: 40,
    });
  });

  it("returns null for invalid image dimensions or inverted boxes", () => {
    assert.equal(toOverlayBoxPercent({ x1: 100, y1: 50, x2: 50, y2: 150 }, 500, 250), null);
    assert.equal(toOverlayBoxPercent({ x1: 10, y1: 10, x2: 20, y2: 20 }, 0, 250), null);
  });
});

describe("validateImageFile", () => {
  it("accepts valid image files", () => {
    const res = validateImageFile({ type: "image/jpeg", size: 42_000 });
    assert.equal(res.valid, true);
    assert.equal(res.error, null);
  });

  it("rejects non-image, empty, or oversized files", () => {
    assert.equal(validateImageFile(null).valid, false);
    assert.equal(validateImageFile({ type: "text/plain", size: 100 }).valid, false);
    assert.equal(validateImageFile({ type: "image/png", size: 0 }).valid, false);
    assert.equal(validateImageFile({ type: "image/jpeg", size: 12 * 1024 * 1024 }).valid, false);
  });
});

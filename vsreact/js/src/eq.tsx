// Native biquad response display. Handles adjust frequency, gain and Q.

import { useMemo, useRef } from "react";
import { arrowKeys } from "./interaction";
import type { KeyEventPayload } from "./primitives";
import { View, Text } from "./primitives";
import { ResponsePlot } from "./responsePlot";
import { accentColor as themeAccent, skin } from "./theme";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type FilterType =
  | "peak"
  | "lowshelf"
  | "highshelf"
  | "lowpass"
  | "highpass"
  | "bandpass"
  | "notch";

export interface EQBand {
  type: FilterType;
  /** Center/corner frequency in Hz (20..20000). */
  freq: number;
  /** Boost/cut in dB (peak & shelves). Default 0. */
  gainDb?: number;
  /** Resonance. Default 0.71. */
  q?: number;
}

/** RBJ cookbook biquad magnitude at `atHz`, in dB. */
export function biquadMagnitudeDb(band: EQBand, atHz: number, sampleRate = 48000): number {
  const w = (2 * Math.PI * clamp(atHz, 1, sampleRate / 2 - 1)) / sampleRate;
  return response(coefficients(band, sampleRate), Math.cos(w), Math.sin(w));
}

function coefficients(band: EQBand, sampleRate: number) {
  const { type, freq } = band;
  const gainDb = band.gainDb ?? 0;
  const q = Math.max(0.05, band.q ?? 0.71);

  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * clamp(freq, 1, sampleRate / 2 - 1)) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * q);
  const rootA2Alpha = 2 * Math.sqrt(A) * alpha;

  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (type) {
    case "peak":
      b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
      break;
    case "lowpass":
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case "highpass":
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case "bandpass":
      b0 = alpha; b1 = 0; b2 = -alpha;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case "notch":
      b0 = 1; b1 = -2 * cos; b2 = 1;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case "lowshelf":
      b0 = A * (A + 1 - (A - 1) * cos + rootA2Alpha);
      b1 = 2 * A * (A - 1 - (A + 1) * cos);
      b2 = A * (A + 1 - (A - 1) * cos - rootA2Alpha);
      a0 = A + 1 + (A - 1) * cos + rootA2Alpha;
      a1 = -2 * (A - 1 + (A + 1) * cos);
      a2 = A + 1 + (A - 1) * cos - rootA2Alpha;
      break;
    case "highshelf":
      b0 = A * (A + 1 + (A - 1) * cos + rootA2Alpha);
      b1 = -2 * A * (A - 1 + (A + 1) * cos);
      b2 = A * (A + 1 + (A - 1) * cos - rootA2Alpha);
      a0 = A + 1 - (A - 1) * cos + rootA2Alpha;
      a1 = 2 * (A - 1 - (A + 1) * cos);
      a2 = A + 1 - (A - 1) * cos - rootA2Alpha;
      break;
  }

  return { bx: b0 + b2, by: b0 - b2, b1, ax: a0 + a2, ay: a0 - a2, a1 };
}

// Rotate numerator and denominator by e^jw before taking their magnitudes.
// This avoids catastrophic cancellation in low frequency, high-Q bands.
function response(c: ReturnType<typeof coefficients>, cos: number, sin: number) {
  const real = c.bx * cos + c.b1, imag = c.by * sin;
  const denReal = c.ax * cos + c.a1, denImag = c.ay * sin;
  const ratio = (real * real + imag * imag) / Math.max(1e-30, denReal * denReal + denImag * denImag);
  return 10 * Math.log10(Math.max(1e-12, ratio));
}

/** The summed response of all bands at `atHz`, in dB. */
export function eqResponseDb(bands: EQBand[], atHz: number, sampleRate = 48000): number {
  let db = 0;
  for (const band of bands) db += biquadMagnitudeDb(band, atHz, sampleRate);
  return db;
}

const FREQ_MIN = 20;
const FREQ_MAX = 20000;
const logSpan = Math.log(FREQ_MAX / FREQ_MIN);

/** 0..1 position ↔ 20..20k Hz on a log scale. */
export const eqXToHz = (x01: number) => FREQ_MIN * Math.exp(clamp(x01, 0, 1) * logSpan);
export const eqHzToX = (hz: number) => Math.log(clamp(hz, FREQ_MIN, FREQ_MAX) / FREQ_MIN) / logSpan;

export interface EQCurveProps {
  bands: EQBand[];
  width?: number;
  height?: number;
  /** Vertical range: ±dbRange dB. Default 18. */
  dbRange?: number;
  /** Response sampling resolution. Defaults to 96 frequency intervals. */
  columns?: number;
  /** Host sample rate, used to evaluate the biquads. Default 48000. */
  sampleRate?: number;
  disabled?: boolean;
  trackColor?: string;
  /** The response fill. */
  color?: string;
  handleColor?: string;
  label?: string;
  /** A node was dragged (freq/gain) or wheeled (q). */
  onChange?: (index: number, band: EQBand) => void;
  onBegin?: (index: number) => void;
  onEnd?: (index: number) => void;
}

/** The EQ display every plugin wants: the real summed biquad response,
    with one draggable node per band (x = freq on a log scale, y = gain)
    and the wheel adjusting Q. */
export function EQCurve({
  bands,
  width = 220,
  height = 96,
  dbRange: range = 18,
  columns = 96,
  sampleRate = 48000,
  disabled,
  trackColor = skin().name === "classic" ? "#141714" : skin().screen,
  color = skin().name === "classic" ? themeAccent("60") : skin().readout.slice(0, 7) + "36",
  handleColor = skin().name === "classic" ? "#ECF2E8" : skin().readout,
  label,
  onChange,
  onBegin,
  onEnd,
}: EQCurveProps) {
  const start = useRef<{ freq: number; gainDb: number }>({ freq: 1000, gainDb: 0 });
  const mid = height / 2;
  const dbRange = Number.isFinite(range) && range > 0 ? range : 18;
  const rate = Number.isFinite(sampleRate) && sampleRate > 2 ? sampleRate : 48000;
  const t = skin();
  const HANDLE = 22;

  const yOfDb = (db: number) => mid - (clamp(db, -dbRange, dbRange) / dbRange) * (mid - 4);

  const node = (band: EQBand, index: number) => {
    const x = eqHzToX(band.freq) * width;
    const y = yOfDb(band.gainDb ?? 0);
    const handlers = disabled
      ? {}
      : {
          keyFilter: arrowKeys,
          onKeyDown: ({ key, shift }: KeyEventPayload) => {
            const step = shift ? 0.1 : 1;
            const dx = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
            const dy = key === "ArrowUp" ? 1 : key === "ArrowDown" ? -1 : 0;
            if (!dx && !dy) return;
            onBegin?.(index);
            onChange?.(index, dx
              ? { ...band, freq: clamp(band.freq * 2 ** (dx * step / 12), 20, 20000) }
              : { ...band, gainDb: clamp((band.gainDb ?? 0) + dy * step, -dbRange, dbRange) });
            onEnd?.(index);
          },
          onDragStart: () => {
            start.current = { freq: band.freq, gainDb: band.gainDb ?? 0 };
            onBegin?.(index);
          },
          onDrag: (e: { dx: number; dy: number }) => {
            const x01 = clamp(eqHzToX(start.current.freq) + e.dx / width, 0, 1);
            onChange?.(index, {
              ...band,
              freq: Math.round(eqXToHz(x01)),
              gainDb: clamp(start.current.gainDb - (e.dy / (mid - 4)) * dbRange, -dbRange, dbRange),
            });
          },
          onDragEnd: () => onEnd?.(index),
          onWheel: (e: { dy: number }) => {
            if (!e.dy) return;
            const q = Math.max(0.05, band.q ?? 0.71);
            onBegin?.(index);
            onChange?.(index, { ...band, q: clamp(q * Math.exp(e.dy * 1.4), 0.1, 18) });
            onEnd?.(index);
          },
        };

    return (
      <View
        key={index}
        className={`absolute items-center justify-center ${disabled ? "" : "cursor-pointer"}`}
        style={{ left: x - HANDLE / 2, top: y - HANDLE / 2, width: HANDLE, height: HANDLE }}
        {...handlers}
      >
        <View
          className="rounded-full border"
          style={{ width: 10, height: 10, backgroundColor: handleColor, borderColor: t.screen, borderWidth: 1.5 }}
        />
      </View>
    );
  };

  // Cache the log-spaced trigonometric grid for the life of this editor.
  // Each drag now computes one set of coefficients per band, not per pixel.
  const count = Math.max(2, Math.min(4096, Math.round(columns) || 96));
  const samples = useMemo(() => Array.from({ length: count + 1 }, (_, i) => {
    const w = (2 * Math.PI * Math.min(rate / 2 - 1, eqXToHz(i / count))) / rate;
    return { x: ((i * width) / count).toFixed(2), cos: Math.cos(w), sin: Math.sin(w) };
  }), [count, width, rate]);
  const trace = useMemo(() => {
    const filters = bands.map(band => coefficients(band, rate));
    return samples.map(({ x, cos, sin }, i) => {
      let db = 0;
      for (const filter of filters) db += response(filter, cos, sin);
      return (i ? "L " : "M ") + x + " " + yOfDb(db).toFixed(2);
    }).join(" ");
  }, [samples, bands, rate, dbRange, height]);

  const body = (
    <View
      className={`relative rounded overflow-hidden ${disabled ? "opacity-40" : ""}`}
      style={{ width, height, backgroundColor: trackColor, borderRadius: t.radius }}
    >
      <ResponsePlot width={width} height={height} base={mid} line={trace} color={color} />
      {bands.map(node)}
    </View>
  );

  if (label === undefined) return body;

  return (
    <View className="items-center gap-2">
      {body}
      <Text className="text-faint text-[10] font-bold tracking-widest">{label}</Text>
    </View>
  );
}

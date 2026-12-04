"use client";

import { type ReactNode, useId } from "react";

/** A value held inside the slider's range, so one from a URL (a shared link, the front page's search) can't draw outside the track. */
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max));

/**
 * Two native range inputs laid over one track. Native, so it works with a
 * keyboard and a screen reader for free; `onCommit` fires on release (or a
 * keyboard step), not on every pixel, which is when a filter should apply.
 * When both handles sit at the ends the range means "any". `low` and `high`
 * may lie outside min..max (the URL can say anything): the handles and the
 * fill stop at the ends, and a bound at or past its end reads as open
 * ("Up to $900", "$600 and up").
 */
export function DualRange({
  label,
  min,
  max,
  step,
  low: rawLow,
  high: rawHigh,
  format,
  anyLabel,
  onChange,
  onCommit,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  format: (n: number) => string;
  anyLabel: string;
  onChange: (low: number, high: number) => void;
  onCommit: () => void;
}) {
  const id = useId();
  const low = clamp(rawLow, min, max);
  const high = clamp(rawHigh, low, max);
  const isAny = low <= min && high >= max;
  const pct = (n: number) => ((n - min) / Math.max(1, max - min)) * 100;
  const text = isAny ? anyLabel : low <= min ? `Up to ${format(high)}` : high >= max ? `${format(low)} and up` : `${format(low)} – ${format(high)}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span id={`${id}-label`} className="font-bold">
          {label}
        </span>
        <span className="text-ink-2" aria-hidden>
          {text}
        </span>
      </div>
      <div className="relative h-6">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line" />
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-lake"
          style={{ left: `${pct(low)}%`, right: `${100 - pct(high)}%` }}
        />
        <input
          type="range"
          className="range-thumb"
          aria-label={`${label}, minimum`}
          min={min}
          max={max}
          step={step}
          value={low}
          onChange={(e) => onChange(Math.min(Number(e.target.value), high - step), high)}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
          onTouchEnd={onCommit}
        />
        <input
          type="range"
          className="range-thumb"
          aria-label={`${label}, maximum`}
          min={min}
          max={max}
          step={step}
          value={high}
          onChange={(e) => onChange(low, Math.max(Number(e.target.value), low + step))}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
          onTouchEnd={onCommit}
        />
      </div>
    </div>
  );
}

export function SingleRange({
  label,
  min,
  max,
  step,
  value: rawValue,
  format,
  anyLabel,
  onChange,
  onCommit,
  heading,
}: {
  label: string;
  /** Shown in place of the label (which stays the slider's accessible name), for a heading with a control in it. */
  heading?: ReactNode;
  min: number;
  max: number;
  step: number;
  value: number;
  format: (n: number) => string;
  anyLabel: string;
  onChange: (value: number) => void;
  onCommit: () => void;
}) {
  const value = clamp(rawValue, min, max);
  const isAny = value >= max;
  const pct = ((value - min) / Math.max(1e-9, max - min)) * 100;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        {heading ?? <span className="font-bold">{label}</span>}
        <span className="text-ink-2" aria-hidden>
          {isAny ? anyLabel : format(value)}
        </span>
      </div>
      <div className="relative h-6">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line" />
        <div className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-lake" style={{ width: `${pct}%` }} />
        <input
          type="range"
          className="range-thumb"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={onCommit}
          onKeyUp={onCommit}
          onTouchEnd={onCommit}
        />
      </div>
    </div>
  );
}

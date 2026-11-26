"use client";

import { useEffect, useState } from "react";

type Point = { value: number; label: string };

const color = (v: number) => (v < 25 ? "text-red-400" : v < 45 ? "text-orange-400" : v <= 55 ? "text-neutral-300" : v <= 75 ? "text-lime-400" : "text-emerald-400");

/** Crypto Fear & Greed Index from alternative.me (keyless, CORS-enabled, updates daily). */
export default function FearGreed() {
  const [points, setPoints] = useState<Point[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("https://api.alternative.me/fng/?limit=31")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: { data: { value: string; value_classification: string }[] }) =>
        setPoints(j.data.map((d) => ({ value: +d.value, label: d.value_classification }))),
      )
      .catch(() => setError(true));
  }, []);

  if (error) return null; // non-essential widget: hide rather than show a broken box
  const now = points?.[0];
  const past = [["Yesterday", 1], ["Last week", 7], ["Last month", 30]] as const;

  return (
    <section aria-labelledby="fng-heading" className="rounded-xl border border-neutral-800 p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="fng-heading" className="font-semibold">Fear &amp; Greed Index</h2>
        <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer" className="text-xs text-neutral-500 hover:text-white">
          alternative.me
        </a>
      </div>
      {!now ? (
        <p className="text-sm text-neutral-500">Loading…</p>
      ) : (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className={`text-3xl font-bold tabular-nums ${color(now.value)}`}>
              {now.value} <span className="text-base font-medium">{now.label}</span>
            </p>
            <div
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={now.value}
              aria-label={`Fear and Greed: ${now.value}, ${now.label}`}
              className="relative mt-3 h-2 rounded-full bg-gradient-to-r from-red-500 via-neutral-400 to-emerald-500"
            >
              <span className="absolute -top-1 h-4 w-1 -translate-x-1/2 rounded bg-white shadow" style={{ left: `${now.value}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-neutral-500">
              <span>Extreme fear</span>
              <span>Extreme greed</span>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-4 text-sm sm:w-72">
            {past.map(([name, i]) =>
              points[i] ? (
                <div key={name}>
                  <dt className="text-xs text-neutral-500">{name}</dt>
                  <dd className={`tabular-nums ${color(points[i].value)}`}>{points[i].value}</dd>
                </div>
              ) : null,
            )}
          </dl>
        </div>
      )}
    </section>
  );
}

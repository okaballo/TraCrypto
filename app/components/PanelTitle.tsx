"use client";

import { useId, useState, type ReactNode } from "react";

/** Panel heading with a "?" toggle that reveals a plain-language explanation underneath. */
export default function PanelTitle({
  title,
  id,
  className = "font-semibold",
  right,
  label,
  children,
}: {
  title: string;
  id?: string;
  className?: string;
  right?: ReactNode;
  /** Screen-reader name for the "?" button; defaults to English "What is {title}?". */
  label?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const helpId = useId();

  return (
    <div className="mb-3">
      <div className="flex items-center gap-2">
        <h2 id={id} className={className}>{title}</h2>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={helpId}
          aria-label={label ?? `What is ${title}?`}
          // after: pseudo-element enlarges the tap target without making the circle bigger
          className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs after:absolute after:-inset-2.5 after:content-[''] ${
            open ? "border-neutral-400 bg-neutral-700 text-white" : "border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-white"
          }`}
        >
          ?
        </button>
        {right && <div className="ml-auto">{right}</div>}
      </div>
      <div
        id={helpId}
        hidden={!open}
        className="mt-2 flex flex-col gap-2 rounded-lg border border-neutral-800 bg-neutral-900 p-3 text-xs leading-relaxed text-neutral-300"
      >
        {children}
      </div>
    </div>
  );
}

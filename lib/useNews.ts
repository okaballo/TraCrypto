"use client";

import { useSyncExternalStore } from "react";
import type { NewsResponse } from "./news";

// One shared /api/news poll for every component on the page (news list + sentiment card).
type State = { data: NewsResponse | null; error: boolean };
let state: State = { data: null, error: false };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

const set = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};

const load = () =>
  fetch("/api/news")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data: NewsResponse) => set({ data, error: false }))
    .catch(() => set({ ...state, error: true }));

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    load();
    timer = setInterval(load, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) clearInterval(timer);
  };
}

const SERVER: State = { data: null, error: false };

export function useNews(): State {
  return useSyncExternalStore(subscribe, () => state, () => SERVER);
}

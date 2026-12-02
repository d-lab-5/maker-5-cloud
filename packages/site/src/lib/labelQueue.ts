import * as React from "react";
import type { Size } from "./labelPack";
import { callApi } from "./data";

/**
 * One print queue for every label a person prints (ADR-0035 in
 * maker-5-shared): code labels from any of their organisations, and the
 * labels they design (ADR-0036). Kept in the cloud, per person (the labels
 * function, keyed by their sign-in), so the queue is the same in every
 * browser. How far down the part-used sheet was cut stays in this browser:
 * that is the sheet on this desk.
 *
 * A queue kept in this browser before (mk-labelq:<organisation>) moves to the
 * cloud once, the first time the queue is read here.
 */

export interface Queued { code: string; title?: string; sub?: string; size: Size; family?: "m5" | "dhc" }
export interface Job {
  id: string; kind: "code" | "design"; copies: number; at: string;
  tenantId?: string; code?: string; title?: string; sub?: string; size?: Size; family?: "m5" | "dhc";
  designId?: string; w?: number; h?: number;
}

const Q = `query Labels($op: String!, $args: AWSJSON) { labels(op: $op, args: $args) }`;
const M = `mutation ChangeLabels($op: String!, $args: AWSJSON) { changeLabels(op: $op, args: $args) }`;
const parse = <T,>(v: unknown): T => (typeof v === "string" ? JSON.parse(v) : v) as T;
export async function readLabels<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await callApi<{ labels: unknown }>(Q, { op, args: JSON.stringify(args) }, { quiet: true });
  return parse<T>(r.labels);
}
export async function changeLabels<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await callApi<{ changeLabels: unknown }>(M, { op, args: JSON.stringify(args) });
  const out = parse<T>(r.changeLabels);
  if (/^(enqueue|dequeue|clearQueue|deleteDesign)$/.test(op) && typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
  return out;
}

const EVENT = "mk-labelq";
const TOP = "mk-labelq-top";
const OLD = /^mk-labelq:(t-[a-z0-9]+)$/;

/** Add code labels of an organisation; the same code in the same size is there once. */
export const enqueue = (tenantId: string, items: Queued[]) =>
  changeLabels("enqueue", { items: items.map((x) => ({ code: x.code, size: x.size, title: x.title, sub: x.sub, family: x.family, tenantId })) });
/** Add designed labels, with how many of each. */
export const enqueueDesigns = (items: Array<{ designId: string; copies?: number }>) => changeLabels("enqueue", { items });
export const dequeue = (id: string) => changeLabels("dequeue", { ids: [id] });
/** Take the printed labels out, in one call: the rest stays for the next print. */
export const dequeueMany = (done: Array<{ id: string; copies?: number }>) => changeLabels("dequeue", { ids: done });
export const clearQueue = () => changeLabels("clearQueue");

function read<X>(key: string, empty: X): X {
  try { const v = window.localStorage.getItem(key); return v ? (JSON.parse(v) as X) : empty; } catch { return empty; }
}
/** mm already cut off the top of the part-used sheet in this printer. */
export const usedTop = () => read<number>(TOP, 0);
export function setUsedTop(mm: number) {
  try { window.localStorage.setItem(TOP, JSON.stringify(Math.max(0, Math.min(280, Math.round(mm))))); } catch { /* forgotten */ }
}

/** The queue kept in this browser before, moved to the cloud once. */
async function moveOld() {
  let keys: string[] = [];
  try { keys = Object.keys(window.localStorage).filter((k) => OLD.test(k)); } catch { return; }
  for (const k of keys) {
    const items = read<Queued[]>(k, []);
    try {
      if (items.length) await enqueue(k.match(OLD)![1], items);
      window.localStorage.removeItem(k);
      window.localStorage.removeItem(`mk-labelq-top:${k.match(OLD)![1]}`);
    } catch { /* tried again next time */ }
  }
}

/** The queue, read again when it changes here; null while it loads. */
export function useQueue(): { jobs: Job[] | null; reload: () => void } {
  const [jobs, setJobs] = React.useState<Job[] | null>(null);
  const load = React.useCallback(() => {
    readLabels<Job[]>("queue").then(setJobs).catch(() => setJobs((j) => j ?? []));
  }, []);
  React.useEffect(() => {
    let live = true;
    moveOld().finally(() => { if (live) load(); });
    window.addEventListener(EVENT, load);
    window.addEventListener("focus", load);
    return () => { live = false; window.removeEventListener(EVENT, load); window.removeEventListener("focus", load); };
  }, [load]);
  return { jobs, reload: load };
}

/** How many labels wait, a design's copies counted. */
export const queueCount = (jobs: Job[] | null) => (jobs ?? []).reduce((n, j) => n + (j.copies || 1), 0);

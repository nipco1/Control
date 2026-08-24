/* ── ابزارهای مشترک: دانلود فایل، CSV، درج/بروزرسانی و شمارش ── */
import type { ID } from "./types";

export function downloadFile(name: string, content: string, mime = "text/csv;charset=utf-8") {
  const bom = mime.includes("csv") ? "\uFEFF" : "";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bom + content], { type: mime }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export const toCSV = (headers: string[], rows: (string | number)[][]): string =>
  [headers.map(csvCell).join(","), ...rows.map(r => r.map(csvCell).join(","))].join("\n");

export function downloadCSV(name: string, headers: string[], rows: (string | number)[][]) {
  downloadFile(name, toCSV(headers, rows));
}

/** درج یا بروزرسانی رکورد بر پایه شناسه — ترتیب آرایه حفظ می‌شود */
export function upsertById<T extends { id: ID }>(list: T[], item: T, place: "push" | "unshift" = "push") {
  const i = list.findIndex(x => x.id === item.id);
  if (i >= 0) list[i] = item;
  else if (place === "unshift") list.unshift(item);
  else list.push(item);
}

export function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  items.forEach(it => { const k = key(it); m.set(k, (m.get(k) || 0) + 1); });
  return m;
}

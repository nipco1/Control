/* ── تولید CSV ایمن ─────────────────────────────────────────────────
   جلوگیری از CSV/Formula Injection: سلولی که با = + - @ یا کاراکتر کنترلی
   شروع شود در Excel به‌عنوان فرمول اجرا می‌شود، پس با ' بی‌اثر می‌گردد. */
const RISKY_PREFIX = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = RISKY_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const csvRow = (cells: unknown[]): string => cells.map(csvCell).join(",");

export const csvFile = (headers: unknown[], rows: unknown[][]): string =>
  [csvRow(headers), ...rows.map(csvRow)].join("\n");

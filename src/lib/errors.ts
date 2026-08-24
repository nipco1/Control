/* ── ابزار مشترک خطاها ── */

/** پیام قابل نمایش برای هر مقدار پرتاب‌شده (Error، رشته یا هر چیز دیگر). */
export function errorMessage(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "string" && e.trim()) return e;
  return "خطای نامشخص در سامانه";
}

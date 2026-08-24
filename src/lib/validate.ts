/* ── اعتبارسنجی داده‌های غیرقابل‌اعتماد (فایل پشتیبان، ورودی کاربر) ──
   هر داده‌ای که از بیرون برنامه می‌آید پیش از نشستن در state باید از این لایه بگذرد. */
import type { Branding, DB, RoleId, User } from "./types";
import { ROLE_NAMES } from "./types";
import { seedDB } from "./seed";

const ROLES = Object.keys(ROLE_NAMES) as RoleId[];
const THEME_IDS = ["industrial", "light", "contrast"];
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, max = 500): string => (typeof v === "string" ? v.slice(0, max) : "");
const bool = (v: unknown): boolean => v === true;

/** فقط کلیدهای بی‌خطر — جلوگیری از prototype pollution */
function safeRecord<T>(v: unknown, mapValue: (val: unknown, key: string) => T | null): Record<string, T> {
  const out: Record<string, T> = Object.create(null) as Record<string, T>;
  if (!isPlainObject(v)) return { ...out };
  for (const [k, val] of Object.entries(v)) {
    if (UNSAFE_KEYS.has(k)) continue;
    const mapped = mapValue(val, k);
    if (mapped !== null) out[k] = mapped;
  }
  return { ...out };
}

const objArray = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter(isPlainObject) : [];

export const sanitizeColor = (v: unknown, fallback: string): string =>
  typeof v === "string" && HEX_COLOR.test(v.trim()) ? v.trim() : fallback;

export function sanitizeBranding(v: unknown, fallback: Branding): Branding {
  if (!isPlainObject(v)) return fallback;
  const radius = Number(v.radius);
  return {
    logoText: str(v.logoText, 40) || fallback.logoText,
    title: str(v.title, 160) || fallback.title,
    subtitle: str(v.subtitle, 160) || fallback.subtitle,
    welcome: str(v.welcome, 600) || fallback.welcome,
    footer: str(v.footer, 300) || fallback.footer,
    version: str(v.version, 20) || fallback.version,
    primary: sanitizeColor(v.primary, fallback.primary),
    radius: Number.isFinite(radius) ? Math.min(Math.max(radius, 0), 32) : fallback.radius,
  };
}

function sanitizeUsers(v: unknown): User[] | null {
  const rows = objArray(v);
  const users: User[] = [];
  for (const r of rows) {
    const id = str(r.id, 64), username = str(r.username, 64), name = str(r.name, 120);
    const role = ROLES.includes(r.role as RoleId) ? (r.role as RoleId) : null;
    const passHash = str(r.passHash, 256), salt = str(r.salt, 128);
    if (!id || !username || !name || !role || !passHash || !salt) continue;
    const groupIds = r.groupIds === "all"
      ? "all" as const
      : (Array.isArray(r.groupIds) ? r.groupIds.filter((g): g is string => typeof g === "string") : []);
    users.push({ id, username, name, role, passHash, salt, groupIds, active: bool(r.active) });
  }
  /** پشتیبانی که هیچ کاربر معتبری ندارد یا حساب مدیر ندارد پذیرفته نمی‌شود */
  if (!users.some(u => u.role === "admin" && u.active)) return null;
  return users;
}

/**
 * فایل پشتیبان را اعتبارسنجی و پاک‌سازی می‌کند: کلیدهای ناشناخته حذف،
 * انواع اجباری بررسی و مقادیر خطرناک (کلیدهای prototype، رنگ/CSS آزاد) دور ریخته می‌شوند.
 * در صورت نامعتبر بودن ساختار، null برمی‌گرداند تا داده جاری دست‌نخورده بماند.
 */
export function validateDB(input: unknown): DB | null {
  if (!isPlainObject(input)) return null;
  const base = seedDB();

  const REQUIRED_ARRAYS: (keyof DB)[] = [
    "groups", "equipments", "checklists", "sections", "items", "controls",
    "drafts", "opHours", "failLocs", "shifts", "logs", "sync", "savedFilters",
  ];
  for (const k of [...REQUIRED_ARRAYS, "users"] as string[]) {
    if (!Array.isArray(input[k])) return null;
  }

  const users = sanitizeUsers(input.users);
  if (!users) return null;

  const out = { ...base, users } as DB;
  for (const k of REQUIRED_ARRAYS) {
    (out as unknown as Record<string, unknown>)[k] = objArray(input[k as string]);
  }

  out.branding = sanitizeBranding(input.branding, base.branding);
  out.theme = THEME_IDS.includes(str(input.theme, 20)) ? str(input.theme, 20) : base.theme;
  out.archivedYears = Array.isArray(input.archivedYears)
    ? input.archivedYears.filter((y): y is string => typeof y === "string" && /^\d{4}$/.test(y))
    : [];
  out.yearAccess = safeRecord(input.yearAccess, val =>
    val === "full" || val === "readonly" || val === "none" ? val : null);
  out.layouts = safeRecord(input.layouts, val =>
    Array.isArray(val)
      ? val.filter(isPlainObject).map(w => ({ key: str(w.key, 40), span: Number(w.span) || 6 })).filter(w => w.key)
      : null);
  out.plc = safeRecord(input.plc, (val, key) => (isPlainObject(val) && str(val.equipmentId, 64) === key ? (val as unknown as DB["plc"][string]) : null));

  /* ماتریس دسترسی: فقط نقش‌های شناخته‌شده و مقادیر boolean */
  const perms = {} as DB["perms"];
  for (const role of ROLES) {
    const src = isPlainObject(input.perms) ? input.perms[role] : undefined;
    perms[role] = isPlainObject(src)
      ? safeRecord(src, val => (typeof val === "boolean" ? val : false))
      : base.perms[role];
  }
  out.perms = perms;

  return out;
}

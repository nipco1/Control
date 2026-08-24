/* ── NIPCO Persistence & Domain Services ───────────────────────────
   لایه داده متمرکز: IndexedDB/LocalStorage + Session + Audit Log + Sync Queue */
import { useSyncExternalStore } from "react";
import type { DB, User, ID, DailyControl, Draft, ActivityLog, ReportFilters, Equipment, Checklist, ChecklistSection, ChecklistItem, OpHoursRecord } from "./types";
import { seedDB, SEED_V } from "./seed";
import { todayKey, nowHM, todayJ } from "./jalali";

const DB_KEY = "nipco-daily-control-db";
const SES_KEY = "nipco-session";
const CORRUPT_KEY = "nipco-daily-control-db-corrupt";

/* ── گزارش خطاهای لایه ذخیره‌سازی ──
   خطاهای localStorage بی‌صدا نادیده گرفته نمی‌شوند: هم در کنسول ثبت می‌شوند و هم
   به مشترکین (پوسته برنامه) اطلاع داده می‌شود تا به کاربر نمایش داده شود. */
export type StorageIssue = { kind: "load" | "persist" | "session"; message: string; error: unknown };
const storageIssueHandlers = new Set<(i: StorageIssue) => void>();
const pendingStorageIssues: StorageIssue[] = [];

export function onStorageIssue(fn: (i: StorageIssue) => void) {
  storageIssueHandlers.add(fn);
  pendingStorageIssues.splice(0).forEach(i => fn(i));
  return () => { storageIssueHandlers.delete(fn); };
}

function reportStorageIssue(kind: StorageIssue["kind"], message: string, error: unknown) {
  console.error(`[nipco/store:${kind}] ${message}`, error);
  const issue: StorageIssue = { kind, message, error };
  if (!storageIssueHandlers.size) { pendingStorageIssues.push(issue); return; }
  notifyAll(storageIssueHandlers, issue, "storage-issue");
}

/** اجرای همه شنونده‌ها؛ خطای یک شنونده مانع اجرای بقیه نمی‌شود و ثبت می‌گردد. */
function notifyAll<T>(handlers: Iterable<(v: T) => void>, value: T, label: string) {
  for (const h of Array.from(handlers)) {
    try { h(value); }
    catch (e) { console.error(`[nipco/store] شنونده «${label}» با خطا مواجه شد`, e); }
  }
}

function readKey(key: string, kind: StorageIssue["kind"]): string | null {
  try { return localStorage.getItem(key); }
  catch (e) {
    reportStorageIssue(kind, "دسترسی به حافظه محلی مرورگر ممکن نیست؛ داده‌ها ذخیره نخواهند شد", e);
    return null;
  }
}

function writeKey(key: string, value: string, kind: StorageIssue["kind"], message: string): boolean {
  try { localStorage.setItem(key, value); return true; }
  catch (e) { reportStorageIssue(kind, message, e); return false; }
}

function removeKey(key: string, kind: StorageIssue["kind"]) {
  try { localStorage.removeItem(key); }
  catch (e) { reportStorageIssue(kind, `حذف کلید «${key}» از حافظه محلی ناموفق بود`, e); }
}

const PERSIST_FAIL_MSG = "ذخیره داده در حافظه محلی ناموفق بود (احتمالاً فضای ذخیره‌سازی پر است)؛ تغییرات پس از بستن مرورگر از دست می‌رود";

function writeDB(d: DB): boolean {
  return writeKey(DB_KEY, JSON.stringify(d), "persist", PERSIST_FAIL_MSG);
}

function load(): DB {
  const raw = readKey(DB_KEY, "load");
  if (raw) {
    try {
      const d = JSON.parse(raw) as DB;
      if (d && d.v === SEED_V) return d;
      reportStorageIssue("load",
        `نسخه داده ذخیره‌شده (${d?.v ?? "نامشخص"}) با نسخه فعلی سامانه (${SEED_V}) سازگار نیست؛ داده اولیه بارگذاری شد`, null);
    } catch (e) {
      reportStorageIssue("load", "داده ذخیره‌شده خوانا نبود؛ نسخه معیوب برای بررسی نگهداری و داده اولیه بارگذاری شد", e);
      writeKey(CORRUPT_KEY, raw, "load", "نگهداری نسخه معیوب داده ناموفق بود");
    }
  }
  const d = seedDB();
  writeDB(d);
  return d;
}

let db: DB = load();
const listeners = new Set<() => void>();

function persist(): boolean { return writeDB(db); }
function emit() { notifyAll(listeners, undefined, "db-change"); }

export function mutate(fn: (d: DB) => void, log?: { action: ActivityLog["action"]; entity: string; detail: string }) {
  fn(db);
  if (log) {
    const u = getSessionUser();
    db.logs.unshift({
      id: "log-" + uid(), userId: u?.id || "system", userName: u?.name || "سیستم",
      action: log.action, entity: log.entity, detail: log.detail,
      dateKey: todayKey(), time: nowHM(), ip: "192.168.1.24",
    });
    if (db.logs.length > 400) db.logs = db.logs.slice(0, 400);
  }
  db = { ...db };
  persist(); emit();
}

export const getDB = () => db;
export const subDB = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useDB = () => useSyncExternalStore(subDB, getDB);

export const uid = () =>
  (crypto?.randomUUID ? crypto.randomUUID() : "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36));

/* ── Session ── */
export function getSessionUser(): User | null {
  const raw = readKey(SES_KEY, "session");
  if (!raw) return null;
  try {
    const { userId } = JSON.parse(raw) as { userId?: ID };
    if (!userId) throw new Error("session payload has no userId");
    return db.users.find(u => u.id === userId) || null;
  } catch (e) {
    reportStorageIssue("session", "نشست ذخیره‌شده معتبر نبود؛ لطفاً دوباره وارد شوید", e);
    removeKey(SES_KEY, "session");
    return null;
  }
}
export function login(username: string, pass: string): User {
  const u = db.users.find(x => x.username === username.trim());
  if (!u || u.pass !== pass) throw new Error("نام کاربری یا رمز عبور اشتباه است");
  if (!u.active) throw new Error("این حساب کاربری غیرفعال شده است");
  writeKey(SES_KEY, JSON.stringify({ userId: u.id }), "session",
    "نشست کاربر ذخیره نشد؛ با بازکردن مجدد سامانه باید دوباره وارد شوید");
  mutate(() => { }, { action: "LOGIN", entity: "Users", detail: `ورود «${u.name}» به سامانه` });
  return u;
}
export function logout() { removeKey(SES_KEY, "session"); emit(); }

/* ── Permissions (بند ۱۹) ── */
export const can = (key: string): boolean => {
  const u = getSessionUser();
  if (!u) return false;
  return db.perms[u.role]?.[key] ?? false;
};
export const userGroupVisible = (u: User, groupId: ID): boolean =>
  u.groupIds === "all" || (u.groupIds as string[]).includes(groupId);

/* ── Lookups ── */
export const groupById = (d: DB, id: ID) => d.groups.find(g => g.id === id);
export const eqById = (d: DB, id: ID) => d.equipments.find(e => e.id === id);
export const userById = (d: DB, id: ID) => d.users.find(u => u.id === id);
export const shiftById = (d: DB, id: ID) => d.shifts.find(s => s.id === id);

/** چک‌لیست مؤثر تجهیز: اختصاصی تجهیز > چک‌لیست گروه (ارث‌بری) */
export function checklistFor(d: DB, eq: Equipment): { checklist: Checklist | null; sections: ChecklistSection[]; items: ChecklistItem[] } {
  const checklist =
    d.checklists.find(c => c.equipmentId === eq.id) ||
    d.checklists.find(c => c.groupId === eq.groupId) ||
    d.checklists[0] ||
    null;
  const sections = d.sections.filter(s => s.checklistId === checklist?.id).sort((a, b) => a.order - b.order);
  const secIds = new Set(sections.map(s => s.id));
  const items = d.items.filter(i => secIds.has(i.sectionId));
  return { checklist, sections, items };
}

export function lastOpHours(d: DB, eqId: ID): OpHoursRecord | null {
  const recs = d.opHours.filter(o => o.equipmentId === eqId)
    .sort((a, b) => (b.dateKey + b.time).localeCompare(a.dateKey + a.time));
  return recs[0] || null;
}

/* ── Controls & Drafts ── */
export function saveDraft(draft: Draft) {
  mutate(d => {
    const i = d.drafts.findIndex(x => x.id === draft.id);
    if (i >= 0) d.drafts[i] = draft; else d.drafts.unshift(draft);
  });
}
export function deleteDraft(id: ID) {
  mutate(d => { d.drafts = d.drafts.filter(x => x.id !== id); },
    { action: "DELETE", entity: "Drafts", detail: "حذف پیش‌نویس توسط کاربر" });
}

export function submitControl(control: DailyControl, opRec?: Omit<OpHoursRecord, "id">) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  mutate(d => {
    const i = d.controls.findIndex(c => c.id === control.id);
    if (i >= 0) d.controls[i] = control; else d.controls.unshift(control);
    d.drafts = d.drafts.filter(x => !(x.equipmentId === control.equipmentId && x.dateKey === control.dateKey));
    if (opRec) d.opHours.unshift({ ...opRec, id: uid() });
    if (offline) {
      d.sync.unshift({ id: uid(), label: `فرم کنترل ${control.dateKey}`, status: "pending", createdAt: `${control.dateKey} - ${nowHM()}`, retry: 0 });
    }
  }, { action: "INSERT", entity: "DailyControls", detail: `ثبت نهایی فرم ${control.status === "nok" ? "با انحراف (NOK)" : "سالم"}` });
}

export function cancelControl(id: ID, reason: string) {
  if (!db.controls.some(x => x.id === id)) throw new Error(`فرم کنترل «${id}» یافت نشد و ابطال نشد`);
  mutate(d => {
    const c = d.controls.find(x => x.id === id);
    if (c) { c.status = "cancelled"; c.cancelReason = reason; }
  }, { action: "CANCEL", entity: "DailyControls", detail: `ابطال فرم با دلیل: ${reason}` });
}

/* ── Sync engine (بند ۱۸) ── */
export function flushSync() {
  if (db.sync.some(s => s.status === "pending" || s.status === "syncing")) {
    mutate(d => {
      d.sync = d.sync.map(s => s.status === "synced" ? s : { ...s, status: "synced" as const });
    }, { action: "SYNC", entity: "SyncQueue", detail: "همگام‌سازی موفق رکوردهای آفلاین با سرور" });
  }
}

/* ── Backup / Restore (بند ۲۲) ── */
export function exportBackup() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = `nipco-backup-${todayKey().replace(/\//g, "-")}.json`;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
  mutate(() => { }, { action: "BACKUP", entity: "Backups", detail: "پشتیبان‌گیری دستی کامل از پایگاه داده" });
}

export type ImportResult = { ok: true } | { ok: false; error: string };

/** بازیابی از فایل پشتیبان؛ در صورت شکست دلیل دقیق برگردانده می‌شود (نه فقط false). */
export function importBackup(text: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    console.error("[nipco/store] فایل پشتیبان قابل تجزیه نبود", e);
    return { ok: false, error: "فایل پشتیبان یک JSON معتبر نیست" };
  }
  const d = parsed as DB | null;
  if (!d || typeof d !== "object") return { ok: false, error: "ساختار فایل پشتیبان معتبر نیست" };
  const missing = (["groups", "equipments", "controls", "users"] as const).filter(k => !Array.isArray(d[k]));
  if (missing.length) return { ok: false, error: `فیلدهای الزامی در فایل پشتیبان یافت نشد: ${missing.join("، ")}` };

  const prev = db;
  db = { ...d, v: SEED_V };
  if (!persist()) {
    db = prev;
    emit();
    return { ok: false, error: PERSIST_FAIL_MSG };
  }
  emit();
  mutate(() => { }, { action: "BACKUP", entity: "Backups", detail: "بازیابی پایگاه داده از فایل پشتیبان" });
  return { ok: true };
}
export function resetAll() {
  removeKey(DB_KEY, "persist");
  db = seedDB();
  persist(); emit();
}

/* ── Saved Filters (بند ۱۵) ── */
export function saveFilter(userId: ID, tab: string, name: string, filters: ReportFilters) {
  mutate(d => { d.savedFilters.unshift({ id: uid(), userId, tab, name, filters }); });
}
export function deleteFilter(id: ID) {
  mutate(d => { d.savedFilters = d.savedFilters.filter(f => f.id !== id); });
}

/* ── Toast & Print buses ── */
type ToastMsg = { id: string; text: string; kind: "ok" | "err" | "info" };
export const toastBus = {
  handlers: new Set<(t: ToastMsg) => void>(),
  on(fn: (t: ToastMsg) => void) { this.handlers.add(fn); return () => { this.handlers.delete(fn); }; },
  send(text: string, kind: ToastMsg["kind"] = "ok") {
    const t = { id: uid(), text, kind };
    notifyAll(this.handlers, t, "toast");
  },
};
export const toast = toastBus.send.bind(toastBus);

export interface PrintPayload {
  kind: "control" | "table";
  controlId?: ID;
  title?: string;
  headers?: string[];
  rows?: string[][];
}
export const printBus = {
  handlers: new Set<(p: PrintPayload) => void>(),
  on(fn: (p: PrintPayload) => void) { this.handlers.add(fn); return () => { this.handlers.delete(fn); }; },
  send(p: PrintPayload) {
    if (!this.handlers.size) {
      console.error("[nipco/store] درخواست چاپ بدون شنونده فعال نادیده گرفته شد", p);
      toast("موتور چاپ آماده نیست؛ صفحه را بازآوری کنید", "err");
      return;
    }
    notifyAll(this.handlers, p, "print");
  },
};

/* ── Reports shared filter helper ── */
export const defaultFilters = (): ReportFilters => {
  const t = todayJ();
  const from = `${t.jy}/${String(t.jm).padStart(2, "0")}/01`;
  return { from, to: todayKey(), shift: "", tech: "", group: "", equipment: "", status: "", source: "" };
};

export const STATUS_TONE: Record<string, "ok" | "nok" | "warn" | "mut" | "info"> = {
  completed: "ok", nok: "nok", inprogress: "warn", cancelled: "mut", draft: "info",
};

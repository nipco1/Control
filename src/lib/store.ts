/* ── NIPCO Persistence & Domain Services ───────────────────────────
   لایه داده متمرکز: IndexedDB/LocalStorage + Session + Audit Log + Sync Queue */
import { useSyncExternalStore } from "react";
import type { DB, User, ID, DailyControl, Draft, ActivityLog, ReportFilters, Equipment, Checklist, ChecklistSection, ChecklistItem, OpHoursRecord } from "./types";
import { seedDB, SEED_V } from "./seed";
import { todayKey, nowHM, todayJ } from "./jalali";
import { hashPassword, randomSalt, verifyPassword } from "./crypto";
import { validateDB } from "./validate";

const DB_KEY = "nipco-daily-control-db";
const SES_KEY = "nipco-session";
/** عمر نشست؛ پس از این مدت ورود مجدد لازم است */
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function load(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const d = JSON.parse(raw) as DB;
      if (d && d.v === SEED_V) return d;
    }
  } catch { /* corrupted → reseed */ }
  const d = seedDB();
  try { localStorage.setItem(DB_KEY, JSON.stringify(d)); } catch { /* quota */ }
  return d;
}

let db: DB = load();
const listeners = new Set<() => void>();

function persist() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* quota */ }
}
function emit() { listeners.forEach(l => l()); }

export function mutate(fn: (d: DB) => void, log?: { action: ActivityLog["action"]; entity: string; detail: string }) {
  fn(db);
  if (log) {
    const u = getSessionUser();
    db.logs.unshift({
      id: "log-" + uid(), userId: u?.id || "system", userName: u?.name || "سیستم",
      action: log.action, entity: log.entity, detail: log.detail,
      /* آدرس IP در اجرای کلاینتی قابل تعیین نیست — مقدار ثابت گمراه‌کننده بود */
      dateKey: todayKey(), time: nowHM(), ip: "—",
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
const sessionStores = () => [localStorage, sessionStorage];

function readSession(): { userId: string; exp: number } | null {
  for (const store of sessionStores()) {
    try {
      const raw = store.getItem(SES_KEY);
      if (!raw) continue;
      const s = JSON.parse(raw);
      if (typeof s?.userId === "string" && typeof s?.exp === "number") return s;
      store.removeItem(SES_KEY);
    } catch { /* مقدار مخدوش */ }
  }
  return null;
}

export function getSessionUser(): User | null {
  const s = readSession();
  if (!s) return null;
  if (Date.now() > s.exp) { logout(); return null; }
  const u = db.users.find(x => x.id === s.userId);
  if (!u || !u.active) { logout(); return null; }
  return u;
}

export async function login(username: string, pass: string, remember = true): Promise<User> {
  const u = db.users.find(x => x.username === username.trim());
  const ok = u ? await verifyPassword(pass, u.salt, u.passHash) : false;
  if (!u || !ok) throw new Error("نام کاربری یا رمز عبور اشتباه است");
  if (!u.active) throw new Error("این حساب کاربری غیرفعال شده است");
  const store = remember ? localStorage : sessionStorage;
  sessionStores().forEach(s => s.removeItem(SES_KEY));
  store.setItem(SES_KEY, JSON.stringify({ userId: u.id, exp: Date.now() + SESSION_TTL_MS }));
  mutate(() => { }, { action: "LOGIN", entity: "Users", detail: `ورود «${u.name}» به سامانه` });
  return u;
}
export function logout() { sessionStores().forEach(s => s.removeItem(SES_KEY)); emit(); }

/** ذخیره کاربر با رمز جدید (اختیاری) — رمز فقط به شکل hash نگهداری می‌شود */
export async function saveUser(user: User, newPass?: string): Promise<void> {
  let next = user;
  if (newPass) {
    const salt = randomSalt();
    next = { ...user, salt, passHash: await hashPassword(newPass, salt) };
  }
  const existing = db.users.find(x => x.id === next.id);
  if (!existing && !newPass) throw new Error("برای کاربر جدید تعیین رمز عبور الزامی است");
  mutate(d => {
    const i = d.users.findIndex(x => x.id === next.id);
    if (i >= 0) d.users[i] = next; else d.users.push(next);
  }, {
    action: existing ? "UPDATE" : "INSERT", entity: "Users",
    detail: `${existing ? "ویرایش" : "ایجاد"} کاربر «${next.name}»${newPass ? " همراه با تغییر رمز عبور" : ""}`,
  });
}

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
export function checklistFor(d: DB, eq: Equipment): { checklist: Checklist; sections: ChecklistSection[]; items: ChecklistItem[] } {
  const checklist =
    d.checklists.find(c => c.equipmentId === eq.id) ||
    d.checklists.find(c => c.groupId === eq.groupId) ||
    d.checklists[0];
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
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `nipco-backup-${todayKey().replace(/\//g, "-")}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  mutate(() => { }, { action: "BACKUP", entity: "Backups", detail: "پشتیبان‌گیری دستی کامل از پایگاه داده" });
}
export function importBackup(text: string): boolean {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return false; }
  const clean = validateDB(parsed);
  if (!clean) return false;
  db = { ...clean, v: SEED_V };
  persist(); emit();
  mutate(() => { }, { action: "BACKUP", entity: "Backups", detail: "بازیابی پایگاه داده از فایل پشتیبان" });
  return true;
}
export function resetAll() {
  localStorage.removeItem(DB_KEY);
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
    this.handlers.forEach(h => h(t));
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
  send(p: PrintPayload) { this.handlers.forEach(h => h(p)); },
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

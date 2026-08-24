import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STATUS_TONE,
  can,
  cancelControl,
  checklistFor,
  defaultFilters,
  deleteDraft,
  deleteFilter,
  eqById,
  exportBackup,
  flushSync,
  getDB,
  getSessionUser,
  groupById,
  importBackup,
  lastOpHours,
  login,
  logout,
  mutate,
  printBus,
  resetAll,
  saveDraft,
  saveFilter,
  shiftById,
  subDB,
  submitControl,
  toast,
  toastBus,
  uid,
  userById,
  userGroupVisible,
} from "./store";
import { todayKey } from "./jalali";
import { SEED_V } from "./seed";
import type { DailyControl, Draft, OpHoursRecord, User } from "./types";

const DB_KEY = "nipco-daily-control-db";
const SES_KEY = "nipco-session";

const draft = (over: Partial<Draft> = {}): Draft => ({
  id: "draft-test", equipmentId: "eq-p1000", dateKey: todayKey(), shiftId: "s1", techId: "u-t1",
  items: {}, startedAt: `${todayKey()} - 07:00`, updatedAt: `${todayKey()} - 07:05`, ...over,
});

const control = (over: Partial<DailyControl> = {}): DailyControl => ({
  id: "dc-test", equipmentId: "eq-p1000", dateKey: todayKey(), shiftId: "s1", techId: "u-t1",
  status: "completed", items: {}, createdAt: `${todayKey()} - 07:00`, startedAt: `${todayKey()} - 07:00`, ...over,
});

beforeEach(() => {
  localStorage.removeItem(SES_KEY);
  resetAll();
});

afterEach(() => { vi.restoreAllMocks(); });

describe("uid", () => {
  it("returns unique ids", () => {
    const ids = new Set(Array.from({ length: 200 }, uid));
    expect(ids.size).toBe(200);
  });

  it("falls back to a random id when randomUUID is unavailable", () => {
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      expect(uid()).toMatch(/^id-.+/);
    } finally {
      delete (crypto as unknown as Record<string, unknown>).randomUUID;
    }
  });
});

describe("initial load", () => {
  const freshStore = async () => {
    vi.resetModules();
    return import("./store");
  };

  it("reuses a stored database with a matching version", async () => {
    const stored = { ...getDB(), theme: "stored" };
    localStorage.setItem(DB_KEY, JSON.stringify(stored));
    expect((await freshStore()).getDB().theme).toBe("stored");
  });

  it("reseeds when the stored database has an older version", async () => {
    localStorage.setItem(DB_KEY, JSON.stringify({ ...getDB(), v: SEED_V - 1, theme: "stale" }));
    const store = await freshStore();
    expect(store.getDB().theme).toBe("industrial");
    expect(store.getDB().v).toBe(SEED_V);
  });

  it("reseeds when the stored database is corrupted", async () => {
    localStorage.setItem(DB_KEY, "{not json");
    const store = await freshStore();
    expect(store.getDB().groups.length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem(DB_KEY)!).v).toBe(SEED_V);
  });
});

describe("persistence", () => {
  it("seeds and persists the database on first load", () => {
    const raw = localStorage.getItem(DB_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).groups.length).toBe(getDB().groups.length);
  });

  it("writes mutations through to localStorage", () => {
    mutate(d => { d.branding.version = "9.9.9"; });
    expect(JSON.parse(localStorage.getItem(DB_KEY)!).branding.version).toBe("9.9.9");
  });

  it("replaces the db object identity so React can detect the change", () => {
    const before = getDB();
    mutate(d => { d.theme = "dark"; });
    expect(getDB()).not.toBe(before);
    expect(getDB().theme).toBe("dark");
  });

  it("notifies subscribers until they unsubscribe", () => {
    const fn = vi.fn();
    const off = subDB(fn);
    mutate(d => { d.theme = "a"; });
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    mutate(d => { d.theme = "b"; });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("mutate logging", () => {
  it("prepends an activity log attributed to the session user", () => {
    login("tech1", "1234");
    mutate(() => { }, { action: "UPDATE", entity: "Equipments", detail: "تست" });
    const log = getDB().logs[0];
    expect(log).toMatchObject({ action: "UPDATE", entity: "Equipments", detail: "تست", userId: "u-t1", userName: "رضا محمدی" });
    expect(log.dateKey).toBe(todayKey());
  });

  it("attributes the log to the system when nobody is signed in", () => {
    mutate(() => { }, { action: "SYNC", entity: "SyncQueue", detail: "تست" });
    expect(getDB().logs[0]).toMatchObject({ userId: "system", userName: "سیستم" });
  });

  it("keeps at most 400 logs", () => {
    for (let i = 0; i < 420; i += 1) {
      mutate(() => { }, { action: "UPDATE", entity: "E", detail: String(i) });
    }
    expect(getDB().logs.length).toBe(400);
    expect(getDB().logs[0].detail).toBe("419");
  });

  it("does not log when no log entry is supplied", () => {
    const before = getDB().logs.length;
    mutate(d => { d.theme = "x"; });
    expect(getDB().logs.length).toBe(before);
  });
});

describe("login / logout / getSessionUser", () => {
  it("signs a valid user in and stores the session", () => {
    const u = login("admin", "admin123");
    expect(u.id).toBe("u-admin");
    expect(JSON.parse(localStorage.getItem(SES_KEY)!)).toEqual({ userId: "u-admin" });
    expect(getSessionUser()?.id).toBe("u-admin");
  });

  it("trims the username and logs the login", () => {
    login("  admin  ", "admin123");
    expect(getDB().logs[0]).toMatchObject({ action: "LOGIN", entity: "Users" });
  });

  it("rejects an unknown username or a wrong password", () => {
    expect(() => login("nobody", "admin123")).toThrow("نام کاربری یا رمز عبور اشتباه است");
    expect(() => login("admin", "wrong")).toThrow("نام کاربری یا رمز عبور اشتباه است");
    expect(getSessionUser()).toBeNull();
  });

  it("rejects a deactivated account", () => {
    mutate(d => { d.users.find(u => u.username === "tech1")!.active = false; });
    expect(() => login("tech1", "1234")).toThrow("این حساب کاربری غیرفعال شده است");
  });

  it("clears the session on logout", () => {
    login("admin", "admin123");
    logout();
    expect(localStorage.getItem(SES_KEY)).toBeNull();
    expect(getSessionUser()).toBeNull();
  });

  it("returns null for a corrupted session payload", () => {
    localStorage.setItem(SES_KEY, "{not json");
    expect(getSessionUser()).toBeNull();
  });

  it("returns null when the session points at a removed user", () => {
    localStorage.setItem(SES_KEY, JSON.stringify({ userId: "u-ghost" }));
    expect(getSessionUser()).toBeNull();
  });
});

describe("can", () => {
  it("denies everything to anonymous visitors", () => {
    expect(can("dashboard:view")).toBe(false);
  });

  it("grants every permission to an admin", () => {
    login("admin", "admin123");
    expect(can("settings:delete")).toBe(true);
  });

  it("applies the role permission matrix", () => {
    login("auditor", "1234");
    expect(can("reports:view")).toBe(true);
    expect(can("control:create")).toBe(false);
  });

  it("denies unknown permission keys", () => {
    login("admin", "admin123");
    expect(can("nope:nope")).toBe(false);
  });
});

describe("userGroupVisible", () => {
  const withGroups = (groupIds: User["groupIds"]): User =>
    ({ id: "u", username: "u", pass: "p", name: "n", role: "technician", groupIds, active: true });

  it("shows every group to a user scoped to all", () => {
    expect(userGroupVisible(withGroups("all"), "g-press")).toBe(true);
  });

  it("shows only assigned groups otherwise", () => {
    const u = withGroups(["g-press"]);
    expect(userGroupVisible(u, "g-press")).toBe(true);
    expect(userGroupVisible(u, "g-fork")).toBe(false);
  });
});

describe("lookups", () => {
  it("finds entities by id", () => {
    const d = getDB();
    expect(groupById(d, "g-press")?.code).toBe("HYD-PRESS");
    expect(eqById(d, "eq-p1000")?.code).toBe("PRS-1000");
    expect(userById(d, "u-admin")?.username).toBe("admin");
    expect(shiftById(d, "s2")?.from).toBe("14:00");
  });

  it("returns undefined for unknown ids", () => {
    const d = getDB();
    expect(groupById(d, "nope")).toBeUndefined();
    expect(eqById(d, "nope")).toBeUndefined();
    expect(userById(d, "nope")).toBeUndefined();
    expect(shiftById(d, "nope")).toBeUndefined();
  });
});

describe("checklistFor", () => {
  it("inherits the group checklist and returns its ordered sections and items", () => {
    const d = getDB();
    const eq = eqById(d, "eq-p1000")!;
    const { checklist, sections, items } = checklistFor(d, eq);
    expect(checklist.groupId).toBe(eq.groupId);
    expect(sections.length).toBeGreaterThan(0);
    expect(sections.map(s => s.order)).toEqual([...sections.map(s => s.order)].sort((a, b) => a - b));
    expect(items.length).toBeGreaterThan(0);
    expect(items.every(i => sections.some(s => s.id === i.sectionId))).toBe(true);
  });

  it("prefers an equipment-specific checklist over the group one", () => {
    mutate(d => {
      d.checklists.unshift({ id: "cl-custom", name: "اختصاصی", equipmentId: "eq-p1000" });
      d.sections.push({ id: "sec-custom", checklistId: "cl-custom", title: "بخش اختصاصی", order: 1 });
      d.items.push({ id: "it-custom", sectionId: "sec-custom", title: "آیتم اختصاصی", type: "oknok" });
    });
    const d = getDB();
    const res = checklistFor(d, eqById(d, "eq-p1000")!);
    expect(res.checklist.id).toBe("cl-custom");
    expect(res.items.map(i => i.id)).toEqual(["it-custom"]);
  });

  it("falls back to the first checklist for an unmatched group", () => {
    const d = getDB();
    const eq = { ...eqById(d, "eq-p1000")!, id: "eq-x", groupId: "g-unknown" };
    expect(checklistFor(d, eq).checklist.id).toBe(d.checklists[0].id);
  });
});

describe("lastOpHours", () => {
  it("returns the newest record by date and time", () => {
    const rec = (over: Partial<OpHoursRecord>): OpHoursRecord => ({
      id: uid(), equipmentId: "eq-c01", hours: 1, diff: null, source: "MANUAL",
      techId: "u-t2", dateKey: "1403/01/01", time: "08:00", ...over,
    });
    mutate(d => {
      d.opHours = [
        rec({ hours: 10, dateKey: "1403/01/02", time: "08:00" }),
        rec({ hours: 30, dateKey: "1403/01/03", time: "07:00" }),
        rec({ hours: 20, dateKey: "1403/01/02", time: "20:00" }),
        rec({ hours: 99, equipmentId: "eq-c02", dateKey: "1404/01/01" }),
      ];
    });
    expect(lastOpHours(getDB(), "eq-c01")?.hours).toBe(30);
  });

  it("returns null when the equipment has no records", () => {
    expect(lastOpHours(getDB(), "eq-nope")).toBeNull();
  });
});

describe("drafts", () => {
  it("inserts a new draft at the front", () => {
    saveDraft(draft());
    expect(getDB().drafts[0].id).toBe("draft-test");
  });

  it("updates an existing draft in place", () => {
    saveDraft(draft());
    const at = getDB().drafts.findIndex(x => x.id === "draft-test");
    saveDraft(draft({ opHours: 42 }));
    expect(getDB().drafts.filter(x => x.id === "draft-test").length).toBe(1);
    expect(getDB().drafts[at].opHours).toBe(42);
  });

  it("deletes a draft and logs it", () => {
    saveDraft(draft());
    deleteDraft("draft-test");
    expect(getDB().drafts.some(x => x.id === "draft-test")).toBe(false);
    expect(getDB().logs[0]).toMatchObject({ action: "DELETE", entity: "Drafts" });
  });
});

describe("submitControl", () => {
  it("inserts the control, logs it and drops the matching draft", () => {
    saveDraft(draft());
    submitControl(control());
    const d = getDB();
    expect(d.controls[0].id).toBe("dc-test");
    expect(d.drafts.some(x => x.equipmentId === "eq-p1000" && x.dateKey === todayKey())).toBe(false);
    expect(d.logs[0]).toMatchObject({ action: "INSERT", entity: "DailyControls", detail: "ثبت نهایی فرم سالم" });
  });

  it("updates an existing control instead of duplicating it", () => {
    submitControl(control());
    submitControl(control({ status: "nok" }));
    const rows = getDB().controls.filter(c => c.id === "dc-test");
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe("nok");
    expect(getDB().logs[0].detail).toBe("ثبت نهایی فرم با انحراف (NOK)");
  });

  it("records the operating hours entry with a generated id", () => {
    submitControl(control({ equipmentId: "eq-f01" }), {
      equipmentId: "eq-f01", hours: 3100, diff: 6.5, source: "MANUAL",
      techId: "u-t2", dateKey: todayKey(), time: "13:40",
    });
    const op = getDB().opHours[0];
    expect(op).toMatchObject({ equipmentId: "eq-f01", hours: 3100 });
    expect(op.id).toBeTruthy();
  });

  it("queues a sync item while offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    submitControl(control());
    expect(getDB().sync[0]).toMatchObject({ status: "pending", retry: 0 });
  });

  it("does not queue anything while online", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    submitControl(control());
    expect(getDB().sync.length).toBe(0);
  });
});

describe("cancelControl", () => {
  it("marks the control cancelled with its reason and logs it", () => {
    submitControl(control());
    cancelControl("dc-test", "ثبت اشتباه");
    const c = getDB().controls.find(x => x.id === "dc-test")!;
    expect(c.status).toBe("cancelled");
    expect(c.cancelReason).toBe("ثبت اشتباه");
    expect(getDB().logs[0]).toMatchObject({ action: "CANCEL", detail: "ابطال فرم با دلیل: ثبت اشتباه" });
  });

  it("is a no-op for an unknown id", () => {
    const before = getDB().controls.length;
    cancelControl("nope", "x");
    expect(getDB().controls.length).toBe(before);
  });
});

describe("flushSync", () => {
  it("marks pending and syncing items as synced and logs once", () => {
    mutate(d => {
      d.sync = [
        { id: "1", label: "a", status: "pending", createdAt: "x", retry: 0 },
        { id: "2", label: "b", status: "syncing", createdAt: "x", retry: 1 },
        { id: "3", label: "c", status: "failed", createdAt: "x", retry: 2 },
      ];
    });
    flushSync();
    expect(getDB().sync.every(s => s.status === "synced")).toBe(true);
    expect(getDB().logs[0]).toMatchObject({ action: "SYNC", entity: "SyncQueue" });
  });

  it("does nothing when there is no outstanding work", () => {
    mutate(d => { d.sync = [{ id: "1", label: "a", status: "synced", createdAt: "x", retry: 0 }]; });
    const before = getDB().logs.length;
    flushSync();
    expect(getDB().logs.length).toBe(before);
  });
});

describe("backup", () => {
  it("downloads a JSON snapshot named after today and logs it", () => {
    const createObjectURL = vi.fn(() => "blob:nipco");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => { });

    exportBackup();

    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:nipco");
    expect(getDB().logs[0]).toMatchObject({ action: "BACKUP", entity: "Backups" });
  });

  it("restores a valid backup and stamps the current seed version", () => {
    const snapshot = JSON.stringify({ ...getDB(), v: 1, theme: "restored" });
    expect(importBackup(snapshot)).toBe(true);
    expect(getDB().theme).toBe("restored");
    expect(getDB().v).toBe(SEED_V);
    expect(JSON.parse(localStorage.getItem(DB_KEY)!).theme).toBe("restored");
  });

  it("rejects malformed or incomplete payloads", () => {
    const before = getDB().theme;
    expect(importBackup("{not json")).toBe(false);
    expect(importBackup(JSON.stringify({ groups: [] }))).toBe(false);
    expect(importBackup("null")).toBe(false);
    expect(getDB().theme).toBe(before);
  });

  it("reseeds the database on reset", () => {
    mutate(d => { d.theme = "wiped"; });
    resetAll();
    expect(getDB().theme).toBe("industrial");
  });
});

describe("saved filters", () => {
  it("saves and deletes a filter", () => {
    saveFilter("u-admin", "controls", "انحرافات من", { ...defaultFilters(), status: "nok" });
    const saved = getDB().savedFilters[0];
    expect(saved).toMatchObject({ userId: "u-admin", tab: "controls", name: "انحرافات من" });
    expect(saved.filters.status).toBe("nok");
    deleteFilter(saved.id);
    expect(getDB().savedFilters.length).toBe(0);
  });
});

describe("defaultFilters", () => {
  it("spans the first of the current Jalali month up to today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 25, 9, 0, 0)); // 1403/01/06
    expect(defaultFilters()).toEqual({
      from: "1403/01/01", to: "1403/01/06",
      shift: "", tech: "", group: "", equipment: "", status: "", source: "",
    });
    vi.useRealTimers();
  });
});

describe("buses", () => {
  it("delivers toasts to subscribers with a default kind", () => {
    const fn = vi.fn();
    const off = toastBus.on(fn);
    toast("ذخیره شد");
    toast("خطا", "err");
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn.mock.calls[0][0]).toMatchObject({ text: "ذخیره شد", kind: "ok" });
    expect(fn.mock.calls[1][0]).toMatchObject({ text: "خطا", kind: "err" });
    off();
    toast("بی‌صدا");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("delivers print payloads to subscribers", () => {
    const fn = vi.fn();
    const off = printBus.on(fn);
    printBus.send({ kind: "control", controlId: "dc-1" });
    expect(fn).toHaveBeenCalledWith({ kind: "control", controlId: "dc-1" });
    off();
    printBus.send({ kind: "table" });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("STATUS_TONE", () => {
  it("maps each control status to a tone", () => {
    expect(STATUS_TONE).toMatchObject({
      completed: "ok", nok: "nok", inprogress: "warn", cancelled: "mut", draft: "info",
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEED_V, seedDB } from "./seed";
import { addDays, todayKey } from "./jalali";
import type { DB } from "./types";

let db: DB;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2024, 2, 25, 13, 0, 0)); // 1403/01/06
  db = seedDB();
});

afterEach(() => { vi.useRealTimers(); });

describe("seedDB shape", () => {
  it("stamps the current seed version", () => {
    expect(db.v).toBe(SEED_V);
  });

  it("is deterministic for a fixed date", () => {
    expect(JSON.stringify(seedDB())).toBe(JSON.stringify(db));
  });

  it("fills every collection", () => {
    for (const key of ["groups", "equipments", "checklists", "sections", "items", "controls", "drafts", "opHours", "failLocs", "shifts", "users", "logs"] as const) {
      expect(db[key].length, key).toBeGreaterThan(0);
    }
    expect(db.sync).toEqual([]);
    expect(db.savedFilters).toEqual([]);
    expect(db.archivedYears).toEqual([]);
    expect(db.layouts).toEqual({});
  });

  it("uses unique ids within each collection", () => {
    for (const key of ["groups", "equipments", "checklists", "sections", "items", "controls", "drafts", "opHours", "users", "shifts"] as const) {
      const ids = (db[key] as Array<{ id: string }>).map(r => r.id);
      expect(new Set(ids).size, key).toBe(ids.length);
    }
  });
});

describe("referential integrity", () => {
  it("points every equipment at an existing group", () => {
    const groupIds = new Set(db.groups.map(g => g.id));
    expect(db.equipments.every(e => groupIds.has(e.groupId))).toBe(true);
  });

  it("points every section and item at an existing parent", () => {
    const clIds = new Set(db.checklists.map(c => c.id));
    const secIds = new Set(db.sections.map(s => s.id));
    expect(db.sections.every(s => clIds.has(s.checklistId))).toBe(true);
    expect(db.items.every(i => secIds.has(i.sectionId))).toBe(true);
  });

  it("gives every equipment group a checklist", () => {
    const covered = new Set(db.checklists.map(c => c.groupId).filter(Boolean));
    expect(db.groups.every(g => covered.has(g.id))).toBe(true);
  });

  it("references existing equipment, shifts and technicians from controls", () => {
    const eqIds = new Set(db.equipments.map(e => e.id));
    const shiftIds = new Set(db.shifts.map(s => s.id));
    const userIds = new Set(db.users.map(u => u.id));
    expect(db.controls.every(c => eqIds.has(c.equipmentId) && shiftIds.has(c.shiftId) && userIds.has(c.techId))).toBe(true);
  });

  it("references existing users from logs with matching names", () => {
    expect(db.logs.every(l => db.users.find(u => u.id === l.userId)?.name === l.userName)).toBe(true);
  });

  it("references existing failure locations and items from control values", () => {
    const flIds = new Set(db.failLocs.map(f => f.id));
    const itemIds = new Set(db.items.map(i => i.id));
    for (const c of db.controls) {
      for (const [id, v] of Object.entries(c.items)) {
        expect(itemIds.has(id)).toBe(true);
        expect(v.itemId).toBe(id);
        if (v.failLocId) expect(flIds.has(v.failLocId)).toBe(true);
      }
    }
  });
});

describe("controls", () => {
  it("only generates controls for active equipment", () => {
    const inactive = new Set(db.equipments.filter(e => e.status !== "active").map(e => e.id));
    expect(db.controls.some(c => inactive.has(c.equipmentId))).toBe(false);
  });

  it("covers the last 21 days up to today and no later", () => {
    const keys = new Set(db.controls.map(c => c.dateKey));
    const window = new Set(Array.from({ length: 21 }, (_, i) => addDays(todayKey(), -i)));
    expect([...keys].every(k => window.has(k))).toBe(true);
    expect([...keys].sort().pop()).toBe(todayKey());
  });

  it("flags a control as nok exactly when one of its values is nok", () => {
    for (const c of db.controls) {
      const hasNok = Object.values(c.items).some(v => v.result === "nok");
      expect(c.status).toBe(hasNok ? "nok" : "completed");
    }
  });

  it("describes every deviation with a failure location and note", () => {
    const nokValues = db.controls.flatMap(c => Object.values(c.items)).filter(v => v.result === "nok");
    expect(nokValues.length).toBeGreaterThan(0);
    expect(nokValues.every(v => Boolean(v.failLocId) && Boolean(v.desc))).toBe(true);
  });

  it("assigns technicians who can see the equipment group", () => {
    for (const c of db.controls) {
      const eq = db.equipments.find(e => e.id === c.equipmentId)!;
      const u = db.users.find(x => x.id === c.techId)!;
      expect(u.groupIds === "all" || (u.groupIds as string[]).includes(eq.groupId)).toBe(true);
    }
  });

  it("respects numeric item precision", () => {
    const byId = new Map(db.items.map(i => [i.id, i]));
    for (const c of db.controls) {
      for (const v of Object.values(c.items)) {
        const item = byId.get(v.itemId)!;
        if (item.type !== "numeric" || v.value == null) continue;
        expect(v.value).toBe(Number(v.value.toFixed(item.precision ?? 0)));
      }
    }
  });

  it("marks a numeric value nok only when it is out of range", () => {
    const byId = new Map(db.items.map(i => [i.id, i]));
    for (const c of db.controls) {
      for (const v of Object.values(c.items)) {
        const item = byId.get(v.itemId)!;
        if (item.type !== "numeric" || v.value == null) continue;
        const out = v.value < item.min! || v.value > item.max!;
        expect(v.result, `${item.title}=${v.value}`).toBe(out ? "nok" : "ok");
      }
    }
  });
});

describe("operating hours", () => {
  it("only tracks hours for groups flagged with trackHours", () => {
    const tracked = new Set(db.groups.filter(g => g.trackHours).map(g => g.id));
    const eqGroup = new Map(db.equipments.map(e => [e.id, e.groupId]));
    expect(db.opHours.every(o => tracked.has(eqGroup.get(o.equipmentId)!))).toBe(true);
  });

  it("increases monotonically per equipment over time", () => {
    for (const eq of new Set(db.opHours.map(o => o.equipmentId))) {
      const recs = db.opHours.filter(o => o.equipmentId === eq).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      for (let i = 1; i < recs.length; i += 1) expect(recs[i].hours).toBeGreaterThan(recs[i - 1].hours);
    }
  });

  it("uses only known sources", () => {
    expect(db.opHours.every(o => ["AUTO", "MANUAL", "ADJUSTED"].includes(o.source))).toBe(true);
  });
});

describe("drafts", () => {
  it("keeps today's drafts referencing existing equipment", () => {
    const eqIds = new Set(db.equipments.map(e => e.id));
    expect(db.drafts.length).toBe(2);
    expect(db.drafts.every(d => d.dateKey === todayKey() && eqIds.has(d.equipmentId))).toBe(true);
  });

  it("stores operating hours only on the tracked-equipment draft", () => {
    expect(db.drafts.find(d => d.equipmentId === "eq-f02")?.opHours).toBeGreaterThan(0);
    expect(db.drafts.find(d => d.equipmentId === "eq-p1200")?.opHours).toBeUndefined();
  });
});

describe("permissions", () => {
  it("grants admin and supervisor everything", () => {
    for (const role of ["admin", "supervisor"] as const) {
      expect(Object.values(db.perms[role]).every(Boolean), role).toBe(true);
    }
  });

  it("restricts viewers to read-only access", () => {
    expect(db.perms.viewer["reports:view"]).toBe(true);
    expect(db.perms.viewer["control:create"]).toBe(false);
    expect(db.perms.viewer["settings:view"]).toBe(false);
  });

  it("lets technicians submit controls but not manage settings", () => {
    expect(db.perms.technician["control:submit"]).toBe(true);
    expect(db.perms.technician["settings:view"]).toBe(false);
  });

  it("covers every module/action pair for each role", () => {
    const keys = ["dashboard", "control", "reports", "equipment", "settings"]
      .flatMap(m => ["view", "create", "edit", "delete", "submit", "export", "print", "approve"].map(a => `${m}:${a}`));
    for (const role of Object.keys(db.perms) as Array<keyof DB["perms"]>) {
      expect(Object.keys(db.perms[role]).sort(), role).toEqual([...keys].sort());
    }
  });
});

describe("year access", () => {
  it("opens the current Jalali year and archives the previous one as read-only", () => {
    expect(db.yearAccess).toEqual({ "1403": "full", "1402": "readonly" });
  });
});

describe("PLC configuration", () => {
  it("configures MODBUS for compressors and OPC-UA for forklifts", () => {
    const byGroup = new Map(db.equipments.map(e => [e.id, e.groupId]));
    const entries = Object.values(db.plc);
    expect(entries.length).toBeGreaterThan(0);
    for (const p of entries) {
      const g = byGroup.get(p.equipmentId);
      expect(p.protocol).toBe(g === "g-comp" ? "MODBUS-TCP" : "OPC-UA");
      expect(p.port).toBe(g === "g-comp" ? 502 : 4840);
    }
  });

  it("omits the last read timestamp for disconnected devices", () => {
    for (const p of Object.values(db.plc)) {
      if (p.status === "disconnected") expect(p.lastRead).toBeUndefined();
      else expect(p.lastRead).toBeTruthy();
    }
  });
});

describe("branding", () => {
  it("ships the NIPCO defaults", () => {
    expect(db.branding).toMatchObject({ logoText: "NIPCO", primary: "#f5a623" });
    expect(db.theme).toBe("industrial");
  });
});

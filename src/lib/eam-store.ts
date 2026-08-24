/* ── NIPCO CMMS / EAM — Store، انتخابگرها و موتور شاخص‌ها (KPI) ────── */
import { useSyncExternalStore } from "react";
import type { ID } from "./types";
import type {
  Assignment, Criticality, EamDB, EmRequest, EmStage, PmStatus, PmTask, Priority, WorkOrder,
} from "./eam-types";
import { buildEam } from "./eam-seed";
import { getDB, mutate as mutateBase } from "./store";
import { addDays, todayKey } from "./jalali";

let eam: EamDB = buildEam(getDB());
const listeners = new Set<() => void>();

const emit = () => listeners.forEach(l => l());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export const getEam = () => eam;
export const useEam = () => useSyncExternalStore(subscribe, getEam);

export function mutateEam(fn: (d: EamDB) => void, log?: { action: "INSERT" | "UPDATE" | "DELETE"; entity: string; detail: string }) {
  fn(eam);
  eam = { ...eam };
  if (log) mutateBase(() => { }, log);
  emit();
}

/* ── جابجایی کارت در Kanban ── */
export function moveEmStage(id: ID, stage: EmStage) {
  mutateEam(d => {
    const em = d.ems.find(x => x.id === id);
    if (em) em.stage = stage;
  }, { action: "UPDATE", entity: "EmRequests", detail: `تغییر مرحله درخواست ${id} به ${stage}` });
}

/* ── جابجایی زمان/تکنسین در تخته برنامه‌ریزی ── */
export function moveAssignment(id: ID, personId: ID, from: string) {
  mutateEam(d => {
    const a = d.assignments.find(x => x.id === id);
    if (a) { a.personId = personId; a.from = from; }
  }, { action: "UPDATE", entity: "Assignments", detail: `جابجایی تخصیص ${id} به ساعت ${from}` });
}

export function setPmStatus(id: ID, status: PmStatus) {
  mutateEam(d => {
    const pm = d.pms.find(x => x.id === id);
    if (pm) pm.status = status;
  }, { action: "UPDATE", entity: "PmTasks", detail: `تغییر وضعیت ${id} به ${status}` });
}

export function issueWorkOrder(pm: PmTask): WorkOrder {
  const code = `WO-${String(eam.wos.length + 1).padStart(4, "0")}`;
  const wo: WorkOrder = {
    id: `wo-new-${eam.wos.length + 1}`, code, kind: "pm", refId: pm.id, eqId: pm.eqId,
    title: `${pm.title} — ${pm.code}`, stage: "open", priority: "normal",
    techIds: pm.techId ? [pm.techId] : [], parts: pm.partIds.map(p => ({ partId: p, qty: 1 })),
    tools: [], manHours: 0, downtimeH: 0, laborCost: 0, partsCost: 0,
    timeline: [{ time: "00:00", label: "صدور دستورکار از PM", userId: "system", tone: "info" }],
    openedKey: todayKey(), closedKey: null, testResult: "pending", approvedBy: null,
  };
  mutateEam(d => {
    d.wos.unshift(wo);
    const t = d.pms.find(x => x.id === pm.id);
    if (t) t.status = "inprogress";
  }, { action: "INSERT", entity: "WorkOrders", detail: `صدور دستورکار ${code} از ${pm.code}` });
  return wo;
}

export function reservePart(partId: ID, qty: number) {
  mutateEam(d => {
    const p = d.parts.find(x => x.id === partId);
    if (p) p.reserved = Math.min(p.stock, p.reserved + qty);
  }, { action: "UPDATE", entity: "Parts", detail: `رزرو ${qty} عدد از قطعه ${partId}` });
}

/* ── انتخابگرهای پایه ── */
export const assetsOf = (d: EamDB, parentId: ID | null) => d.assets.filter(a => a.parentId === parentId);
export const metaOf = (d: EamDB, eqId: ID) => d.meta[eqId];
export const docsOf = (d: EamDB, eqId: ID) => d.docs.filter(x => x.eqId === eqId);
export const pmsOf = (d: EamDB, eqId: ID) => d.pms.filter(x => x.eqId === eqId);
export const emsOf = (d: EamDB, eqId: ID) => d.ems.filter(x => x.eqId === eqId);
export const wosOf = (d: EamDB, eqId: ID) => d.wos.filter(x => x.eqId === eqId);
export const failuresOf = (d: EamDB, eqId: ID) => d.failures.filter(x => x.eqId === eqId);
export const partById = (d: EamDB, id: ID) => d.parts.find(p => p.id === id);
export const causeById = (d: EamDB, id: ID) => d.causes.find(c => c.id === id);

export const CRIT_TONE: Record<Criticality, string> = {
  critical: "nok", high: "warn", medium: "acc", low: "info", noncritical: "mut",
};

export const PRIORITY_TONE: Record<Priority, string> = {
  critical: "nok", urgent: "warn", high: "acc", normal: "info", low: "mut",
};

export const PM_TONE: Record<PmStatus, string> = {
  scheduled: "info", due: "warn", overdue: "nok", inprogress: "acc", done: "ok", cancelled: "mut",
};

export const EM_TONE: Record<EmStage, string> = {
  new: "info", review: "info", approved: "acc", assigned: "acc",
  inprogress: "warn", waiting: "nok", test: "info", done: "ok", closed: "mut",
};

/* ── موتور شاخص‌ها ── */
export interface Kpis {
  activeEquipment: number;
  criticalEquipment: number;
  pmDue: number;
  pmOverdue: number;
  pmCompliance: number;
  emOpen: number;
  criticalFailures: number;
  backlog: number;
  downtimeH: number;
  mttr: number;
  mtbf: number;
  availability: number;
  cost: number;
  woOpen: number;
  partsShortage: number;
}

const PERIOD_DAYS = 180;
const CALENDAR_HOURS = PERIOD_DAYS * 24;

export function computeKpis(d: EamDB, windowDays = PERIOD_DAYS): Kpis {
  const base = getDB();
  const today = todayKey();
  const fromKey = addDays(today, -windowDays);
  const fails = d.failures.filter(f => f.dateKey >= fromKey);
  const unplanned = fails.filter(f => !f.planned);
  const repairSum = unplanned.reduce((a, f) => a + f.repairH, 0);
  const downtimeSum = fails.reduce((a, f) => a + f.downtimeH, 0);
  const eqCount = Math.max(1, base.equipments.filter(e => e.status === "active").length);
  const operating = eqCount * (windowDays * 24) - downtimeSum;

  const openStages: EmStage[] = ["new", "review", "approved", "assigned", "inprogress", "waiting", "test"];
  const pmDone = d.pms.filter(p => p.status === "done").length;
  const pmPlanned = d.pms.filter(p => p.status !== "cancelled").length || 1;

  return {
    activeEquipment: base.equipments.filter(e => e.status === "active").length,
    criticalEquipment: Object.values(d.meta).filter(m => m.criticality === "critical").length,
    pmDue: d.pms.filter(p => p.status === "due").length,
    pmOverdue: d.pms.filter(p => p.status === "overdue").length,
    pmCompliance: Number(((pmDone / pmPlanned) * 100).toFixed(1)),
    emOpen: d.ems.filter(e => openStages.includes(e.stage)).length,
    criticalFailures: d.ems.filter(e => e.priority === "critical" && openStages.includes(e.stage)).length,
    backlog: d.pms.filter(p => p.status === "overdue").length + d.ems.filter(e => e.stage === "waiting").length,
    downtimeH: Number(downtimeSum.toFixed(1)),
    mttr: Number((repairSum / Math.max(1, unplanned.length)).toFixed(1)),
    mtbf: Number((operating / Math.max(1, unplanned.length)).toFixed(0)),
    availability: Number((((operating) / Math.max(1, eqCount * windowDays * 24)) * 100).toFixed(1)),
    cost: fails.reduce((a, f) => a + f.cost, 0) + d.wos.reduce((a, w) => a + w.laborCost + w.partsCost, 0),
    woOpen: d.wos.filter(w => w.stage !== "closed").length,
    partsShortage: d.parts.filter(p => p.stock - p.reserved < p.min).length,
  };
}

export interface EqKpi { eqId: ID; mttr: number; mtbf: number; availability: number; failures: number; downtimeH: number; cost: number }

export function equipmentKpis(d: EamDB): EqKpi[] {
  const base = getDB();
  return base.equipments.map(e => {
    const fails = d.failures.filter(f => f.eqId === e.id);
    const unplanned = fails.filter(f => !f.planned);
    const downtime = fails.reduce((a, f) => a + f.downtimeH, 0);
    const repair = unplanned.reduce((a, f) => a + f.repairH, 0);
    const operating = CALENDAR_HOURS - downtime;
    return {
      eqId: e.id,
      mttr: Number((repair / Math.max(1, unplanned.length)).toFixed(1)),
      mtbf: Number((operating / Math.max(1, unplanned.length)).toFixed(0)),
      availability: Number(((operating / CALENDAR_HOURS) * 100).toFixed(1)),
      failures: fails.length,
      downtimeH: Number(downtime.toFixed(1)),
      cost: fails.reduce((a, f) => a + f.cost, 0),
    };
  });
}

/** سنین Backlog بر اساس روزهای گذشته از سررسید */
export function backlogAging(d: EamDB) {
  const today = todayKey();
  const buckets = [
    { label: "۰ تا ۷ روز", min: 0, max: 7, count: 0 },
    { label: "۸ تا ۳۰ روز", min: 8, max: 30, count: 0 },
    { label: "۳۱ تا ۹۰ روز", min: 31, max: 90, count: 0 },
    { label: "بیش از ۹۰ روز", min: 91, max: 99999, count: 0 },
  ];
  const daysBetween = (a: string, b: string) => {
    let n = 0, k = a;
    while (k < b && n < 400) { k = addDays(k, 1); n++; }
    return n;
  };
  d.pms.filter(p => p.status === "overdue").forEach(p => {
    const age = daysBetween(p.dueKey, today);
    const b = buckets.find(x => age >= x.min && age <= x.max);
    if (b) b.count++;
  });
  d.ems.filter(e => e.stage === "waiting").forEach(e => {
    const age = daysBetween(e.createdKey, today);
    const b = buckets.find(x => age >= x.min && age <= x.max);
    if (b) b.count++;
  });
  return buckets;
}

/** ظرفیت روزانه تیم بر اساس تخصیص‌ها (۸ ساعت شیفت) */
export function capacityOf(d: EamDB, dateKey: string, shiftHours = 8) {
  const base = getDB();
  const people = base.users.filter(u => u.role === "technician" || u.role === "engineer");
  return people.map(p => {
    const items = d.assignments.filter(a => a.personId === p.id && a.dateKey === dateKey);
    const used = items.reduce((a, x) => a + x.hours, 0);
    return {
      personId: p.id, name: p.name,
      used, capacity: shiftHours,
      pct: Math.round((used / shiftHours) * 100),
      over: used > shiftHours,
      items,
    };
  });
}

export function assignmentsOf(d: EamDB, personId: ID, dateKey: string): Assignment[] {
  return d.assignments
    .filter(a => a.personId === personId && a.dateKey === dateKey)
    .sort((a, b) => a.from.localeCompare(b.from));
}

/** درخواست‌های نزدیک/گذشته از SLA */
export function slaRisk(d: EamDB): EmRequest[] {
  const openStages: EmStage[] = ["new", "review", "approved", "assigned", "inprogress", "waiting", "test"];
  return d.ems
    .filter(e => openStages.includes(e.stage) && e.elapsedHours > e.slaHours * 0.75)
    .sort((a, b) => b.elapsedHours / b.slaHours - a.elapsedHours / a.slaHours);
}

export function slaPct(e: EmRequest) {
  return Math.round((e.elapsedHours / Math.max(1, e.slaHours)) * 100);
}

export const money = (v: number) => `${Math.round(v / 1000000).toLocaleString("en-US")} م.ریال`;

export function resetEam() {
  eam = buildEam(getDB());
  emit();
}

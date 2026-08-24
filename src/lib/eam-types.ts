/* ── NIPCO CMMS / EAM — مدل داده ماژول‌های نگهداری و تعمیرات ──────────
   این لایه بر پایه تجهیزات و کاربران موجود (lib/types.ts) ساخته می‌شود و
   ساختارهای PM، EM، دستورکار، برنامه‌ریزی، قطعات، مدارک و شاخص‌ها را پوشش می‌دهد. */
import type { ID } from "./types";

export type Criticality = "critical" | "high" | "medium" | "low" | "noncritical";
export type Priority = "critical" | "urgent" | "high" | "normal" | "low";

/** مراحل جریان کار تعمیرات اضطراری (Kanban) */
export type EmStage =
  | "new" | "review" | "approved" | "assigned"
  | "inprogress" | "waiting" | "test" | "done" | "closed";

export type PmStatus = "scheduled" | "due" | "overdue" | "inprogress" | "done" | "cancelled";
export type WoStage = "open" | "inprogress" | "waiting" | "test" | "done" | "closed";
export type DocStatus = "valid" | "expiring" | "expired" | "draft";

export const CRITICALITY_FA: Record<Criticality, string> = {
  critical: "بحرانی",
  high: "بالا",
  medium: "متوسط",
  low: "کم",
  noncritical: "غیربحرانی",
};

export const PRIORITY_FA: Record<Priority, string> = {
  critical: "بحرانی",
  urgent: "فوری",
  high: "بالا",
  normal: "عادی",
  low: "پایین",
};

export const EM_STAGE_FA: Record<EmStage, string> = {
  new: "جدید",
  review: "بررسی",
  approved: "تأیید",
  assigned: "تخصیص",
  inprogress: "در حال اجرا",
  waiting: "انتظار قطعه",
  test: "تست",
  done: "تکمیل",
  closed: "بسته",
};

export const EM_STAGES: EmStage[] = ["new", "review", "approved", "assigned", "inprogress", "waiting", "test", "done", "closed"];

export const PM_STATUS_FA: Record<PmStatus, string> = {
  scheduled: "برنامه‌ریزی‌شده",
  due: "سررسید",
  overdue: "عقب‌افتاده",
  inprogress: "در حال اجرا",
  done: "انجام‌شده",
  cancelled: "لغو‌شده",
};

export const WO_STAGE_FA: Record<WoStage, string> = {
  open: "باز",
  inprogress: "در حال اجرا",
  waiting: "انتظار",
  test: "تست",
  done: "تکمیل",
  closed: "بسته",
};

export const DOC_STATUS_FA: Record<DocStatus, string> = {
  valid: "معتبر",
  expiring: "رو به انقضا",
  expired: "منقضی",
  draft: "پیش‌نویس",
};

/** گره درخت دارایی: خط تولید → تجهیز → کامپوننت */
export interface AssetNode {
  id: ID;
  name: string;
  code: string;
  kind: "line" | "equipment" | "component";
  parentId: ID | null;
  /** شناسه تجهیز پایه در دیتابیس اصلی (برای گره‌های تجهیز و کامپوننت) */
  eqId?: ID;
  criticality: Criticality;
}

export interface AssetMeta {
  eqId: ID;
  criticality: Criticality;
  tag: string;
  photo: string;
  warrantyTo: string;
  costCenter: string;
  lastPmKey: string | null;
  nextPmKey: string | null;
  lastFailureKey: string | null;
}

export interface DocRecord {
  id: ID;
  eqId: ID;
  category: string;
  name: string;
  fileType: "pdf" | "dwg" | "xlsx" | "jpg" | "docx";
  version: string;
  revision: string;
  dateKey: string;
  validTo: string;
  status: DocStatus;
  sizeKb: number;
  ownerId: ID;
}

export interface CycleTrigger {
  id: ID;
  kind: "hours" | "days" | "months" | "condition" | "counter";
  value: number;
  label: string;
}

export interface CycleDef {
  triggers: CycleTrigger[];
  op: "OR" | "AND";
  /** «هرکدام زودتر» یا «هرکدام دیرتر» */
  dueRule: "earliest" | "latest";
  toleranceDays: number;
  notifyDaysBefore: number;
  notifyRoles: string[];
}

export interface PmTask {
  id: ID;
  code: string;
  eqId: ID;
  title: string;
  dueKey: string;
  status: PmStatus;
  techId: ID | null;
  teamId: string;
  estHours: number;
  cycle: CycleDef;
  lastDoneKey: string | null;
  procedureSteps: string[];
  partIds: ID[];
}

export interface EmRequest {
  id: ID;
  code: string;
  eqId: ID;
  title: string;
  stage: EmStage;
  priority: Priority;
  techId: ID | null;
  requesterId: ID;
  createdKey: string;
  createdTime: string;
  slaHours: number;
  elapsedHours: number;
  unit: string;
  causeId: ID;
  downtimeH: number;
  repairH: number;
  description: string;
}

export interface WoTimelineEvent {
  time: string;
  label: string;
  userId: ID;
  tone: "info" | "ok" | "warn" | "nok" | "mut";
}

export interface WorkOrder {
  id: ID;
  code: string;
  kind: "pm" | "em";
  refId: ID;
  eqId: ID;
  title: string;
  stage: WoStage;
  priority: Priority;
  techIds: ID[];
  parts: { partId: ID; qty: number }[];
  tools: string[];
  manHours: number;
  downtimeH: number;
  laborCost: number;
  partsCost: number;
  timeline: WoTimelineEvent[];
  openedKey: string;
  closedKey: string | null;
  testResult: "passed" | "failed" | "pending";
  approvedBy: ID | null;
}

export interface Part {
  id: ID;
  code: string;
  name: string;
  category: string;
  stock: number;
  reserved: number;
  min: number;
  unit: string;
  unitPrice: number;
  location: string;
}

export interface Assignment {
  id: ID;
  personId: ID;
  dateKey: string;
  from: string;
  hours: number;
  refType: "pm" | "em";
  refId: ID;
  title: string;
  priority: Priority;
}

export interface FailureRecord {
  id: ID;
  eqId: ID;
  dateKey: string;
  causeId: ID;
  downtimeH: number;
  repairH: number;
  planned: boolean;
  cost: number;
}

export interface Cause {
  id: ID;
  name: string;
  group: "mechanical" | "electrical" | "operational" | "external";
}

export interface Team {
  id: string;
  name: string;
  memberIds: ID[];
  shiftId: string;
}

export interface EamDB {
  assets: AssetNode[];
  meta: Record<ID, AssetMeta>;
  docs: DocRecord[];
  pms: PmTask[];
  ems: EmRequest[];
  wos: WorkOrder[];
  parts: Part[];
  assignments: Assignment[];
  failures: FailureRecord[];
  causes: Cause[];
  teams: Team[];
}

export const DOC_CATEGORIES = [
  "فنی", "برق", "مکانیک", "ایمنی", "قرارداد", "گارانتی", "بازرسی", "کالیبراسیون", "عکس",
];

export const PART_CATEGORIES = [
  "بلبرینگ", "فیلتر", "روانکار", "شیرآلات", "الکتریکال", "سنسور", "تسمه و زنجیر", "آب‌بند",
];

export const CAUSE_GROUP_FA: Record<Cause["group"], string> = {
  mechanical: "مکانیکی",
  electrical: "برقی",
  operational: "بهره‌برداری",
  external: "بیرونی",
};

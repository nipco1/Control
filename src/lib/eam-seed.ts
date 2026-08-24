/* ── NIPCO CMMS / EAM — تولید داده نمونه قابل تکرار (Deterministic) ──
   داده‌ها از تجهیزات و کاربران دیتابیس اصلی مشتق می‌شوند تا کل سامانه یکپارچه بماند. */
import type { DB, ID } from "./types";
import type {
  AssetMeta, AssetNode, Assignment, Cause, Criticality, CycleDef, DocRecord, DocStatus,
  EamDB, EmRequest, EmStage, FailureRecord, Part, PmStatus, PmTask, Priority, Team, WorkOrder,
} from "./eam-types";
import { DOC_CATEGORIES, PART_CATEGORIES } from "./eam-types";
import { addDays, todayKey } from "./jalali";

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(r: () => number, arr: T[]): T => arr[Math.floor(r() * arr.length)];
const int = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const p2 = (n: number) => String(n).padStart(2, "0");
const p4 = (n: number) => String(n).padStart(4, "0");

const COMPONENTS = [
  { key: "motor", name: "موتور محرک", crit: "high" as Criticality },
  { key: "pump", name: "پمپ اصلی", crit: "high" as Criticality },
  { key: "panel", name: "تابلو کنترل", crit: "medium" as Criticality },
  { key: "plc", name: "PLC و درایو", crit: "critical" as Criticality },
  { key: "sensor", name: "سنسورها و اینترلاک", crit: "medium" as Criticality },
];

const CAUSES: Cause[] = [
  { id: "cz-bearing", name: "فرسودگی بلبرینگ", group: "mechanical" },
  { id: "cz-seal", name: "نشتی آب‌بند", group: "mechanical" },
  { id: "cz-align", name: "عدم هم‌محوری", group: "mechanical" },
  { id: "cz-motor", name: "سوختن موتور / سیم‌پیچ", group: "electrical" },
  { id: "cz-sensor", name: "خرابی سنسور", group: "electrical" },
  { id: "cz-drive", name: "خطای درایو / PLC", group: "electrical" },
  { id: "cz-operate", name: "بهره‌برداری نامناسب", group: "operational" },
  { id: "cz-lube", name: "روانکاری ناکافی", group: "operational" },
  { id: "cz-power", name: "افت برق شبکه", group: "external" },
  { id: "cz-material", name: "کیفیت مواد ورودی", group: "external" },
];

const PM_TITLES = [
  "تعویض روغن و فیلتر", "بازرسی و گریسکاری", "بازدید دوره‌ای ایمنی", "کالیبراسیون سنسورها",
  "تنظیم و آب‌بندی", "سرویس سیستم خنک‌کاری", "بازرسی ترمو‌گرافی تابلو", "تعویض تسمه و کوپلینگ",
  "شست‌وشوی مبدل حرارتی", "تست عملکرد شیر اطمینان",
];

const EM_TITLES = [
  "توقف ناگهانی در میانه سیکل", "نشتی شدید روغن هیدرولیک", "صدای غیرعادی از گیربکس",
  "خطای درایو و عدم راه‌اندازی", "گرم شدگی بیش از حد موتور", "افت فشار مدار",
  "عدم عملکرد سیستم ایمنی", "لرزش غیرعادی محور", "خرابی سنسور موقعیت", "قطع برق تابلو کنترل",
];

const PART_NAMES: [string, string, string][] = [
  ["BRG-6305", "بلبرینگ ۶۳۰۵", "بلبرینگ"],
  ["BRG-6205", "بلبرینگ ۶۲۰۵", "بلبرینگ"],
  ["BRG-22214", "بلبرینگ بشکه‌ای ۲۲۲۱۴", "بلبرینگ"],
  ["FLT-OIL-32", "فیلتر روغن هیدرولیک ۳۲", "فیلتر"],
  ["FLT-AIR-90", "فیلتر هوای کمپرسور R90", "فیلتر"],
  ["OIL-HLP68", "روغن هیدرولیک HLP68", "روانکار"],
  ["GRS-EP2", "گریس EP2", "روانکار"],
  ["VLV-SOL-24", "شیر برقی ۲۴ ولت", "شیرآلات"],
  ["VLV-SAFE-8", "شیر اطمینان ۸ بار", "شیرآلات"],
  ["CNT-3TF", "کنتاکتور ۳TF", "الکتریکال"],
  ["DRV-ACS580", "درایو ABB ACS580", "الکتریکال"],
  ["SNS-PROX-M18", "سنسور القایی M18", "سنسور"],
  ["SNS-PT100", "سنسور دما PT100", "سنسور"],
  ["BLT-SPB-2360", "تسمه SPB 2360", "تسمه و زنجیر"],
  ["CHN-08B", "زنجیر 08B", "تسمه و زنجیر"],
  ["SEL-NBR-45", "کاسه‌نمد NBR 45", "آب‌بند"],
  ["SEL-ORING-60", "اورینگ ۶۰ میلی‌متر", "آب‌بند"],
  ["FLT-WTR-10", "فیلتر آب ۱۰ اینچ", "فیلتر"],
];

const DOC_NAMES: Record<string, string[]> = {
  فنی: ["کاتالوگ فنی سازنده", "دفترچه راهنمای بهره‌برداری", "نقشه مونتاژ"],
  برق: ["نقشه تک‌خطی برق", "دیاگرام کنترل", "لیست کابل‌ها"],
  مکانیک: ["نقشه ابعادی", "دستورالعمل تنظیم مکانیکی"],
  ایمنی: ["ارزیابی ریسک تجهیز", "دستورالعمل LOTO"],
  قرارداد: ["قرارداد خرید تجهیز", "قرارداد پشتیبانی سالانه"],
  گارانتی: ["گارانتی سازنده"],
  بازرسی: ["گزارش بازرسی سالانه", "گزارش تست غیرمخرب"],
  کالیبراسیون: ["گواهی کالیبراسیون ابزار دقیق"],
  عکس: ["عکس پلاک مشخصات", "عکس محل نصب"],
};

const CRIT_ORDER: Criticality[] = ["critical", "high", "medium", "low", "noncritical"];

export function buildEam(db: DB): EamDB {
  const r = rng(20260824);
  const today = todayKey();

  const equipments = db.equipments;
  const techs = db.users.filter(u => u.role === "technician" || u.role === "engineer");
  const supervisor = db.users.find(u => u.role === "supervisor") || db.users[0];

  /* ── درخت دارایی: خط تولید → تجهیز → کامپوننت ── */
  const assets: AssetNode[] = [];
  const meta: Record<ID, AssetMeta> = {};
  const lines = Array.from(new Set(equipments.map(e => e.line)));
  lines.forEach((line, i) => {
    assets.push({ id: `line-${i}`, name: line, code: `LN-${p2(i + 1)}`, kind: "line", parentId: null, criticality: "medium" });
  });

  equipments.forEach((e, idx) => {
    const lineId = `line-${lines.indexOf(e.line)}`;
    const crit: Criticality =
      e.groupId === "g-press" ? (idx % 3 === 0 ? "critical" : "high")
        : e.groupId === "g-elec" ? "critical"
          : e.groupId === "g-comp" ? "high"
            : e.groupId === "g-robot" ? (idx % 4 === 0 ? "high" : "medium")
              : e.groupId === "g-fork" ? "low"
                : pick(r, CRIT_ORDER);
    assets.push({ id: `as-${e.id}`, name: e.name, code: e.code, kind: "equipment", parentId: lineId, eqId: e.id, criticality: crit });
    COMPONENTS.forEach(c => {
      assets.push({
        id: `as-${e.id}-${c.key}`, name: c.name, code: `${e.code}-${c.key.toUpperCase()}`,
        kind: "component", parentId: `as-${e.id}`, eqId: e.id, criticality: c.crit,
      });
    });
    meta[e.id] = {
      eqId: e.id,
      criticality: crit,
      tag: `${e.hall.replace(/\s/g, "")}-${e.code}`,
      photo: "",
      warrantyTo: addDays(today, int(r, -400, 700)),
      costCenter: `CC-${p4(1000 + idx * 7)}`,
      lastPmKey: addDays(today, -int(r, 3, 60)),
      nextPmKey: addDays(today, int(r, -12, 45)),
      lastFailureKey: r() < 0.75 ? addDays(today, -int(r, 1, 120)) : null,
    };
  });

  /* ── مدارک ── */
  const docs: DocRecord[] = [];
  let docN = 0;
  equipments.forEach(e => {
    DOC_CATEGORIES.forEach(cat => {
      const names = DOC_NAMES[cat] || ["مدرک پیوست"];
      const count = r() < 0.55 ? 1 : r() < 0.85 ? 2 : 0;
      for (let i = 0; i < count && i < names.length; i++) {
        const validTo = addDays(today, int(r, -120, 900));
        const status: DocStatus =
          validTo < today ? "expired"
            : validTo < addDays(today, 45) ? "expiring"
              : r() < 0.08 ? "draft" : "valid";
        docs.push({
          id: `doc-${++docN}`, eqId: e.id, category: cat, name: `${names[i]} — ${e.code}`,
          fileType: cat === "عکس" ? "jpg" : cat === "برق" || cat === "مکانیک" ? "dwg" : r() < 0.8 ? "pdf" : "xlsx",
          version: `${int(r, 1, 4)}.${int(r, 0, 9)}`,
          revision: `Rev-${String.fromCharCode(65 + int(r, 0, 4))}`,
          dateKey: addDays(today, -int(r, 20, 900)),
          validTo, status,
          sizeKb: int(r, 120, 9800),
          ownerId: supervisor.id,
        });
      }
    });
  });

  /* ── قطعات ── */
  const parts: Part[] = PART_NAMES.map(([code, name, category], i) => {
    const stock = int(r, 0, 60);
    return {
      id: `pt-${i + 1}`, code, name, category,
      stock, reserved: Math.min(stock, int(r, 0, 8)),
      min: int(r, 3, 12), unit: category === "روانکار" ? "لیتر" : "عدد",
      unitPrice: int(r, 4, 480) * 100000,
      location: `انبار ${pick(r, ["A", "B", "C"])}-${int(r, 1, 9)}-${int(r, 1, 20)}`,
    };
  });

  /* ── تیم‌ها ── */
  const teams: Team[] = [
    { id: "tm-mech", name: "تیم مکانیک", memberIds: techs.slice(0, 2).map(t => t.id), shiftId: "s1" },
    { id: "tm-elec", name: "تیم برق و ابزار دقیق", memberIds: techs.slice(2, 4).map(t => t.id), shiftId: "s2" },
    { id: "tm-fac", name: "تیم تأسیسات", memberIds: techs.slice(1, 3).map(t => t.id), shiftId: "s3" },
  ];

  /* ── PM ها ── */
  const pms: PmTask[] = [];
  let pmN = 0;
  equipments.forEach(e => {
    const count = meta[e.id].criticality === "critical" ? 4 : meta[e.id].criticality === "high" ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const offset = int(r, -25, 40);
      const dueKey = addDays(today, offset);
      const status: PmStatus =
        offset < -3 ? (r() < 0.65 ? "overdue" : "done")
          : offset < 0 ? (r() < 0.5 ? "overdue" : "inprogress")
            : offset === 0 ? "due"
              : offset <= 7 ? (r() < 0.3 ? "due" : "scheduled")
                : r() < 0.05 ? "cancelled" : "scheduled";
      const hours = pick(r, [250, 500, 1000, 2000]);
      const months = pick(r, [1, 3, 6, 12]);
      const cycle: CycleDef = {
        triggers: [
          { id: `tg-${pmN}-h`, kind: "hours", value: hours, label: `هر ${hours} ساعت کارکرد` },
          { id: `tg-${pmN}-m`, kind: "months", value: months, label: `هر ${months} ماه تقویمی` },
        ],
        op: r() < 0.75 ? "OR" : "AND",
        dueRule: "earliest",
        toleranceDays: pick(r, [2, 3, 5, 7]),
        notifyDaysBefore: pick(r, [3, 5, 7]),
        notifyRoles: ["supervisor", "engineer"],
      };
      pms.push({
        id: `pm-${++pmN}`, code: `PM-${p4(pmN)}`, eqId: e.id,
        title: pick(r, PM_TITLES), dueKey, status,
        techId: r() < 0.78 ? pick(r, techs).id : null,
        teamId: pick(r, teams).id,
        estHours: pick(r, [1, 1.5, 2, 3, 4, 6]),
        cycle,
        lastDoneKey: r() < 0.85 ? addDays(dueKey, -int(r, 25, 120)) : null,
        procedureSteps: [
          "ایزوله‌سازی و اجرای LOTO",
          "بازرسی چشمی و ثبت وضعیت اولیه",
          "اجرای عملیات اصلی سرویس",
          "تست عملکرد و ثبت پارامترها",
          "تحویل تجهیز به بهره‌برداری",
        ],
        partIds: parts.slice(int(r, 0, 12), int(r, 13, 16)).slice(0, 3).map(p => p.id),
      });
    }
  });

  /* ── درخواست‌های EM ── */
  const ems: EmRequest[] = [];
  let emN = 0;
  const stagePool: EmStage[] = ["new", "new", "review", "approved", "assigned", "inprogress", "inprogress", "waiting", "test", "done", "closed", "closed"];
  for (let i = 0; i < 46; i++) {
    const e = pick(r, equipments);
    const crit = meta[e.id].criticality;
    const priority: Priority =
      crit === "critical" ? pick(r, ["critical", "urgent", "high"] as Priority[])
        : crit === "high" ? pick(r, ["urgent", "high", "normal"] as Priority[])
          : pick(r, ["high", "normal", "normal", "low"] as Priority[]);
    const stage = pick(r, stagePool);
    const createdKey = addDays(today, -int(r, 0, 30));
    const slaHours = priority === "critical" ? 4 : priority === "urgent" ? 8 : priority === "high" ? 24 : priority === "normal" ? 48 : 96;
    ems.push({
      id: `em-${++emN}`, code: `EM-${p4(emN)}`, eqId: e.id,
      title: pick(r, EM_TITLES), stage, priority,
      techId: ["new", "review", "approved"].includes(stage) ? null : pick(r, techs).id,
      requesterId: pick(r, db.users).id,
      createdKey, createdTime: `${p2(int(r, 6, 21))}:${p2(int(r, 0, 59))}`,
      slaHours,
      elapsedHours: Number((slaHours * (0.2 + r() * 1.3)).toFixed(1)),
      unit: e.hall,
      causeId: pick(r, CAUSES).id,
      downtimeH: Number((r() * 9 + 0.4).toFixed(1)),
      repairH: Number((r() * 5 + 0.5).toFixed(1)),
      description: "شرح رویداد توسط بهره‌بردار ثبت شده و توسط کارشناس نت تکمیل گردید.",
    });
  }

  /* ── دستورکارها ── */
  const wos: WorkOrder[] = [];
  let woN = 0;
  const mkWo = (kind: "pm" | "em", refId: ID, eqId: ID, title: string, priority: Priority, openedKey: string): WorkOrder => {
    const stageIdx = int(r, 0, 5);
    const stages: WorkOrder["stage"][] = ["open", "inprogress", "waiting", "test", "done", "closed"];
    const stage = stages[stageIdx];
    const manHours = Number((1 + r() * 8).toFixed(1));
    const techIds = [pick(r, techs).id];
    if (r() < 0.4) techIds.push(pick(r, techs).id);
    const usedParts = parts.slice(int(r, 0, 14), int(r, 15, 18)).slice(0, 2).map(p => ({ partId: p.id, qty: int(r, 1, 4) }));
    const partsCost = usedParts.reduce((a, p) => a + (parts.find(x => x.id === p.partId)?.unitPrice || 0) * p.qty, 0);
    const t0 = int(r, 7, 12);
    const timeline: WorkOrder["timeline"] = [
      { time: `${p2(t0)}:02`, label: "ثبت درخواست", userId: pick(r, db.users).id, tone: "info" },
      { time: `${p2(t0)}:05`, label: "مشاهده توسط سرپرست", userId: supervisor.id, tone: "mut" },
      { time: `${p2(t0)}:07`, label: "تأیید و اولویت‌گذاری", userId: supervisor.id, tone: "ok" },
      { time: `${p2(t0)}:20`, label: "تخصیص تکنسین", userId: supervisor.id, tone: "info" },
      { time: `${p2(t0)}:45`, label: "شروع عملیات", userId: techIds[0], tone: "warn" },
    ];
    if (stageIdx >= 2) timeline.push({ time: `${p2(t0 + 1)}:20`, label: "انتظار تأمین قطعه", userId: techIds[0], tone: "nok" });
    if (stageIdx >= 3) timeline.push(
      { time: `${p2(t0 + 2)}:10`, label: "ادامه عملیات", userId: techIds[0], tone: "warn" },
      { time: `${p2(t0 + 3)}:00`, label: "پایان تعمیر", userId: techIds[0], tone: "ok" },
      { time: `${p2(t0 + 3)}:15`, label: "تست عملکرد", userId: pick(r, techs).id, tone: "info" },
    );
    if (stageIdx >= 4) timeline.push({ time: `${p2(t0 + 3)}:30`, label: "تأیید نهایی و تحویل", userId: supervisor.id, tone: "ok" });
    return {
      id: `wo-${++woN}`, code: `WO-${p4(woN)}`, kind, refId, eqId, title, stage, priority, techIds,
      parts: usedParts,
      tools: pick(r, [["آچار تورک", "پولی‌کش"], ["مولتی‌متر", "ترموویژن"], ["جک هیدرولیک", "ابزار مخصوص"]]),
      manHours,
      downtimeH: Number((r() * 6).toFixed(1)),
      laborCost: Math.round(manHours * 850000),
      partsCost,
      timeline,
      openedKey,
      closedKey: stageIdx >= 4 ? addDays(openedKey, int(r, 0, 3)) : null,
      testResult: stageIdx >= 4 ? (r() < 0.9 ? "passed" : "failed") : "pending",
      approvedBy: stageIdx >= 5 ? supervisor.id : null,
    };
  };
  pms.filter(p => p.status === "inprogress" || p.status === "done").forEach(p => {
    wos.push(mkWo("pm", p.id, p.eqId, `${p.title} — ${p.code}`, "normal", p.dueKey));
  });
  ems.filter(e => !["new", "review"].includes(e.stage)).forEach(e => {
    wos.push(mkWo("em", e.id, e.eqId, `${e.title} — ${e.code}`, e.priority, e.createdKey));
  });

  /* ── تخصیص‌ها برای تخته برنامه‌ریزی ── */
  const assignments: Assignment[] = [];
  let asgN = 0;
  const slots = ["08:00", "10:00", "12:00", "14:00", "16:00"];
  techs.forEach(t => {
    for (let d = 0; d < 5; d++) {
      const dateKey = addDays(today, d);
      const n = int(r, 1, 4);
      const used: string[] = [];
      for (let i = 0; i < n; i++) {
        let from = pick(r, slots);
        let guard = 0;
        while (used.includes(from) && guard++ < 8) from = pick(r, slots);
        used.push(from);
        const isPm = r() < 0.6;
        const ref = isPm ? pick(r, pms) : pick(r, ems);
        assignments.push({
          id: `asg-${++asgN}`, personId: t.id, dateKey, from,
          hours: pick(r, [1, 1.5, 2, 3]),
          refType: isPm ? "pm" : "em",
          refId: ref.id,
          title: isPm ? (ref as PmTask).title : (ref as EmRequest).title,
          priority: isPm ? "normal" : (ref as EmRequest).priority,
        });
      }
    }
  });

  /* ── سابقه خرابی برای MTTR / MTBF / Availability ── */
  const failures: FailureRecord[] = [];
  let flN = 0;
  equipments.forEach(e => {
    const crit = meta[e.id].criticality;
    const n = crit === "critical" ? int(r, 8, 16) : crit === "high" ? int(r, 5, 11) : int(r, 1, 6);
    for (let i = 0; i < n; i++) {
      const repairH = Number((0.5 + r() * 7).toFixed(1));
      failures.push({
        id: `fl-${++flN}`, eqId: e.id, dateKey: addDays(today, -int(r, 1, 180)),
        causeId: pick(r, CAUSES).id,
        downtimeH: Number((repairH + r() * 4).toFixed(1)),
        repairH,
        planned: r() < 0.25,
        cost: int(r, 3, 90) * 1000000,
      });
    }
  });

  return { assets, meta, docs, pms, ems, wos, parts, assignments, failures, causes: CAUSES, teams };
}

export { PART_CATEGORIES };

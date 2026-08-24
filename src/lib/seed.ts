/* ── NIPCO Seed Data — داده‌های اولیه تولیدی (بند ۴، ۵، ۱۱، ۱۹ سند) ── */
import type { DB, EquipmentGroup, Equipment, Checklist, ChecklistSection, ChecklistItem, User, DailyControl, OpHoursRecord, Draft, ActivityLog, ControlItemValue, PlcConfig } from "./types";
import { addDays, todayKey, todayJ, jKey } from "./jalali";

export const SEED_V = 7;

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const G = {
  press: "g-press", robot: "g-robot", comp: "g-comp", fork: "g-fork",
  boiler: "g-boiler", elec: "g-elec", fac: "g-fac",
};

const groups: EquipmentGroup[] = [
  { id: G.press, code: "HYD-PRESS", name: "پرس‌های هیدرولیک", icon: "press", description: "پرس‌های ضربه‌ای و کششی خطوط بدنه", displayOrder: 1, isActive: true, trackHours: false },
  { id: G.robot, code: "ROBOT-ABB", name: "ربات‌های صنعتی", icon: "robot", description: "ربات‌های جوشکاری و جابجایی ABB", displayOrder: 2, isActive: true, trackHours: false },
  { id: G.comp, code: "COMPRESSOR", name: "کمپرسورها", icon: "compressor", description: "کمپرسورهای هوای فشرده سالن مرکزی", displayOrder: 3, isActive: true, trackHours: true },
  { id: G.fork, code: "FORKLIFT", name: "لیفتراک‌ها", icon: "forklift", description: "ناوگان جابجایی مواد و قطعات", displayOrder: 4, isActive: true, trackHours: true },
  { id: G.boiler, code: "BOILER-ROOM", name: "تجهیزات موتورخانه", icon: "flame", description: "دیگ‌ها، مشعل‌ها و پمپ‌های مرکزی", displayOrder: 5, isActive: true, trackHours: false },
  { id: G.elec, code: "ELECTRICAL", name: "برق و اتوماسیون", icon: "zap", description: "تابلوها، ترانس‌ها و سیستم‌های کنترل", displayOrder: 6, isActive: true, trackHours: false },
  { id: G.fac, code: "FACILITIES", name: "تأسیسات و خدمات فنی", icon: "wrench", description: "چیلر، برج خنک‌کننده و هواسازها", displayOrder: 7, isActive: true, trackHours: false },
];

const eq = (id: string, code: string, name: string, groupId: string, brand: string, model: string, capacity: string, hall: string, line: string, area: string, status: Equipment["status"] = "active"): Equipment => ({
  id, code, name, groupId, brand, model,
  serial: "SN-" + code.replace(/[^A-Z0-9]/g, "") + "-24",
  capacity, hall, line, area, status, commissionDate: "1401/03/15",
});

const equipments: Equipment[] = [
  // پرس‌ها — توجه: پرس شماره ۶ عمداً وجود ندارد
  eq("eq-p1000", "PRS-1000", "پرس هیدرولیک ۱۰۰۰ تن", G.press, "Schuler", "HZ-1000", "۱۰۰۰ تن", "سوله ۱", "خط پرس A", "ناحیه A1"),
  eq("eq-p1200", "PRS-1200", "پرس هیدرولیک ۱۲۰۰ تن", G.press, "Schuler", "HZ-1200", "۱۲۰۰ تن", "سوله ۱", "خط پرس A", "ناحیه A2"),
  eq("eq-p1500", "PRS-1500", "پرس هیدرولیک ۱۵۰۰ تن", G.press, "Aida", "H-1500", "۱۵۰۰ تن", "سوله ۱", "خط پرس B", "ناحیه B1"),
  eq("eq-p2000", "PRS-2000", "پرس هیدرولیک ۲۰۰۰ تن", G.press, "Aida", "H-2000", "۲۰۰۰ تن", "سوله ۱", "خط پرس B", "ناحیه B2", "repair"),
  eq("eq-p1200b", "PRS-1200B", "پرس ۱۲۰۰ تن عابدی", G.press, "عابدی", "AB-1200", "۱۲۰۰ تن", "سوله ۲", "خط پرس C", "ناحیه C1"),
  // ربات‌ها
  ...["01", "02", "03", "04", "05", "06", "07"].map((n, i) =>
    eq("eq-r" + n, "RBT-" + n, `ربات ABB-${n}`, G.robot, "ABB", "IRB 6700", "۲۳۵ کیلوگرم", "سوله ۲", "خط جوشکاری", `سلول ${i + 1}`)),
  // کمپرسورها
  ...["01", "02", "03", "04"].map((n, i) =>
    eq("eq-c" + n, "CMP-" + n, `کمپرسور اسکرو Compressor-${n}`, G.comp, "Ingersoll Rand", "R90i", "۹۰ کیلووات", "موتورخانه", "هوای فشرده", `جایگاه ${i + 1}`)),
  // لیفتراک‌ها
  ...["01", "02", "03", "04", "05"].map((n, i) =>
    eq("eq-f" + n, "FLT-" + n, `لیفتراک Forklift-${n}`, G.fork, i % 2 ? "Linde" : "Toyota", i % 2 ? "E30" : "8FGU25", i % 2 ? "۳ تن برقی" : "۲.۵ تن دیزل", "انبار مرکزی", "ناوگان جابجایی", `مسیر ${i + 1}`)),
  // موتورخانه
  eq("eq-b1", "BRL-01", "دیگ بخار فولادی", G.boiler, "Miura", "WNS-3T", "۳ تن بخار", "موتورخانه", "تولید بخار", "سالن دیگ‌ها"),
  eq("eq-b2", "BRL-02", "پمپ سیرکولاتور گرمایش", G.boiler, "Grundfos", "CR-45", "۴۵ کیلووات", "موتورخانه", "گردش آب گرم", "پمپ‌خانه"),
  // برق و اتوماسیون
  eq("eq-e1", "MCC-01", "تابلو اصلی توزیع برق", G.elec, "Siemens", "Sivacon S8", "۲ مگاوات", "پست برق", "توزیع مرکزی", "اتاق MCC"),
  eq("eq-e2", "TRF-01", "ترانسفورماتور خشک", G.elec, "ABB", "RESIBLOC", "۲ MVA", "پست برق", "فوق توزیع", "حیاط ترانس"),
  eq("eq-e3", "UPS-01", "یوپی‌اس صنعتی", G.elec, "Schneider", "Galaxy VX", "۵۰۰ kVA", "پست برق", "برق اضطراری", "اتاق UPS"),
  // تأسیسات
  eq("eq-fc1", "CHL-01", "چیلر تراکمی", G.fac, "Carrier", "30XA-502", "۵۰۰ کیلووات", "موتورخانه", "برودت", "محوطه باز"),
  eq("eq-fc2", "CTW-01", "برج خنک‌کننده", G.fac, "EVAPCO", "AT-113", "۶۰۰ کیلووات", "موتورخانه", "برودت", "محوطه باز"),
  eq("eq-fc3", "AHU-01", "هواساز سالن مونتاژ", G.fac, "Systemair", "VR-30", "۳۰۰۰۰ m³/h", "سوله ۳", "تهویه", "بام سوله"),
];

/* ── چک‌لیست‌های گروهی (ارث‌بری خودکار توسط تجهیزات گروه) ── */
const checklists: Checklist[] = [];
const sections: ChecklistSection[] = [];
const items: ChecklistItem[] = [];

let secN = 0, itemN = 0;
const addSec = (clId: string, title: string) => {
  const s = { id: `sec-${++secN}`, checklistId: clId, title, order: secN };
  sections.push(s); return s.id;
};
const ok = (secId: string, title: string) => items.push({ id: `it-${++itemN}`, sectionId: secId, title, type: "oknok" });
const num = (secId: string, title: string, unit: string, min: number, max: number, precision = 0) =>
  items.push({ id: `it-${++itemN}`, sectionId: secId, title, type: "numeric", unit, min, max, precision });

const CL: Record<string, string> = {};
{
  const c1: Checklist = { id: "cl-press", name: "چک‌لیست روزانه پرس‌های هیدرولیک", groupId: G.press };
  checklists.push(c1); CL.press = c1.id;
  const s1 = addSec(c1.id, "ایمنی و حفاظت‌ها");
  ok(s1, "عملکرد پرده نوری و اینترلاک ایمنی");
  ok(s1, "وضعیت حفاظ‌ها، کاورها و گاردها");
  ok(s1, "عملکرد دکمه توقف اضطراری");
  ok(s1, "عدم نشتی روغن از شلنگ‌ها و اتصالات");
  const s2 = addSec(c1.id, "یونیت هیدرولیک");
  num(s2, "فشار مدار هیدرولیک", "bar", 140, 180);
  num(s2, "دمای روغن هیدرولیک", "°C", 25, 60);
  ok(s2, "سطح مخزن روغن در محدوده مجاز");
  ok(s2, "عملکرد پمپ اصلی بدون صدای غیرعادی");
  const s3 = addSec(c1.id, "برق و کنترل");
  num(s3, "ولتاژ ورودی تابلو", "Volt", 370, 410);
  ok(s3, "عملکرد سنسورهای حدی و میکروسوئیچ‌ها");
  ok(s3, "عدم وجود خطای فعال درایو / PLC");

  const c2: Checklist = { id: "cl-robot", name: "چک‌لیست روزانه ربات‌های صنعتی", groupId: G.robot };
  checklists.push(c2); CL.robot = c2.id;
  const r1 = addSec(c2.id, "ایمنی سلول");
  ok(r1, "سلامت فنس‌ها، سوئیچ درب و اسکنر");
  ok(r1, "عملکرد توقف اضطراری ربات");
  ok(r1, "چراغ وضعیت و آژیر سلول");
  const r2 = addSec(c2.id, "مکانیک و نازل");
  ok(r2, "عدم صدای غیرعادی گیربکس‌ها و محورها");
  ok(r2, "سلامت کابل‌دسته (Dress Pack)");
  ok(r2, "تمیزی و سلامت نازل جوشکاری");
  const r3 = addSec(c2.id, "کنترلر");
  num(r3, "دمای داخلی کنترلر", "°C", 15, 55);
  ok(r3, "عدم وجود خطای فعال روی پنل FlexPendant");

  const c3: Checklist = { id: "cl-comp", name: "چک‌لیست روزانه کمپرسورها", groupId: G.comp };
  checklists.push(c3); CL.comp = c3.id;
  const k1 = addSec(c3.id, "ایمنی");
  ok(k1, "عملکرد شیر اطمینان و سوپاپ‌ها");
  ok(k1, "عدم نشتی هوای فشرده از اتصالات");
  ok(k1, "وضعیت حفاظ تسمه و گاردها");
  const k2 = addSec(c3.id, "عملکرد");
  num(k2, "فشار هوای خروجی", "bar", 6.5, 8.5, 1);
  num(k2, "دمای روغن کمپرسور", "°C", 60, 95);
  num(k2, "دمای هوای خروجی", "°C", 70, 105);
  num(k2, "جریان موتور", "A", 40, 75);

  const c4: Checklist = { id: "cl-fork", name: "چک‌لیست روزانه لیفتراک‌ها", groupId: G.fork };
  checklists.push(c4); CL.fork = c4.id;
  const f1 = addSec(c4.id, "ایمنی و فرمان");
  ok(f1, "عملکرد ترمزها و ترمز دستی");
  ok(f1, "سلامت بوق، چراغ‌ها و آینه‌ها");
  ok(f1, "وضعیت شاخک‌ها، زنجیر و دکل");
  ok(f1, "سلامت کمربند و صندلی");
  const f2 = addSec(c4.id, "سیالات و نیروی محرکه");
  ok(f2, "سطح روغن هیدرولیک و واسکازین");
  ok(f2, "سطح آب رادیاتور / عدم نشتی");
  num(f2, "ولتاژ باتری", "Volt", 42, 51, 1);
  num(f2, "فشار باد لاستیک‌ها", "bar", 8, 11, 1);

  const c5: Checklist = { id: "cl-boiler", name: "چک‌لیست روزانه موتورخانه", groupId: G.boiler };
  checklists.push(c5); CL.boiler = c5.id;
  const b1 = addSec(c5.id, "ایمنی دیگ و مشعل");
  ok(b1, "عملکرد شیر اطمینان دیگ");
  ok(b1, "عملکرد پرشرسوئیچ و ترموستات‌ها");
  ok(b1, "پایداری شعله مشعل و عدم دود غیرعادی");
  const b2 = addSec(c5.id, "عملکرد");
  num(b2, "فشار کاری دیگ", "bar", 4, 7, 1);
  num(b2, "دمای آب رفت", "°C", 70, 95);
  ok(b2, "سطح آب منبع و عملکرد فلوتر");

  const c6: Checklist = { id: "cl-elec", name: "چک‌لیست روزانه برق و اتوماسیون", groupId: G.elec };
  checklists.push(c6); CL.elec = c6.id;
  const e1 = addSec(c6.id, "تابلوها و پست برق");
  num(e1, "دمای داخلی تابلو", "°C", 20, 45);
  num(e1, "ولتاژ باس اصلی", "Volt", 380, 410);
  ok(e1, "عدم خطای فعال درایوها و سافت‌استارترها");
  ok(e1, "سلامت ترمینال‌ها و عدم گرم‌شدگی اتصالات");
  const e2 = addSec(c6.id, "سیستم‌های پشتیبان");
  ok(e2, "وضعیت UPS و شارژ باتری‌ها");
  ok(e2, "روشنایی اضطراری و ارتینگ");

  const c7: Checklist = { id: "cl-fac", name: "چک‌لیست روزانه تأسیسات", groupId: G.fac };
  checklists.push(c7); CL.fac = c7.id;
  const t1 = addSec(c7.id, "برودت و تهویه");
  num(t1, "دمای آب chilled", "°C", 5, 12, 1);
  ok(t1, "عملکرد پمپ‌های سیرکولاسیون");
  ok(t1, "عدم نشتی مبرد و روغن");
  const t2 = addSec(c7.id, "عمومی");
  ok(t2, "سلامت فن‌های برج خنک‌کننده");
  ok(t2, "نظافت فیلترها و مسیرهای هوا");
}

const failLocs = [
  { id: "fl-motor", name: "موتور" }, { id: "fl-pump", name: "پمپ" },
  { id: "fl-panel", name: "تابلو برق" }, { id: "fl-sensor", name: "سنسور" },
  { id: "fl-valve", name: "شیرآلات" }, { id: "fl-hyd", name: "یونیت هیدرولیک" },
  { id: "fl-safety", name: "سیستم ایمنی" }, { id: "fl-cool", name: "سیستم خنک‌کاری" },
  { id: "fl-other", name: "سایر" },
];

const shifts = [
  { id: "s1", name: "شیفت ۱", from: "06:00", to: "14:00" },
  { id: "s2", name: "شیفت ۲", from: "14:00", to: "22:00" },
  { id: "s3", name: "شیفت ۳ (شب)", from: "22:00", to: "06:00" },
];

/* کاربران نمایشی — فقط hash رمز (PBKDF2-SHA256) در سورس نگهداری می‌شود.
   رمزهای اولیه در README مستند شده و باید پیش از استقرار تغییر کنند. */
const users: User[] = [
  { id: "u-admin", username: "admin", name: "مدیر سیستم", role: "admin", groupIds: "all", active: true, salt: "803030b2b415c5d8637ff2d4e5007f02", passHash: "c85ef78e419d643d747b584dfd04caa30b0565eac366008aa31b465a1c520e7b" },
  { id: "u-sup", username: "supervisor", name: "سرپرست نت", role: "supervisor", groupIds: "all", active: true, salt: "80987a83ed01dc7517cd7c4996ead9f5", passHash: "d0df5818befc0c187ee8ce03a5f1feb7104039820bbce23d9bbee24587b21047" },
  { id: "u-eng", username: "engineer", name: "مهندس نت", role: "engineer", groupIds: "all", active: true, salt: "36af22749360f89a44a226f6324613d8", passHash: "75db662300bad2a0939b8652b78f07f4010cdd5cb462a1ec0447b61e2f8cbb67" },
  { id: "u-t1", username: "tech1", name: "رضا محمدی", role: "technician", groupIds: [G.press, G.robot], active: true, salt: "3d50e36a60660c0f06f5cfd32d82e42c", passHash: "473b03cefbcfb89e80781bf64fc814559afd0fbe570f3dbda74648234fec98e4" },
  { id: "u-t2", username: "tech2", name: "علی کریمی", role: "technician", groupIds: [G.fork, G.comp], active: true, salt: "4f7f8eb0f7b63aa3e7b70ce28d386c3f", passHash: "1b669e5eb64f6f6f3cd70f976e9516be75eaaad7d213a97cf1f7f7532cb00950" },
  { id: "u-t3", username: "tech3", name: "حسین موسوی", role: "technician", groupIds: [G.elec, G.fac, G.boiler], active: true, salt: "0fdda5114e5869545cbb2ac2664de36a", passHash: "0ad68d05300823866e565092b21e9c136255a39f3c8a3e7300f1f27736e6ede5" },
  { id: "u-view", username: "auditor", name: "ممیز کیفیت", role: "viewer", groupIds: "all", active: true, salt: "553b5a2ed13a7fd8503b49d9b00634aa", passHash: "387bb5e93bef449064b37d72a2c1e7b05ae3347db7cf86661db3a313b811e4b0" },
];

const defaultPerms = () => {
  const all = (v: boolean) => Object.fromEntries(
    ["dashboard", "control", "reports", "equipment", "settings"].flatMap(m =>
      ["view", "create", "edit", "delete", "submit", "export", "print", "approve"].map(a => [`${m}:${a}`, v])));
  const pick = (src: Record<string, boolean>, keys: string[]) => {
    const o = all(false); keys.forEach(k => { o[k] = true; }); return o;
  };
  return {
    admin: all(true),
    supervisor: all(true),
    engineer: pick(all(false), ["dashboard:view", "control:view", "control:create", "control:submit", "control:print", "reports:view", "reports:export", "reports:print", "equipment:view", "equipment:edit", "settings:view"]),
    technician: pick(all(false), ["dashboard:view", "control:view", "control:create", "control:submit", "control:print", "reports:view", "equipment:view"]),
    viewer: pick(all(false), ["dashboard:view", "control:view", "reports:view", "reports:print", "equipment:view"]),
  } as DB["perms"];
};

const DESC_POOL = [
  "نشتی روغن از شیلنگ فشار قوی مشاهده شد",
  "صدای غیرعادی از بلبرینگ‌ها شنیده می‌شود",
  "خطای فعال سنسور ایمنی برطرف نشد",
  "افت فشار مدار در زمان باردهی",
  "ساییدگی محسوس قطعه متحرک",
  "گرم‌شدگی بیش از حد موتور",
  "شل‌بودگی اتصالات ترمینال",
  "خوردگی و زنگ‌زدگی سطحی",
  "کم‌بودن سطح روغن از حد مجاز",
  "عدم عملکرد صحیح شیر برقی",
];

export function seedDB(): DB {
  const rnd = mulberry32(14041404);
  const today = todayKey();
  const tj = todayJ();
  const controls: DailyControl[] = [];
  const opHours: OpHoursRecord[] = [];
  let dcN = 0, opN = 0;

  const techsFor = (gid: string) =>
    users.filter(u => (u.role === "technician" || u.role === "engineer") && (u.groupIds === "all" || (u.groupIds as string[]).includes(gid)));

  const groupItems: Record<string, ChecklistItem[]> = {};
  sections.forEach(s => items.filter(i => i.sectionId === s.id).forEach(i => {
    const cl = checklists.find(c => c.id === s.checklistId)!;
    if (cl.groupId) (groupItems[cl.groupId] ||= []).push(i);
  }));

  // پایه ساعت کارکرد کمپرسورها و لیفتراک‌ها
  const baseHours: Record<string, number> = {};
  equipments.filter(e => e.groupId === G.comp).forEach((e, i) => (baseHours[e.id] = 11200 + i * 1450));
  equipments.filter(e => e.groupId === G.fork).forEach((e, i) => (baseHours[e.id] = 2900 + i * 620));

  const HOURS_DAYS = 21;
  for (let d = HOURS_DAYS - 1; d >= 0; d--) {
    const key = addDays(today, -d);
    for (const e of equipments) {
      if (e.status !== "active") continue;
      const gitems = groupItems[e.groupId] || [];
      if (!gitems.length) continue;
      const techs = techsFor(e.groupId);
      const tech = techs[Math.floor(rnd() * techs.length)] || users[2];
      // پوشش بازدیدها + تنوع واقع‌گرایانه
      const skipToday = d === 0 && rnd() < 0.45;
      if (!skipToday && rnd() < 0.86) {
        const shiftId = rnd() < 0.44 ? "s1" : rnd() < 0.72 ? "s2" : "s3";
        const st = shiftId === "s1" ? 6 : shiftId === "s2" ? 14 : 22;
        const hh = st + 1 + Math.floor(rnd() * 4);
        const mm = Math.floor(rnd() * 60);
        const time = `${String(((hh % 24))).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        const vals: Record<string, ControlItemValue> = {};
        let hasNok = false;
        for (const it of gitems) {
          const nokHit = rnd() < 0.055;
          if (it.type === "oknok") {
            if (nokHit) {
              hasNok = true;
              vals[it.id] = { itemId: it.id, result: "nok", failLocId: failLocs[Math.floor(rnd() * failLocs.length)].id, desc: DESC_POOL[Math.floor(rnd() * DESC_POOL.length)] };
            } else vals[it.id] = { itemId: it.id, result: "ok" };
          } else {
            const span = it.max! - it.min!;
            let v = it.min! + span * (0.15 + rnd() * 0.7);
            const out = rnd() < 0.045;
            if (out) v = rnd() < 0.5 ? it.max! + span * (0.05 + rnd() * 0.15) : it.min! - span * (0.05 + rnd() * 0.15);
            v = Number(v.toFixed(it.precision ?? 0));
            if (out) {
              hasNok = true;
              vals[it.id] = { itemId: it.id, result: "nok", value: v, failLocId: failLocs[Math.floor(rnd() * failLocs.length)].id, desc: DESC_POOL[Math.floor(rnd() * DESC_POOL.length)] };
            } else vals[it.id] = { itemId: it.id, result: "ok", value: v };
          }
        }
        controls.push({
          id: `dc-${++dcN}`, equipmentId: e.id, dateKey: key, shiftId, techId: tech.id,
          status: hasNok ? "nok" : "completed", items: vals,
          opHours: undefined,
          createdAt: `${key} - ${time}`, submittedAt: `${key} - ${time}`,
          startedAt: `${key} - ${String((hh % 24)).padStart(2, "0")}:${String(Math.max(0, mm - 6)).padStart(2, "0")}`,
        });
      }
      // ساعت کارکرد روزانه (فقط لیفتراک و کمپرسور)
      if (baseHours[e.id] !== undefined) {
        baseHours[e.id] += 5.5 + rnd() * 4.5;
        const hrs = Number(baseHours[e.id].toFixed(1));
        const src = rnd() < 0.3 ? "AUTO" : "MANUAL";
        const techH = src === "MANUAL" ? (techs[0] || users[2]) : users[2];
        opHours.push({
          id: `op-${++opN}`, equipmentId: e.id, hours: hrs,
          diff: d === HOURS_DAYS - 1 ? null : Number((5.5 + rnd() * 4.5).toFixed(1)),
          source: src as OpHoursRecord["source"], techId: techH.id,
          dateKey: key, time: "13:4" + Math.floor(rnd() * 9),
        });
      }
    }
  }

  // پیش‌نویس‌های امروز (ماندگار در IndexedDB/Local)
  const pressItems = groupItems[G.press] || [];
  const forkItems = groupItems[G.fork] || [];
  const drafts: Draft[] = [
    {
      id: "draft-1", equipmentId: "eq-p1200", dateKey: today, shiftId: "s1", techId: "u-t1",
      items: Object.fromEntries(pressItems.slice(0, 4).map((i, x) => [i.id, { itemId: i.id, result: x === 2 ? "nok" : "ok", failLocId: x === 2 ? "fl-hyd" : null, desc: x === 2 ? "نشتی جزئی از شیلنگ برگشت مخزن" : "" }])),
      startedAt: `${today} - 07:12`, updatedAt: `${today} - 07:25`,
    },
    {
      id: "draft-2", equipmentId: "eq-f02", dateKey: today, shiftId: "s1", techId: "u-t2",
      items: Object.fromEntries(forkItems.slice(0, 3).map(i => [i.id, { itemId: i.id, result: "ok" as const }])),
      opHours: Number((baseHours["eq-f02"] + 4.2).toFixed(1)),
      startedAt: `${today} - 08:02`, updatedAt: `${today} - 08:10`,
    },
  ];

  const plc: Record<string, PlcConfig> = {};
  equipments.filter(e => e.groupId === G.comp || e.groupId === G.fork).forEach((e, i) => {
    plc[e.id] = {
      equipmentId: e.id,
      protocol: e.groupId === G.comp ? "MODBUS-TCP" : "OPC-UA",
      ip: `192.168.1.${40 + i}`, port: e.groupId === G.comp ? 502 : 4840,
      slaveId: 1 + i, register: e.groupId === G.comp ? "40001" : "ns=2;s=Hours",
      polling: 1000, timeout: 3000, retries: 3,
      status: i % 3 === 2 ? "disconnected" : "connected",
      lastRead: i % 3 === 2 ? undefined : `${today} - 13:40`,
    };
  });

  const logs: ActivityLog[] = [];
  const logSeed: [string, ActivityLog["action"], string, string][] = [
    ["u-admin", "LOGIN", "Users", "ورود موفق به سامانه"],
    ["u-t2", "INSERT", "DailyControls", "ثبت کنترل روزانه لیفتراک Forklift-02"],
    ["u-t1", "INSERT", "DailyControls", "ثبت کنترل روزانه پرس ۱۲۰۰ تن"],
    ["u-sup", "UPDATE", "EquipmentGroups", "بروزرسانی شرح گروه کمپرسورها"],
    ["u-eng", "EXPORT", "Reports", "خروجی Excel گزارش انحرافات"],
    ["u-t2", "SYNC", "SyncQueue", "همگام‌سازی ۳ رکورد آفلاین"],
    ["u-admin", "UPDATE", "BrandingSettings", "تغییر متن خوش‌آمدگویی صفحه ورود"],
    ["u-t3", "INSERT", "OperatingHours", "ثبت ساعت کارکرد کمپرسور CMP-01"],
    ["u-sup", "CANCEL", "DailyControls", "ابطال فرم DC-1042 با ذکر دلیل"],
    ["u-admin", "BACKUP", "Backups", "پشتیبان‌گیری خودکار روزانه"],
  ];
  logSeed.forEach(([uid, action, entity, detail], i) => {
    const u = users.find(x => x.id === uid)!;
    logs.push({
      id: `log-${i}`, userId: uid, userName: u.name, action, entity, detail,
      dateKey: addDays(today, -(i % 4)), time: `${8 + i}:1${i % 10}`,
      ip: `192.168.1.${20 + i}`,
    });
  });

  return {
    v: SEED_V,
    groups, equipments, checklists, sections, items,
    controls, drafts, opHours, failLocs, shifts, users,
    logs, sync: [], branding: {
      logoText: "NIPCO",
      title: "سامانه کنترل روزانه تجهیزات",
      subtitle: "NIPCO Daily Equipment Control System",
      welcome: "به سامانه جامع کنترل و بازدید روزانه تجهیزات خوش آمدید",
      footer: "کلیه حقوق این سامانه برای شرکت NIPCO محفوظ است",
      version: "2.4.1",
      primary: "#f5a623",
      radius: 10,
    },
    layouts: {}, savedFilters: [], plc,
    perms: defaultPerms(),
    yearAccess: { [String(tj.jy)]: "full", [String(tj.jy - 1)]: "readonly" },
    archivedYears: [],
    theme: "industrial",
  };
}
export { CL as SEED_CL, jKey as _jKey };

/* ── مدیریت سامانه (بندهای ۵۱ تا ۵۵ سند طراحی) ─────────────────────
   هاب تنظیمات دسته‌بندی‌شده، Master Data با الگوی واحد، Audit خوانا و سلامت سامانه. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, Confirm, Field, Select, Toggle } from "../../components/ui";
import {
  DataTable, Drawer, Empty, Gauge, KpiCard, PageHeader, Panel, Toolbar, type Column,
} from "../../components/ds";
import { useDB, mutate, toast, uid, userById } from "../../lib/store";
import { useEam, mutateEam } from "../../lib/eam-store";
import { CAUSE_GROUP_FA, type Cause, type Team } from "../../lib/eam-types";
import { fa } from "../../lib/jalali";
import type { ActivityLog, User } from "../../lib/types";
import type { NavFn, NavParams } from "./nav";

const SECTIONS = [
  { id: "org", label: "ساختار سازمان", icon: "layers", desc: "تیم‌های نت، شیفت‌ها و اعضا", tone: "acc" },
  { id: "assets", label: "تجهیزات و مکان", icon: "factory", desc: "گروه، سالن، خط و درخت دارایی", tone: "info" },
  { id: "users", label: "کاربران و نقش‌ها", icon: "users", desc: "دسترسی، نقش و وضعیت حساب", tone: "ok" },
  { id: "master", label: "داده‌های پایه", icon: "database", desc: "علل خرابی، دسته مدارک و قطعات", tone: "warn" },
  { id: "workflow", label: "جریان کار و چرخه", icon: "activity", desc: "مراحل EM، SLA و قواعد PM", tone: "acc" },
  { id: "notify", label: "اعلان‌ها", icon: "bell", desc: "کانال، آستانه و مخاطبان", tone: "info" },
  { id: "security", label: "امنیت", icon: "shield", desc: "سیاست رمز، نشست و ورود", tone: "nok" },
  { id: "audit", label: "ردگیری و Audit", icon: "history", desc: "تاریخ رخدادها با شرح خوانا", tone: "mut" },
  { id: "system", label: "سامانه و سلامت", icon: "cog", desc: "پشتیبان‌گیری، نسخه و سلامت", tone: "ok" },
];

export default function Admin({ nav, params }: { nav: NavFn; params: NavParams }) {
  const [sec, setSec] = useState(String(params.sec || "hub"));
  const db = useDB();
  const eam = useEam();

  return (
    <div>
      <PageHeader title="مدیریت سامانه" icon="cog"
        breadcrumb={["سامانه نت", "مدیریت", SECTIONS.find(s => s.id === sec)?.label || "فهرست بخش‌ها"]}
        subtitle="تنظیمات دسته‌بندی‌شده برای مدیر سیستم و مدیر نت"
        actions={sec !== "hub" ? <Btn kind="ghost" onClick={() => setSec("hub")}><Icon name="grid" size={16} />فهرست بخش‌ها</Btn> : undefined} />

      {sec === "hub" && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {SECTIONS.map(s => (
            <button key={s.id} onClick={() => setSec(s.id)} className="card card-h p-4 flex items-start gap-3 text-right">
              <span className="w-11 h-11 rounded-xl bg-panel2 border border-line flex items-center justify-center text-acc shrink-0"><Icon name={s.icon} size={21} /></span>
              <span className="min-w-0">
                <span className="block font-bold text-sm">{s.label}</span>
                <span className="block text-[11px] text-mut mt-1 leading-5">{s.desc}</span>
              </span>
              <Icon name="back" size={16} className="text-mut mt-3 mr-auto shrink-0" />
            </button>
          ))}
        </div>
      )}

      {sec === "org" && <Teams />}
      {sec === "users" && <Users />}
      {sec === "master" && <Master />}
      {sec === "workflow" && <Workflow />}
      {sec === "notify" && <Notify />}
      {sec === "security" && <Security />}
      {sec === "audit" && <Audit />}
      {sec === "system" && <SystemHealth />}
      {sec === "assets" && (
        <Panel title="تجهیزات، گروه‌ها و ساختار مکانی" icon="factory">
          <p className="text-xs text-mut leading-6 mb-3">
            ساختار دارایی به‌صورت خط تولید ← تجهیز ← قطعه در صفحه تجهیزات مدیریت می‌شود.
            گروه‌بندی و چک‌لیست‌ها در صفحه «تجهیزات و گروه‌ها» قابل ویرایش است.
          </p>
          <div className="grid sm:grid-cols-3 gap-3 mb-3">
            <KpiCard dense title="گروه تجهیزات" value={fa(db.groups.length)} icon="layers" tone="acc" />
            <KpiCard dense title="تجهیزات" value={fa(db.equipments.length)} icon="factory" tone="info" />
            <KpiCard dense title="گره‌های درخت دارایی" value={fa(eam.assets.length)} icon="tree" tone="ok" />
          </div>
          <div className="flex gap-2">
            <Btn kind="primary" onClick={() => nav("manage")}><Icon name="layers" size={15} />مدیریت تجهیزات و گروه‌ها</Btn>
            <Btn kind="soft" onClick={() => nav("assets", { view: "tree" })}><Icon name="tree" size={15} />درخت دارایی</Btn>
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ── تیم‌های نت ─────────────────────────────────────────────────── */
function Teams() {
  const db = useDB();
  const eam = useEam();
  const [open, setOpen] = useState<Team | null>(null);
  const [name, setName] = useState("");
  const [shiftId, setShiftId] = useState(db.shifts[0]?.id || "");
  const [members, setMembers] = useState<string[]>([]);

  const edit = (t: Team | null) => {
    setOpen(t);
    setName(t?.name || "");
    setShiftId(t?.shiftId || db.shifts[0]?.id || "");
    setMembers(t?.memberIds || []);
  };

  const save = () => {
    if (name.trim().length < 2) { toast("نام تیم را وارد کنید", "err"); return; }
    mutateEam(d => {
      if (open && open.id) {
        const t = d.teams.find(x => x.id === open.id);
        if (t) { t.name = name; t.shiftId = shiftId; t.memberIds = members; }
      } else {
        d.teams.push({ id: uid(), name, shiftId, memberIds: members });
      }
    }, { action: open?.id ? "UPDATE" : "INSERT", entity: "Team", detail: `تیم نت «${name}»` });
    toast("تیم ذخیره شد", "ok");
    setOpen(null);
  };

  return (
    <div className="space-y-4">
      <Panel title="تیم‌های نگهداری و تعمیرات" icon="users"
        actions={<Btn size="sm" kind="primary" onClick={() => edit({ id: "", name: "", memberIds: [], shiftId: db.shifts[0]?.id || "" })}><Icon name="plus" size={14} />تیم جدید</Btn>}>
        <div className="grid md:grid-cols-2 gap-3">
          {eam.teams.map(t => {
            const shift = db.shifts.find(s => s.id === t.shiftId);
            return (
              <div key={t.id} className="rounded-xl border border-line p-3.5">
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="font-bold text-sm">{t.name}</span>
                  <Badge tone="info">{shift?.name}</Badge>
                  <Btn size="sm" kind="ghost" className="mr-auto" onClick={() => edit(t)}><Icon name="edit" size={14} /></Btn>
                </div>
                <div className="text-[11px] text-mut tabnums mb-2" dir="ltr">{shift?.from} - {shift?.to}</div>
                <div className="flex flex-wrap gap-1.5">
                  {t.memberIds.map(m => <Badge key={m} tone="mut"><Icon name="user" size={10} />{userById(db, m)?.name}</Badge>)}
                  {t.memberIds.length === 0 && <span className="text-[11px] text-mut">عضوی ثبت نشده است</span>}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="شیفت‌های کاری" icon="clock">
        <div className="grid sm:grid-cols-3 gap-3">
          {db.shifts.map(s => (
            <div key={s.id} className="rounded-xl border border-line p-3">
              <div className="font-bold text-sm">{s.name}</div>
              <div className="text-xs text-mut tabnums mt-1" dir="ltr">{s.from} — {s.to}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.id ? "ویرایش تیم" : "تیم جدید"}
        footer={<><Btn kind="primary" onClick={save}><Icon name="save" size={15} />ذخیره</Btn><Btn kind="ghost" onClick={() => setOpen(null)}>انصراف</Btn></>}>
        <div className="space-y-3">
          <Field label="نام تیم" req><input className="inp" value={name} onChange={e => setName(e.target.value)} /></Field>
          <Field label="شیفت"><Select value={shiftId} onChange={setShiftId} options={db.shifts.map(s => ({ value: s.id, label: `${s.name} (${s.from}-${s.to})` }))} /></Field>
          <Field label="اعضا" hint="نفرات دارای نقش تکنسین یا کارشناس">
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {db.users.filter(u => ["technician", "engineer", "supervisor"].includes(u.role)).map(u => (
                <label key={u.id} className="flex items-center gap-2.5 p-2 rounded-lg border border-line cursor-pointer">
                  <input type="checkbox" checked={members.includes(u.id)}
                    onChange={e => setMembers(m => e.target.checked ? [...m, u.id] : m.filter(x => x !== u.id))} />
                  <span className="text-xs">{u.name}</span>
                  <Badge tone="mut" className="mr-auto">{u.role === "technician" ? "تکنسین" : u.role === "engineer" ? "کارشناس" : "سرپرست"}</Badge>
                </label>
              ))}
            </div>
          </Field>
        </div>
      </Drawer>
    </div>
  );
}

/* ── کاربران ────────────────────────────────────────────────────── */
function Users() {
  const db = useDB();
  const [q, setQ] = useState("");
  const rows = db.users.filter(u => !q || `${u.name} ${u.username}`.toLowerCase().includes(q.toLowerCase()));
  const cols: Column<User>[] = [
    { key: "name", label: "نام", sortValue: r => r.name, render: r => <span className="font-bold text-[13px]">{r.name}</span> },
    { key: "un", label: "نام کاربری", render: r => <span className="text-xs tabnums" dir="ltr">{r.username}</span> },
    { key: "role", label: "نقش", sortValue: r => r.role, render: r => <Badge tone={r.role === "admin" ? "nok" : r.role === "supervisor" ? "warn" : "info"}>
      {{ admin: "مدیر سیستم", supervisor: "سرپرست نت", engineer: "کارشناس نت", technician: "تکنسین", viewer: "ممیز" }[r.role]}</Badge> },
    { key: "st", label: "وضعیت", sortValue: r => String(r.active), render: r => <Badge tone={r.active ? "ok" : "mut"}>{r.active ? "فعال" : "غیرفعال"}</Badge> },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard dense title="کاربران" value={fa(db.users.length)} icon="users" tone="acc" />
        <KpiCard dense title="فعال" value={fa(db.users.filter(u => u.active).length)} icon="check" tone="ok" />
        <KpiCard dense title="تکنسین" value={fa(db.users.filter(u => u.role === "technician").length)} icon="wrench" tone="info" />
        <KpiCard dense title="مدیر سیستم" value={fa(db.users.filter(u => u.role === "admin").length)} icon="shield" tone="nok" />
      </div>
      <Panel pad={false} className="p-3">
        <Toolbar search={q} onSearch={setQ} placeholder="جست‌وجوی کاربر…" />
        <DataTable columns={cols} rows={rows} pageSize={10}
          rowActions={r => (
            <Btn size="sm" kind="ghost" onClick={() => {
              mutate(d => { const u = d.users.find(x => x.id === r.id); if (u) u.active = !u.active; },
                { action: "UPDATE", entity: "User", detail: `تغییر وضعیت کاربر ${r.name}` });
              toast("وضعیت کاربر تغییر کرد", "ok");
            }}><Icon name={r.active ? "lock" : "unlock"} size={14} />{r.active ? "غیرفعال" : "فعال"}</Btn>
          )} />
      </Panel>
    </div>
  );
}

/* ── داده‌های پایه ──────────────────────────────────────────────── */
function Master() {
  const eam = useEam();
  const [name, setName] = useState("");
  const [group, setGroup] = useState<Cause["group"]>("mechanical");
  const [del, setDel] = useState<Cause | null>(null);

  const cols: Column<Cause>[] = [
    { key: "n", label: "علت خرابی", sortValue: r => r.name, render: r => <span className="text-[13px] font-bold">{r.name}</span> },
    { key: "g", label: "دسته", sortValue: r => r.group, render: r => <Badge tone="mut">{CAUSE_GROUP_FA[r.group]}</Badge> },
    { key: "c", label: "تعداد رخداد", sortValue: r => eam.failures.filter(f => f.causeId === r.id).length,
      render: r => <span className="tabnums text-xs">{fa(eam.failures.filter(f => f.causeId === r.id).length)}</span> },
  ];

  return (
    <div className="space-y-4">
      <Panel title="علل ریشه‌ای خرابی" icon="database">
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <div className="flex-1 min-w-[200px]"><label className="lbl">عنوان علت</label>
            <input className="inp" value={name} onChange={e => setName(e.target.value)} placeholder="مثال: خستگی بلبرینگ" /></div>
          <div className="w-44"><label className="lbl">دسته</label>
            <Select value={group} onChange={v => setGroup(v as Cause["group"])}
              options={Object.entries(CAUSE_GROUP_FA).map(([value, label]) => ({ value, label }))} /></div>
          <Btn kind="primary" onClick={() => {
            if (name.trim().length < 2) { toast("عنوان علت را وارد کنید", "err"); return; }
            mutateEam(d => { d.causes.push({ id: uid(), name, group }); },
              { action: "INSERT", entity: "Cause", detail: `افزودن علت «${name}»` });
            toast("علت خرابی افزوده شد", "ok"); setName("");
          }}><Icon name="plus" size={15} />افزودن</Btn>
        </div>
        <DataTable columns={cols} rows={eam.causes} pageSize={8}
          rowActions={r => <Btn size="sm" kind="ghost" onClick={() => setDel(r)}><Icon name="trash" size={14} /></Btn>} />
      </Panel>

      <Confirm open={!!del} onClose={() => setDel(null)} danger title="حذف علت خرابی"
        text={`علت «${del?.name}» حذف شود؟ رکوردهای گذشته بدون علت نمایش داده می‌شوند.`}
        onYes={() => {
          if (del) mutateEam(d => { d.causes = d.causes.filter(c => c.id !== del.id); },
            { action: "DELETE", entity: "Cause", detail: `حذف علت «${del.name}»` });
          toast("حذف شد", "ok"); setDel(null);
        }} />
    </div>
  );
}

/* ── جریان کار و چرخه ──────────────────────────────────────────── */
const SLA_LABEL: Record<string, string> = { critical: "بحرانی", urgent: "فوری", high: "بالا", normal: "عادی", low: "پایین" };

function Workflow() {
  const [sla, setSla] = useState({ critical: 4, urgent: 8, high: 24, normal: 48, low: 96 });
  const [autoWo, setAutoWo] = useState(true);
  const [needApprove, setNeedApprove] = useState(true);
  const [tol, setTol] = useState(3);
  return (
    <div className="space-y-4">
      <Panel title="مهلت پاسخ (SLA) بر پایه اولویت" icon="clock">
        <div className="grid sm:grid-cols-5 gap-3">
          {Object.entries(sla).map(([k, v]) => (
            <Field key={k} label={SLA_LABEL[k] || k}>
              <input className="inp tabnums" type="number" min={1} value={v}
                onChange={e => setSla(s => ({ ...s, [k]: Number(e.target.value) }))} />
            </Field>
          ))}
        </div>
        <p className="text-[11px] text-mut mt-2">واحد: ساعت. با نقض مهلت، درخواست در گزارش «نقض SLA» و اعلان سرپرست ظاهر می‌شود.</p>
      </Panel>
      <Panel title="قواعد چرخه PM" icon="calendar">
        <div className="space-y-3">
          <Toggle checked={autoWo} onChange={setAutoWo} label="صدور خودکار دستورکار در تاریخ سررسید PM" />
          <Toggle checked={needApprove} onChange={setNeedApprove} label="نیاز به تأیید سرپرست پیش از بستن دستورکار" />
          <Field label="تلورانس مجاز سررسید (روز)"><input className="inp tabnums !w-32" type="number" min={0} value={tol} onChange={e => setTol(Number(e.target.value))} /></Field>
        </div>
      </Panel>
      <Btn kind="primary" onClick={() => toast("قواعد جریان کار ذخیره شد", "ok")}><Icon name="save" size={15} />ذخیره قواعد</Btn>
    </div>
  );
}

/* ── اعلان‌ها ──────────────────────────────────────────────────── */
function Notify() {
  const [ch, setCh] = useState({ inapp: true, sms: false, email: true });
  const [th, setTh] = useState({ pmBefore: 3, slaPct: 75, stockMin: true, critical: true });
  return (
    <div className="space-y-4">
      <Panel title="کانال‌های اعلان" icon="bell">
        <div className="space-y-3">
          <Toggle checked={ch.inapp} onChange={v => setCh(c => ({ ...c, inapp: v }))} label="اعلان درون‌برنامه‌ای" />
          <Toggle checked={ch.email} onChange={v => setCh(c => ({ ...c, email: v }))} label="ایمیل" />
          <Toggle checked={ch.sms} onChange={v => setCh(c => ({ ...c, sms: v }))} label="پیامک (نیازمند سرویس پیام‌رسان)" />
        </div>
      </Panel>
      <Panel title="آستانه‌های هشدار" icon="alert">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="اعلان پیش از سررسید PM (روز)"><input className="inp tabnums" type="number" min={0} value={th.pmBefore} onChange={e => setTh(t => ({ ...t, pmBefore: Number(e.target.value) }))} /></Field>
          <Field label="هشدار مصرف SLA (درصد)"><input className="inp tabnums" type="number" min={10} max={100} value={th.slaPct} onChange={e => setTh(t => ({ ...t, slaPct: Number(e.target.value) }))} /></Field>
        </div>
        <div className="space-y-3 mt-3">
          <Toggle checked={th.stockMin} onChange={v => setTh(t => ({ ...t, stockMin: v }))} label="اعلان رسیدن موجودی قطعه به حد سفارش" />
          <Toggle checked={th.critical} onChange={v => setTh(t => ({ ...t, critical: v }))} label="اعلان فوری خرابی تجهیز بحرانی" />
        </div>
      </Panel>
      <Btn kind="primary" onClick={() => toast("تنظیمات اعلان ذخیره شد", "ok")}><Icon name="save" size={15} />ذخیره</Btn>
    </div>
  );
}

/* ── امنیت ─────────────────────────────────────────────────────── */
function Security() {
  const db = useDB();
  const [pol, setPol] = useState({ minLen: 8, complex: true, expire: 90, sessionMin: 60, lockAfter: 5, twoFa: false });
  const loginLogs = db.logs.filter(l => l.entity === "Auth").slice(-8).reverse();
  return (
    <div className="space-y-4">
      <Panel title="سیاست رمز عبور" icon="shield">
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="حداقل طول"><input className="inp tabnums" type="number" min={4} value={pol.minLen} onChange={e => setPol(p => ({ ...p, minLen: Number(e.target.value) }))} /></Field>
          <Field label="انقضا (روز)"><input className="inp tabnums" type="number" min={0} value={pol.expire} onChange={e => setPol(p => ({ ...p, expire: Number(e.target.value) }))} /></Field>
          <Field label="قفل پس از تلاش ناموفق"><input className="inp tabnums" type="number" min={1} value={pol.lockAfter} onChange={e => setPol(p => ({ ...p, lockAfter: Number(e.target.value) }))} /></Field>
        </div>
        <div className="space-y-3 mt-3">
          <Toggle checked={pol.complex} onChange={v => setPol(p => ({ ...p, complex: v }))} label="الزام حروف، عدد و کاراکتر ویژه" />
          <Toggle checked={pol.twoFa} onChange={v => setPol(p => ({ ...p, twoFa: v }))} label="ورود دو مرحله‌ای برای نقش مدیر سیستم" />
        </div>
      </Panel>
      <Panel title="نشست‌ها" icon="clock">
        <Field label="مدت اعتبار نشست (دقیقه)"><input className="inp tabnums !w-40" type="number" min={5} value={pol.sessionMin} onChange={e => setPol(p => ({ ...p, sessionMin: Number(e.target.value) }))} /></Field>
      </Panel>
      <Panel title="رخدادهای ورود" icon="history">
        {loginLogs.length === 0 ? <Empty title="رخداد ورودی ثبت نشده" icon="history" /> : (
          <div className="space-y-2">
            {loginLogs.map(l => (
              <div key={l.id} className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-line text-xs">
                <Icon name="user" size={13} className="text-mut" />
                <span className="flex-1 truncate">{l.detail}</span>
                <span className="tabnums text-mut">{fa(l.dateKey)} — {l.time}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Btn kind="primary" onClick={() => toast("سیاست‌های امنیتی ذخیره شد", "ok")}><Icon name="save" size={15} />ذخیره</Btn>
    </div>
  );
}

/* ── Audit خوانا ───────────────────────────────────────────────── */
function Audit() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const rows = useMemo(() => [...db.logs].reverse().filter(l =>
    (!q || `${l.detail} ${l.entity}`.toLowerCase().includes(q.toLowerCase())) && (!action || l.action === action)
  ), [db.logs, q, action]);

  const ACTION_FA: Record<string, string> = { INSERT: "ایجاد", UPDATE: "ویرایش", DELETE: "حذف", LOGIN: "ورود", LOGOUT: "خروج", PRINT: "چاپ", EXPORT: "خروجی" };
  const cols: Column<ActivityLog>[] = [
    { key: "a", label: "رخداد", sortValue: r => r.action, render: r => (
      <Badge tone={r.action === "DELETE" ? "nok" : r.action === "INSERT" ? "ok" : r.action === "UPDATE" ? "info" : "mut"}>
        {ACTION_FA[r.action] || r.action}
      </Badge>
    ) },
    { key: "d", label: "شرح", sortValue: r => r.detail, render: r => <span className="text-xs">{r.detail}</span> },
    { key: "e", label: "موجودیت", sortValue: r => r.entity, render: r => <span className="text-[11px] text-mut">{r.entity}</span>, hideMobile: true },
    { key: "u", label: "کاربر", render: r => <span className="text-xs">{userById(db, r.userId)?.name || "—"}</span> },
    { key: "t", label: "زمان", sortValue: r => `${r.dateKey} ${r.time}`, render: r => <span className="tabnums text-[11px] text-mut">{fa(r.dateKey)} — {r.time}</span> },
  ];

  return (
    <Panel pad={false} className="p-3">
      <Toolbar search={q} onSearch={setQ} placeholder="جست‌وجو در شرح رخداد…">
        <Select value={action} onChange={setAction} placeholder="همه رخدادها" className="!w-40"
          options={Object.entries(ACTION_FA).map(([value, label]) => ({ value, label }))} />
      </Toolbar>
      <DataTable columns={cols} rows={rows} pageSize={14} dense emptyTitle="رخدادی ثبت نشده است" />
    </Panel>
  );
}

/* ── سلامت سامانه ──────────────────────────────────────────────── */
function SystemHealth() {
  const db = useDB();
  const eam = useEam();
  const pending = db.sync.filter(s => s.status !== "synced").length;
  const size = useMemo(() => Math.round(JSON.stringify(db).length / 1024), [db]);
  const health = Math.max(40, 100 - pending * 3 - (size > 4096 ? 10 : 0));
  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="سلامت کلی" icon="activity">
          <div className="flex justify-center"><Gauge value={health} label="System Health" /></div>
        </Panel>
        <Panel title="شاخص‌های فنی" icon="database" className="lg:col-span-2">
          <div className="grid sm:grid-cols-2 gap-3">
            <KpiCard dense title="حجم داده محلی" value={fa(size)} unit="کیلوبایت" icon="database" tone="acc" />
            <KpiCard dense title="صف همگام‌سازی" value={fa(pending)} icon="sync" tone={pending ? "warn" : "ok"} />
            <KpiCard dense title="رکورد رخداد" value={fa(db.logs.length)} icon="history" tone="info" />
            <KpiCard dense title="دستورکار" value={fa(eam.wos.length)} icon="list" tone="ok" />
          </div>
        </Panel>
      </div>
      <Panel title="پشتیبان‌گیری و بازیابی" icon="save">
        <p className="text-xs text-mut leading-6 mb-3">
          خروجی پشتیبان شامل تجهیزات، چک‌لیست‌ها، کنترل‌های روزانه و داده‌های نگهداری است.
          توصیه می‌شود پیش از هر تغییر ساختاری، نسخه پشتیبان تهیه شود.
        </p>
        <div className="flex flex-wrap gap-2">
          <Btn kind="primary" onClick={() => {
            const blob = new Blob([JSON.stringify({ db, eam }, null, 2)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `nipco-backup-${Date.now()}.json`;
            a.click(); URL.revokeObjectURL(a.href);
            toast("نسخه پشتیبان دانلود شد", "ok");
          }}><Icon name="download" size={15} />دانلود پشتیبان</Btn>
          <Btn kind="soft" onClick={() => toast("بازیابی از فایل در نسخه سرور فعال می‌شود", "info")}><Icon name="upload" size={15} />بازیابی</Btn>
        </div>
      </Panel>
      <Panel title="نسخه و اطلاعات سامانه" icon="info">
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-line p-2.5"><div className="text-[10.5px] text-mut">نسخه</div><div className="font-bold tabnums" dir="ltr">v{db.branding.version}</div></div>
          <div className="rounded-lg border border-line p-2.5"><div className="text-[10.5px] text-mut">تم فعال</div><div className="font-bold">{db.theme}</div></div>
          <div className="rounded-lg border border-line p-2.5"><div className="text-[10.5px] text-mut">پایگاه داده</div><div className="font-bold">LocalStorage + Supabase Sync</div></div>
        </div>
      </Panel>
    </div>
  );
}

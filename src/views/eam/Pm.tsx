/* ── ماژول نگهداری پیشگیرانه PM (بندهای ۲۱ تا ۲۵ سند طراحی) ───────
   فهرست + تقویم ماه/هفته/روز/لیست + کارت + ویزارد ساخت سیکل. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, Field, JDatePicker, Seg, Select, Toggle } from "../../components/ui";
import {
  DataTable, Drawer, Empty, KpiCard, PageHeader, Panel, PmBadge, Steps, Toolbar, type Column,
} from "../../components/ds";
import { useDB, eqById, userById, toast, uid } from "../../lib/store";
import { useEam, mutateEam, setPmStatus, issueWorkOrder, partById } from "../../lib/eam-store";
import { PM_STATUS_FA, type CycleTrigger, type PmStatus, type PmTask } from "../../lib/eam-types";
import {
  J_MONTHS, J_WEEK_SHORT, addDays, dateTitle, fa, jKey, monthLen, parseKey, todayKey, weekIndex, weekdayFull,
} from "../../lib/jalali";
import type { NavFn, NavParams } from "./nav";

const TRIGGER_KINDS = [
  { value: "hours", label: "ساعت کارکرد" },
  { value: "days", label: "روز تقویمی" },
  { value: "months", label: "ماه تقویمی" },
  { value: "counter", label: "شمارنده تولید" },
  { value: "condition", label: "پایش وضعیت" },
];

export default function Pm({ nav, params }: { nav: NavFn; params: NavParams }) {
  const db = useDB();
  const eam = useEam();
  const [view, setView] = useState(String(params.view || "list"));
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(String(params.status || ""));
  const [tech, setTech] = useState("");
  const [open, setOpen] = useState<string>(String(params.open || ""));
  const [wizard, setWizard] = useState(Boolean(params.create));

  const rows = eam.pms.filter(p => {
    const eq = eqById(db, p.eqId);
    const text = `${p.title} ${p.code} ${eq?.name || ""}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase())) && (!status || p.status === status) && (!tech || p.techId === tech);
  });

  const counts = {
    all: eam.pms.length,
    due: eam.pms.filter(p => p.status === "due").length,
    overdue: eam.pms.filter(p => p.status === "overdue").length,
    inprogress: eam.pms.filter(p => p.status === "inprogress").length,
    done: eam.pms.filter(p => p.status === "done").length,
  };

  const cols: Column<PmTask>[] = [
    { key: "title", label: "برنامه", sortValue: r => r.title, render: r => (
      <span className="min-w-0">
        <span className="block font-bold text-[13px] truncate">{r.title}</span>
        <span className="block text-[10.5px] text-mut tabnums" dir="ltr">{r.code}</span>
      </span>
    ) },
    { key: "eq", label: "تجهیز", sortValue: r => eqById(db, r.eqId)?.name || "", render: r => <span className="text-xs text-mut">{eqById(db, r.eqId)?.name}</span> },
    { key: "due", label: "سررسید", sortValue: r => r.dueKey, render: r => <span className="tabnums text-xs">{fa(r.dueKey)}</span> },
    { key: "status", label: "وضعیت", sortValue: r => r.status, render: r => <PmBadge value={r.status} /> },
    { key: "tech", label: "تکنسین", sortValue: r => r.techId || "", render: r => <span className="text-xs">{r.techId ? userById(db, r.techId)?.name : <span className="text-nok">تخصیص نیافته</span>}</span> },
    { key: "est", label: "برآورد", sortValue: r => r.estHours, render: r => <span className="tabnums text-xs">{fa(r.estHours)} ساعت</span>, hideMobile: true },
    { key: "cycle", label: "سیکل", render: r => <span className="text-[11px] text-mut">{r.cycle.triggers.map(t => t.label).join(r.cycle.op === "OR" ? " یا " : " و ")}</span>, hideMobile: true },
  ];

  const pm = eam.pms.find(p => p.id === open);

  return (
    <div>
      <PageHeader title="نگهداری پیشگیرانه (PM)" icon="calendar"
        breadcrumb={["سامانه نت", "PM"]}
        subtitle="برنامه‌ریزی، تقویم و سیکل‌های نگهداری پیشگیرانه"
        actions={<>
          <Seg options={[{ id: "list", label: "فهرست" }, { id: "cards", label: "کارت" }, { id: "calendar", label: "تقویم" }]} value={view} onChange={setView} />
          <Btn kind="primary" onClick={() => setWizard(true)}><Icon name="plus" size={16} />سیکل جدید</Btn>
        </>} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <KpiCard dense title="کل برنامه‌ها" value={fa(counts.all)} icon="calendar" tone="acc" onClick={() => setStatus("")} />
        <KpiCard dense title="سررسید" value={fa(counts.due)} icon="clock" tone="warn" onClick={() => setStatus("due")} />
        <KpiCard dense title="عقب‌افتاده" value={fa(counts.overdue)} icon="alert" tone="nok" onClick={() => setStatus("overdue")} />
        <KpiCard dense title="در حال اجرا" value={fa(counts.inprogress)} icon="wrench" tone="info" onClick={() => setStatus("inprogress")} />
        <KpiCard dense title="انجام‌شده" value={fa(counts.done)} icon="check" tone="ok" onClick={() => setStatus("done")} />
      </div>

      <Toolbar search={q} onSearch={setQ} placeholder="جست‌وجوی برنامه، کد یا تجهیز…">
        <Select value={status} onChange={setStatus} placeholder="همه وضعیت‌ها" className="!w-40"
          options={Object.entries(PM_STATUS_FA).map(([value, label]) => ({ value, label }))} />
        <Select value={tech} onChange={setTech} placeholder="همه تکنسین‌ها" className="!w-40"
          options={db.users.filter(u => u.role === "technician" || u.role === "engineer").map(u => ({ value: u.id, label: u.name }))} />
      </Toolbar>

      {view === "list" && (
        <Panel pad={false} className="p-3">
          <DataTable columns={cols} rows={rows} pageSize={12} onRow={r => setOpen(r.id)}
            emptyTitle="برنامه PM با این فیلترها یافت نشد"
            rowActions={r => (
              <div className="flex gap-1">
                <Btn size="sm" kind="ghost" onClick={() => setOpen(r.id)}><Icon name="eye" size={14} /></Btn>
                <Btn size="sm" kind="ghost" onClick={() => { const w = issueWorkOrder(r); toast(`دستورکار ${w.code} صادر شد`, "ok"); nav("wo", { id: w.id }); }}><Icon name="list" size={14} /></Btn>
              </div>
            )} />
        </Panel>
      )}

      {view === "cards" && (
        rows.length === 0 ? <Empty title="برنامه‌ای یافت نشد" /> : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {rows.map(p => <PmCard key={p.id} pm={p} onOpen={() => setOpen(p.id)} />)}
          </div>
        )
      )}

      {view === "calendar" && <PmCalendar rows={rows} onOpen={setOpen} initial={String(params.date || todayKey())} />}

      <Drawer open={!!pm} onClose={() => setOpen("")} width="lg"
        title={pm?.title || ""} subtitle={pm ? `${pm.code} — ${eqById(db, pm.eqId)?.name}` : ""}
        footer={pm ? <>
          <Btn kind="primary" onClick={() => { const w = issueWorkOrder(pm); toast(`دستورکار ${w.code} صادر شد`, "ok"); setOpen(""); nav("wo", { id: w.id }); }}>
            <Icon name="list" size={15} />صدور دستورکار
          </Btn>
          {pm.status !== "done" && <Btn kind="soft" onClick={() => { setPmStatus(pm.id, "inprogress"); toast("وضعیت به «در حال اجرا» تغییر کرد", "ok"); }}><Icon name="wrench" size={15} />شروع اجرا</Btn>}
          <Btn kind="ghost" onClick={() => { setPmStatus(pm.id, "done"); toast("PM به‌عنوان انجام‌شده ثبت شد", "ok"); }}><Icon name="check" size={15} />ثبت انجام</Btn>
        </> : undefined}>
        {pm && <PmDetail pm={pm} nav={nav} />}
      </Drawer>

      <CycleWizard open={wizard} onClose={() => setWizard(false)} eqPreset={String(params.eq || "")} />
    </div>
  );
}

/* ── کارت PM (بند ۲۳) ── */
function PmCard({ pm, onOpen }: { pm: PmTask; onOpen: () => void }) {
  const db = useDB();
  const eq = eqById(db, pm.eqId);
  return (
    <button onClick={onOpen} className="card card-h p-4 text-right">
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className="min-w-0">
          <span className="block font-bold text-sm truncate">{pm.title}</span>
          <span className="block text-[10.5px] text-mut tabnums" dir="ltr">{pm.code}</span>
        </span>
        <PmBadge value={pm.status} />
      </div>
      <div className="text-[11px] text-mut space-y-1.5 border-t border-line pt-2.5">
        <div className="flex items-center gap-1.5"><Icon name="factory" size={12} />{eq?.name}</div>
        <div className="flex items-center gap-1.5"><Icon name="calendar" size={12} />سررسید {fa(dateTitle(pm.dueKey))}</div>
        <div className="flex items-center gap-1.5"><Icon name="user" size={12} />{pm.techId ? userById(db, pm.techId)?.name : "تخصیص نیافته"}</div>
        <div className="flex items-center gap-1.5"><Icon name="sync" size={12} />{pm.cycle.triggers.map(t => t.label).join(pm.cycle.op === "OR" ? " یا " : " و ")}</div>
      </div>
      <div className="flex items-center gap-2 mt-2.5 pt-2.5 border-t border-line">
        <Badge tone="mut">{fa(pm.estHours)} ساعت</Badge>
        <Badge tone="info">{fa(pm.procedureSteps.length)} مرحله</Badge>
        <Badge tone="mut">{fa(pm.partIds.length)} قطعه</Badge>
      </div>
    </button>
  );
}

/* ── جزئیات PM ── */
function PmDetail({ pm, nav }: { pm: PmTask; nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Info k="سررسید" v={fa(pm.dueKey)} />
        <Info k="آخرین اجرا" v={fa(pm.lastDoneKey || "—")} />
        <Info k="برآورد زمان" v={`${fa(pm.estHours)} ساعت`} />
        <Info k="تیم" v={eam.teams.find(t => t.id === pm.teamId)?.name || "—"} />
      </div>

      <Panel title="قاعده سیکل" icon="sync">
        <div className="space-y-2">
          {pm.cycle.triggers.map(t => (
            <div key={t.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-line text-xs">
              <Icon name={t.kind === "hours" ? "clock" : t.kind === "counter" ? "activity" : "calendar"} size={14} className="text-acc" />
              <span className="flex-1">{t.label}</span>
              <span className="tabnums text-mut">{fa(t.value)}</span>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <Badge tone="info">ترکیب: {pm.cycle.op === "OR" ? "هرکدام زودتر" : "هر دو شرط"}</Badge>
            <Badge tone="mut">قاعده سررسید: {pm.cycle.dueRule === "earliest" ? "زودترین" : "دیرترین"}</Badge>
            <Badge tone="mut">تلورانس {fa(pm.cycle.toleranceDays)} روز</Badge>
            <Badge tone="warn">اعلان {fa(pm.cycle.notifyDaysBefore)} روز قبل</Badge>
          </div>
        </div>
      </Panel>

      <Panel title="مراحل رویه اجرا" icon="clipboard">
        <ol className="space-y-2">
          {pm.procedureSteps.map((s, i) => (
            <li key={i} className="flex items-start gap-2.5 text-xs">
              <span className="w-5 h-5 rounded-md bg-panel2 border border-line flex items-center justify-center tabnums text-[10px] shrink-0">{fa(i + 1)}</span>
              <span className="leading-6">{s}</span>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel title="قطعات موردنیاز" icon="box">
        {pm.partIds.length === 0 ? <p className="text-xs text-mut">قطعه‌ای برای این برنامه تعریف نشده است.</p> : (
          <div className="space-y-2">
            {pm.partIds.map(id => {
              const p = partById(eam, id);
              if (!p) return null;
              const avail = p.stock - p.reserved;
              return (
                <div key={id} className="flex items-center gap-2 p-2.5 rounded-lg border border-line text-xs">
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-mut tabnums" dir="ltr">{p.code}</span>
                  <Badge tone={avail <= p.min ? "nok" : "ok"}>قابل استفاده {fa(avail)} {p.unit}</Badge>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <div className="flex gap-2">
        <Btn kind="soft" onClick={() => nav("asset", { id: pm.eqId })}><Icon name="factory" size={15} />صفحه تجهیز</Btn>
        <Btn kind="ghost" onClick={() => nav("planning")}><Icon name="users" size={15} />تخصیص نفرات</Btn>
        <span className="mr-auto text-[11px] text-mut self-center">{eqById(db, pm.eqId)?.hall}</span>
      </div>
    </div>
  );
}

/* ── تقویم PM (بند ۲۲) ── */
function PmCalendar({ rows, onOpen, initial }: { rows: PmTask[]; onOpen: (id: string) => void; initial: string }) {
  const db = useDB();
  const [mode, setMode] = useState("month");
  const [cursor, setCursor] = useState(initial);
  const cur = parseKey(cursor);
  const today = todayKey();

  const byDay = useMemo(() => {
    const map: Record<string, PmTask[]> = {};
    rows.forEach(p => { (map[p.dueKey] ||= []).push(p); });
    return map;
  }, [rows]);

  const tone = (s: PmStatus) => s === "overdue" ? "var(--nok)" : s === "due" ? "var(--warn)" : s === "done" ? "var(--ok)" : "var(--info)";

  const monthGrid = () => {
    const len = monthLen(cur.jy, cur.jm);
    const first = jKey(cur.jy, cur.jm, 1);
    const lead = weekIndex(first);
    const cells: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= len; d++) cells.push(jKey(cur.jy, cur.jm, d));
    return cells;
  };

  const weekDays = () => {
    const start = addDays(cursor, -weekIndex(cursor));
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  };

  const shift = (n: number) => {
    if (mode === "month") {
      const jm = cur.jm + n;
      const jy = cur.jy + (jm > 12 ? 1 : jm < 1 ? -1 : 0);
      const m = ((jm - 1 + 12) % 12) + 1;
      setCursor(jKey(jy, m, 1));
    } else setCursor(addDays(cursor, n * (mode === "week" ? 7 : 1)));
  };

  return (
    <Panel pad={false} className="p-4">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Btn size="sm" kind="soft" onClick={() => shift(-1)}><Icon name="back" size={14} style={{ transform: "scaleX(-1)" }} /></Btn>
        <span className="font-disp text-lg min-w-40 text-center">
          {mode === "month" ? `${J_MONTHS[cur.jm - 1]} ${fa(cur.jy)}` : mode === "week" ? `هفته ${fa(cursor)}` : fa(dateTitle(cursor))}
        </span>
        <Btn size="sm" kind="soft" onClick={() => shift(1)}><Icon name="back" size={14} /></Btn>
        <Btn size="sm" kind="ghost" onClick={() => setCursor(today)}>امروز</Btn>
        <span className="mr-auto" />
        <Seg options={[{ id: "month", label: "ماه" }, { id: "week", label: "هفته" }, { id: "day", label: "روز" }, { id: "list", label: "لیست" }]} value={mode} onChange={setMode} />
      </div>

      {mode === "month" && (
        <div>
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {J_WEEK_SHORT.map(d => <div key={d} className="text-center text-[11px] font-bold text-mut py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthGrid().map((k, i) => k === null ? <div key={`e${i}`} /> : (
              <div key={k} className={`min-h-[92px] rounded-lg border p-1.5 ${k === today ? "border-acc/50 bg-acc/6" : "border-line"}`}>
                <div className="flex items-center justify-between">
                  <span className={`tabnums text-[11px] ${k === today ? "text-acc font-bold" : "text-mut"}`}>{fa(parseKey(k).jd)}</span>
                  {!!byDay[k]?.length && <span className="tabnums text-[10px] text-mut">{fa(byDay[k].length)}</span>}
                </div>
                <div className="space-y-1 mt-1">
                  {(byDay[k] || []).slice(0, 3).map(p => (
                    <button key={p.id} onClick={() => onOpen(p.id)}
                      className="w-full text-right text-[10px] leading-4 px-1.5 py-1 rounded truncate border"
                      style={{ borderColor: tone(p.status), color: tone(p.status), background: "color-mix(in srgb, var(--panel2) 70%, transparent)" }}>
                      {p.title}
                    </button>
                  ))}
                  {(byDay[k]?.length || 0) > 3 && <div className="text-[10px] text-mut px-1.5">+{fa(byDay[k].length - 3)} مورد</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === "week" && (
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
          {weekDays().map(k => (
            <div key={k} className={`rounded-lg border p-2 min-h-[150px] ${k === today ? "border-acc/50 bg-acc/6" : "border-line"}`}>
              <div className="text-[11px] font-bold mb-2">{J_WEEK_SHORT[weekIndex(k)]} <span className="tabnums text-mut">{fa(k.slice(5))}</span></div>
              <div className="space-y-1.5">
                {(byDay[k] || []).map(p => (
                  <button key={p.id} onClick={() => onOpen(p.id)} className="w-full text-right p-1.5 rounded-md border text-[10.5px] leading-4"
                    style={{ borderColor: tone(p.status), color: tone(p.status) }}>
                    {p.title}
                    <span className="block text-mut">{eqById(db, p.eqId)?.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {mode === "day" && (
        <div>
          <div className="text-sm font-bold mb-3">{weekdayFull(cursor)} — {fa(dateTitle(cursor))}</div>
          {(byDay[cursor] || []).length === 0 ? <Empty title="برنامه‌ای برای این روز نیست" icon="calendar" /> : (
            <div className="space-y-2">
              {(byDay[cursor] || []).map(p => (
                <button key={p.id} onClick={() => onOpen(p.id)} className="w-full card card-h p-3.5 text-right flex flex-wrap items-center gap-3">
                  <PmBadge value={p.status} />
                  <span className="text-sm font-bold flex-1 truncate">{p.title}</span>
                  <span className="text-[11px] text-mut">{eqById(db, p.eqId)?.name}</span>
                  <span className="text-[11px] text-mut tabnums">{fa(p.estHours)} ساعت</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === "list" && (
        <div className="space-y-2">
          {[...rows].sort((a, b) => a.dueKey.localeCompare(b.dueKey)).slice(0, 40).map(p => (
            <button key={p.id} onClick={() => onOpen(p.id)} className="w-full flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-line hover:bg-panel2 text-right">
              <span className="tabnums text-xs w-20 shrink-0 text-mut">{fa(p.dueKey)}</span>
              <PmBadge value={p.status} />
              <span className="text-xs flex-1 truncate">{p.title}</span>
              <span className="text-[11px] text-mut">{eqById(db, p.eqId)?.name}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ── ویزارد ساخت سیکل (بند ۲۴) ── */
function CycleWizard({ open, onClose, eqPreset }: { open: boolean; onClose: () => void; eqPreset: string }) {
  const db = useDB();
  const eam = useEam();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [eq, setEq] = useState(eqPreset);
  const [team, setTeam] = useState(eam.teams[0]?.id || "");
  const [tech, setTech] = useState("");
  const [due, setDue] = useState(addDays(todayKey(), 14));
  const [est, setEst] = useState("3");
  const [trigs, setTrigs] = useState<CycleTrigger[]>([
    { id: "t1", kind: "hours", value: 500, label: "هر ۵۰۰ ساعت کارکرد" },
  ]);
  const [op, setOp] = useState<"OR" | "AND">("OR");
  const [tol, setTol] = useState("3");
  const [notify, setNotify] = useState("3");
  const [steps, setSteps] = useState<string[]>(["بازرسی ظاهری و نشتی", "روانکاری و گریسکاری", "بازبینی اتصالات برقی"]);
  const [parts, setParts] = useState<string[]>([]);
  const [notifyRoles, setNotifyRoles] = useState<string[]>(["supervisor", "engineer"]);

  const STEP_TITLES = ["اطلاعات پایه", "قاعده سیکل", "رویه اجرا", "قطعات و اعلان", "بازبینی و ثبت"];
  const valid = step === 0 ? !!title && !!eq : true;

  const reset = () => { setStep(0); setTitle(""); setEq(eqPreset); setTrigs([{ id: "t1", kind: "hours", value: 500, label: "هر ۵۰۰ ساعت کارکرد" }]); };

  const save = () => {
    const code = `PM-${String(eam.pms.length + 1).padStart(4, "0")}`;
    mutateEam(d => {
      d.pms.push({
        id: uid(), code, eqId: eq, title, dueKey: due,
        status: "scheduled", techId: tech || null, teamId: team, estHours: Number(est) || 1,
        cycle: { triggers: trigs, op, dueRule: "earliest", toleranceDays: Number(tol) || 0, notifyDaysBefore: Number(notify) || 0, notifyRoles },
        lastDoneKey: null, procedureSteps: steps.filter(Boolean), partIds: parts,
      });
    }, { action: "INSERT", entity: "PmTask", detail: `ایجاد برنامه PM ${code}` });
    toast(`برنامه ${code} ایجاد شد`, "ok");
    reset(); onClose();
  };

  return (
    <Drawer open={open} onClose={onClose} width="lg" title="ویزارد ساخت سیکل نگهداری" subtitle="در پنج مرحله برنامه PM را تعریف کنید"
      footer={<>
        {step > 0 && <Btn kind="soft" onClick={() => setStep(step - 1)}><Icon name="back" size={15} style={{ transform: "scaleX(-1)" }} />مرحله قبل</Btn>}
        {step < 4
          ? <Btn kind="primary" disabled={!valid} onClick={() => setStep(step + 1)}>مرحله بعد<Icon name="back" size={15} /></Btn>
          : <Btn kind="primary" onClick={save}><Icon name="save" size={15} />ثبت برنامه PM</Btn>}
        <Btn kind="ghost" onClick={onClose}>انصراف</Btn>
      </>}>
      <Steps steps={STEP_TITLES} current={step} onGo={i => i <= step && setStep(i)} />

      <div className="mt-5 space-y-4">
        {step === 0 && (
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="عنوان برنامه" req><input className="inp" value={title} onChange={e => setTitle(e.target.value)} placeholder="مثال: سرویس ۵۰۰ ساعته کمپرسور" /></Field>
            <Field label="تجهیز" req><Select value={eq} onChange={setEq} placeholder="انتخاب تجهیز" options={db.equipments.map(e => ({ value: e.id, label: `${e.name} — ${e.code}` }))} /></Field>
            <Field label="تیم مجری"><Select value={team} onChange={setTeam} options={eam.teams.map(t => ({ value: t.id, label: t.name }))} /></Field>
            <Field label="تکنسین (اختیاری)"><Select value={tech} onChange={setTech} placeholder="بعداً تخصیص می‌یابد"
              options={db.users.filter(u => u.role === "technician").map(u => ({ value: u.id, label: u.name }))} /></Field>
            <Field label="اولین سررسید"><JDatePicker value={due} onChange={setDue} /></Field>
            <Field label="برآورد زمان (ساعت)"><input className="inp tabnums" type="number" value={est} onChange={e => setEst(e.target.value)} /></Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            {trigs.map((t, i) => (
              <div key={t.id} className="card p-3 grid sm:grid-cols-[1fr_auto_auto] gap-2 items-end">
                <Field label={`محرک ${fa(i + 1)}`}>
                  <Select value={t.kind} onChange={v => setTrigs(ts => ts.map(x => x.id === t.id ? { ...x, kind: v as CycleTrigger["kind"] } : x))} options={TRIGGER_KINDS} />
                </Field>
                <Field label="مقدار">
                  <input className="inp tabnums !w-28" type="number" value={t.value}
                    onChange={e => setTrigs(ts => ts.map(x => x.id === t.id ? { ...x, value: Number(e.target.value), label: `هر ${e.target.value} ${TRIGGER_KINDS.find(k => k.value === x.kind)?.label}` } : x))} />
                </Field>
                <Btn kind="ghost" onClick={() => setTrigs(ts => ts.filter(x => x.id !== t.id))} disabled={trigs.length === 1}><Icon name="trash" size={15} /></Btn>
              </div>
            ))}
            <Btn kind="soft" onClick={() => setTrigs(ts => [...ts, { id: uid(), kind: "months", value: 3, label: "هر ۳ ماه" }])}><Icon name="plus" size={15} />افزودن محرک</Btn>
            <div className="grid sm:grid-cols-3 gap-3 pt-2">
              <Field label="ترکیب محرک‌ها" hint="OR یعنی هرکدام زودتر رسید">
                <Select value={op} onChange={v => setOp(v as "OR" | "AND")} options={[{ value: "OR", label: "OR — هرکدام زودتر" }, { value: "AND", label: "AND — هر دو شرط" }]} />
              </Field>
              <Field label="تلورانس (روز)"><input className="inp tabnums" type="number" value={tol} onChange={e => setTol(e.target.value)} /></Field>
              <Field label="اعلان چند روز قبل"><input className="inp tabnums" type="number" value={notify} onChange={e => setNotify(e.target.value)} /></Field>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2">
            {steps.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-panel2 border border-line flex items-center justify-center tabnums text-[10px] shrink-0">{fa(i + 1)}</span>
                <input className="inp flex-1" value={s} onChange={e => setSteps(ss => ss.map((x, j) => j === i ? e.target.value : x))} />
                <Btn kind="ghost" onClick={() => setSteps(ss => ss.filter((_, j) => j !== i))}><Icon name="trash" size={15} /></Btn>
              </div>
            ))}
            <Btn kind="soft" onClick={() => setSteps(ss => [...ss, ""])}><Icon name="plus" size={15} />افزودن مرحله</Btn>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <label className="lbl">قطعات موردنیاز</label>
              <div className="grid sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto">
                {eam.parts.map(p => (
                  <button key={p.id} onClick={() => setParts(ps => ps.includes(p.id) ? ps.filter(x => x !== p.id) : [...ps, p.id])}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-right text-xs transition-colors ${parts.includes(p.id) ? "border-acc/50 bg-acc/8" : "border-line hover:bg-panel2"}`}>
                    <Icon name={parts.includes(p.id) ? "check" : "plus"} size={13} className={parts.includes(p.id) ? "text-acc" : "text-mut"} />
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-mut tabnums">{fa(p.stock - p.reserved)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="lbl">اعلان به نقش‌ها</label>
              <div className="flex flex-wrap gap-2">
                {[["supervisor", "سرپرست نت"], ["engineer", "کارشناس نت"], ["technician", "تکنسین"], ["admin", "مدیر سیستم"]].map(([id, label]) => (
                  <Toggle key={id} label={label} checked={notifyRoles.includes(id)}
                    onChange={v => setNotifyRoles(r => v ? [...r, id] : r.filter(x => x !== id))} />
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <Panel title="بازبینی نهایی" icon="check">
              <div className="grid sm:grid-cols-2 gap-2.5">
                <Info k="عنوان" v={title || "—"} />
                <Info k="تجهیز" v={eqById(db, eq)?.name || "—"} />
                <Info k="اولین سررسید" v={fa(due)} />
                <Info k="برآورد" v={`${fa(est)} ساعت`} />
                <Info k="محرک‌ها" v={trigs.map(t => `${t.value} ${TRIGGER_KINDS.find(k => k.value === t.kind)?.label}`).join(op === "OR" ? " یا " : " و ")} />
                <Info k="مراحل" v={`${fa(steps.filter(Boolean).length)} مرحله`} />
                <Info k="قطعات" v={`${fa(parts.length)} قطعه`} />
                <Info k="اعلان" v={`${fa(notify)} روز قبل`} />
              </div>
            </Panel>
            <p className="text-[11px] text-mut leading-6">پس از ثبت، سررسیدهای بعدی به‌صورت خودکار بر پایه قاعده سیکل محاسبه می‌شوند و {fa(notify)} روز قبل اعلان ارسال می‌شود.</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg border border-line p-2.5">
      <div className="text-[10.5px] text-mut mb-0.5">{k}</div>
      <div className="text-xs font-bold truncate">{v}</div>
    </div>
  );
}

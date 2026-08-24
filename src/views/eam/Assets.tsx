/* ── ماژول دارایی‌ها (بندهای ۱۵ تا ۲۰ سند طراحی) ──────────────────
   نمای جدول/کارت/درخت + صفحه کامل تجهیز با تب‌های تخصصی. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, QRPattern, Seg, Select } from "../../components/ui";
import {
  CritBadge, DataTable, Drawer, Empty, Gauge, HBars, KpiCard, PageHeader, Panel, PmBadge, EmBadge,
  DocBadge, Timeline, Toolbar, TreeView, WoBadge, type Column, type TreeItem,
} from "../../components/ds";
import { useDB, eqById, groupById, userById, toast } from "../../lib/store";
import {
  useEam, metaOf, docsOf, pmsOf, emsOf, wosOf, failuresOf, causeById, equipmentKpis, money, partById,
} from "../../lib/eam-store";
import { CRITICALITY_FA, DOC_CATEGORIES } from "../../lib/eam-types";
import { dateTitle, fa, fmtNum } from "../../lib/jalali";
import type { Equipment } from "../../lib/types";
import type { NavFn, NavParams } from "./nav";

const STATUS_FA: Record<string, string> = { active: "فعال", repair: "در تعمیر", retired: "خارج از سرویس" };
const STATUS_TONE: Record<string, string> = { active: "ok", repair: "warn", retired: "mut" };

/* ── فهرست دارایی‌ها ── */
export function Assets({ nav, params }: { nav: NavFn; params: NavParams }) {
  const db = useDB();
  const eam = useEam();
  const [view, setView] = useState("table");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [crit, setCrit] = useState(String(params.crit || ""));
  const [status, setStatus] = useState("");
  const eqk = useMemo(() => equipmentKpis(eam), [eam]);

  const rows = db.equipments.filter(e => {
    const m = metaOf(eam, e.id);
    const text = `${e.name} ${e.code} ${e.brand} ${e.model} ${e.serial} ${m?.tag || ""}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase()))
      && (!group || e.groupId === group)
      && (!crit || m?.criticality === crit)
      && (!status || e.status === status);
  });

  const cols: Column<Equipment>[] = [
    {
      key: "name", label: "تجهیز", sortValue: r => r.name, render: r => (
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-panel2 border border-line flex items-center justify-center text-mut shrink-0">
            <Icon name={groupById(db, r.groupId)?.icon || "box"} size={16} />
          </span>
          <span className="min-w-0">
            <span className="block font-bold text-[13px] truncate">{r.name}</span>
            <span className="block text-[10.5px] text-mut tabnums" dir="ltr">{r.code}</span>
          </span>
        </div>
      ),
    },
    { key: "group", label: "گروه", sortValue: r => groupById(db, r.groupId)?.name || "", render: r => <span className="text-xs text-mut">{groupById(db, r.groupId)?.name}</span> },
    { key: "loc", label: "موقعیت", sortValue: r => r.hall, render: r => <span className="text-xs text-mut">{r.hall} — {r.line}</span>, hideMobile: true },
    { key: "crit", label: "بحرانیت", sortValue: r => metaOf(eam, r.id)?.criticality || "", render: r => <CritBadge value={metaOf(eam, r.id)?.criticality || "low"} small /> },
    { key: "status", label: "وضعیت", sortValue: r => r.status, render: r => <Badge tone={STATUS_TONE[r.status]}>{STATUS_FA[r.status]}</Badge> },
    { key: "avail", label: "دسترسی‌پذیری", sortValue: r => eqk.find(k => k.eqId === r.id)?.availability || 0, render: r => {
      const v = eqk.find(k => k.eqId === r.id)?.availability || 0;
      return <span className={`tabnums text-xs font-bold ${v > 95 ? "text-ok" : v > 90 ? "text-warn" : "text-nok"}`}>{fa(fmtNum(v))}%</span>;
    } },
    { key: "mttr", label: "MTTR", sortValue: r => eqk.find(k => k.eqId === r.id)?.mttr || 0, render: r => <span className="tabnums text-xs">{fa(fmtNum(eqk.find(k => k.eqId === r.id)?.mttr || 0))} ساعت</span>, hideMobile: true },
    { key: "pm", label: "PM بعدی", sortValue: r => metaOf(eam, r.id)?.nextPmKey || "", render: r => <span className="tabnums text-xs text-mut">{fa(metaOf(eam, r.id)?.nextPmKey || "—")}</span> },
  ];

  /* درخت دارایی: خط → تجهیز → کامپوننت (بند ۱۹) */
  const tree: TreeItem[] = useMemo(() => {
    const build = (parentId: string | null): TreeItem[] =>
      eam.assets.filter(a => a.parentId === parentId).map(a => ({
        id: a.id,
        label: <span className="flex items-center gap-2">{a.name}<span className="text-[10px] text-mut tabnums" dir="ltr">{a.code}</span></span>,
        icon: a.kind === "line" ? "layers" : a.kind === "equipment" ? "factory" : "plug",
        badge: a.kind === "equipment" ? <CritBadge value={a.criticality} small /> : undefined,
        children: build(a.id),
      }));
    return build(null);
  }, [eam]);

  return (
    <div>
      <PageHeader title="دارایی‌ها و تجهیزات" icon="factory"
        breadcrumb={["سامانه نت", "دارایی‌ها"]}
        subtitle={`${fa(rows.length)} تجهیز از ${fa(db.equipments.length)} تجهیز ثبت‌شده`}
        actions={<>
          <Seg options={[{ id: "table", label: "جدول" }, { id: "cards", label: "کارت" }, { id: "tree", label: "درخت" }]} value={view} onChange={setView} />
          <Btn kind="primary" onClick={() => nav("admin", { section: "assets" })}><Icon name="plus" size={16} />تجهیز جدید</Btn>
        </>} />

      <Toolbar search={q} onSearch={setQ} placeholder="جست‌وجوی نام، کد، تگ، سریال…">
        <Select value={group} onChange={setGroup} placeholder="همه گروه‌ها" className="!w-40"
          options={db.groups.map(g => ({ value: g.id, label: g.name }))} />
        <Select value={crit} onChange={setCrit} placeholder="همه سطوح بحرانیت" className="!w-44"
          options={Object.entries(CRITICALITY_FA).map(([value, label]) => ({ value, label }))} />
        <Select value={status} onChange={setStatus} placeholder="همه وضعیت‌ها" className="!w-36"
          options={Object.entries(STATUS_FA).map(([value, label]) => ({ value, label }))} />
      </Toolbar>

      {view === "table" && (
        <Panel pad={false} className="p-3">
          <DataTable columns={cols} rows={rows} pageSize={12} onRow={r => nav("asset", { id: r.id })}
            rowActions={r => (
              <div className="flex gap-1">
                <Btn size="sm" kind="ghost" onClick={() => nav("asset", { id: r.id })}><Icon name="eye" size={14} /></Btn>
                <Btn size="sm" kind="ghost" onClick={() => nav("em", { create: 1, eq: r.id })}><Icon name="wrench" size={14} /></Btn>
              </div>
            )} />
        </Panel>
      )}

      {view === "cards" && (
        rows.length === 0 ? <Empty title="تجهیزی با این فیلترها یافت نشد" /> : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {rows.map(e => {
              const kk = eqk.find(k => k.eqId === e.id);
              const m = metaOf(eam, e.id);
              return (
                <button key={e.id} onClick={() => nav("asset", { id: e.id })} className="card card-h p-4 text-right">
                  <div className="flex items-start gap-3 mb-3">
                    <span className="w-10 h-10 rounded-xl bg-acc/12 text-acc border border-acc/25 flex items-center justify-center shrink-0">
                      <Icon name={groupById(db, e.groupId)?.icon || "box"} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-sm truncate">{e.name}</span>
                      <span className="block text-[10.5px] text-mut tabnums" dir="ltr">{e.code} — {m?.tag}</span>
                    </span>
                    <CritBadge value={m?.criticality || "low"} small />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center border-t border-line pt-3">
                    <div><div className="font-disp text-lg tabnums">{fa(fmtNum(kk?.availability || 0))}%</div><div className="text-[10px] text-mut">دسترسی</div></div>
                    <div><div className="font-disp text-lg tabnums">{fa(fmtNum(kk?.mttr || 0))}</div><div className="text-[10px] text-mut">MTTR</div></div>
                    <div><div className="font-disp text-lg tabnums">{fa(pmsOf(eam, e.id).length)}</div><div className="text-[10px] text-mut">PM</div></div>
                  </div>
                  <div className="flex items-center gap-2 mt-3 text-[11px] text-mut">
                    <Icon name="layers" size={12} />{e.hall} / {e.line}
                    <Badge tone={STATUS_TONE[e.status]} className="mr-auto">{STATUS_FA[e.status]}</Badge>
                  </div>
                </button>
              );
            })}
          </div>
        )
      )}

      {view === "tree" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel title="ساختار دارایی" icon="layers">
            <TreeView items={tree} defaultOpen={eam.assets.filter(a => a.kind === "line").map(a => a.id)}
              onSelect={id => {
                const node = eam.assets.find(a => a.id === id);
                if (node?.kind === "equipment" && node.eqId) nav("asset", { id: node.eqId });
              }} />
          </Panel>
          <Panel title="راهنمای ساختار" icon="info">
            <div className="space-y-3 text-xs text-mut leading-6">
              <p>ساختار دارایی سه سطحی است: <b className="text-ink">خط تولید</b> ← <b className="text-ink">تجهیز</b> ← <b className="text-ink">کامپوننت</b>.</p>
              <p>با انتخاب هر تجهیز، صفحه کامل آن شامل مشخصات فنی، مدارک، PM، EM، دستورکار، قطعات، توقفات و هزینه‌ها باز می‌شود.</p>
              <div className="grid grid-cols-3 gap-2 pt-2">
                {(["line", "equipment", "component"] as const).map(kind => (
                  <div key={kind} className="card p-3 text-center">
                    <div className="font-disp text-xl tabnums">{fa(eam.assets.filter(a => a.kind === kind).length)}</div>
                    <div className="text-[10px]">{kind === "line" ? "خط تولید" : kind === "equipment" ? "تجهیز" : "کامپوننت"}</div>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}

/* ── صفحه کامل تجهیز (بند ۱۵ تا ۱۸) ── */
const TABS = [
  { id: "overview", label: "نمای کلی", icon: "dashboard" },
  { id: "tech", label: "مشخصات فنی", icon: "cog" },
  { id: "docs", label: "مدارک", icon: "file" },
  { id: "pm", label: "PM", icon: "calendar" },
  { id: "em", label: "EM", icon: "wrench" },
  { id: "daily", label: "کنترل روزانه", icon: "clipboard" },
  { id: "wo", label: "دستورکار", icon: "list" },
  { id: "parts", label: "قطعات", icon: "box" },
  { id: "down", label: "توقفات", icon: "timer" },
  { id: "cost", label: "هزینه‌ها", icon: "database" },
  { id: "hist", label: "تاریخچه", icon: "history" },
];

export function AssetDetail({ nav, params }: { nav: NavFn; params: NavParams }) {
  const db = useDB();
  const eam = useEam();
  const [tab, setTab] = useState("overview");
  const [docCat, setDocCat] = useState("");
  const [qr, setQr] = useState(false);
  const eq = eqById(db, String(params.id || ""));

  if (!eq) return <Empty title="تجهیز یافت نشد" sub="ممکن است حذف شده باشد" action={<Btn onClick={() => nav("assets")}>بازگشت به فهرست</Btn>} />;

  const m = metaOf(eam, eq.id);
  const kk = equipmentKpis(eam).find(k => k.eqId === eq.id);
  const docs = docsOf(eam, eq.id).filter(d => !docCat || d.category === docCat);
  const pms = pmsOf(eam, eq.id);
  const ems = emsOf(eam, eq.id);
  const wos = wosOf(eam, eq.id);
  const fails = failuresOf(eam, eq.id);
  const controls = db.controls.filter(c => c.equipmentId === eq.id).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const components = eam.assets.filter(a => a.kind === "component" && a.eqId === eq.id);

  return (
    <div>
      <PageHeader title={eq.name} icon={groupById(db, eq.groupId)?.icon || "factory"}
        breadcrumb={["دارایی‌ها", groupById(db, eq.groupId)?.name || "", eq.code]}
        subtitle={`${eq.brand} ${eq.model} — سریال ${eq.serial} — ${eq.hall} / ${eq.line} / ${eq.area}`}
        tone={m?.criticality === "critical" ? "nok" : "acc"}
        actions={<>
          <Btn kind="soft" onClick={() => setQr(true)}><Icon name="qr" size={16} />برچسب اموال</Btn>
          <Btn kind="soft" onClick={() => nav("em", { create: 1, eq: eq.id })}><Icon name="alert" size={16} />ثبت خرابی</Btn>
          <Btn kind="primary" onClick={() => nav("form", { equipmentId: eq.id })}><Icon name="clipboard" size={16} />کنترل روزانه</Btn>
        </>} />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Badge tone={STATUS_TONE[eq.status]}><span className="w-1.5 h-1.5 rounded-full bg-current dot-live" />{STATUS_FA[eq.status]}</Badge>
        <CritBadge value={m?.criticality || "low"} />
        <Badge tone="mut"><Icon name="layers" size={11} />{eq.hall} / {eq.line}</Badge>
        <Badge tone="info"><Icon name="key" size={11} />{m?.tag}</Badge>
        <Badge tone="mut"><Icon name="database" size={11} />مرکز هزینه {m?.costCenter}</Badge>
        <Badge tone={m?.warrantyTo && m.warrantyTo > "1404/01/01" ? "ok" : "mut"}><Icon name="shield" size={11} />گارانتی تا {fa(m?.warrantyTo || "—")}</Badge>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-4 border-b border-line">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-t-lg text-xs font-bold whitespace-nowrap transition-colors ${tab === t.id ? "bg-acc/12 text-acc border-b-2 border-acc" : "text-mut hover:text-ink"}`}>
            <Icon name={t.icon} size={15} />{t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <KpiCard dense title="دسترسی‌پذیری" value={fa(fmtNum(kk?.availability || 0))} unit="%" icon="gauge" tone="ok" />
            <KpiCard dense title="MTTR" value={fa(fmtNum(kk?.mttr || 0))} unit="ساعت" icon="timer" tone="warn" />
            <KpiCard dense title="MTBF" value={fa(fmtNum(kk?.mtbf || 0))} unit="ساعت" icon="activity" tone="info" />
            <KpiCard dense title="خرابی‌ها" value={fa(kk?.failures || 0)} icon="alert" tone="nok" />
            <KpiCard dense title="ساعت توقف" value={fa(fmtNum(kk?.downtimeH || 0))} icon="clock" tone="nok" />
            <KpiCard dense title="هزینه" value={money(kk?.cost || 0)} icon="database" tone="acc" />
          </div>
          <div className="grid lg:grid-cols-3 gap-4">
            <Panel title="وضعیت نگهداری" icon="calendar">
              <div className="space-y-2 text-xs">
                <Row k="آخرین PM" v={fa(m?.lastPmKey || "—")} />
                <Row k="PM بعدی" v={fa(m?.nextPmKey || "—")} />
                <Row k="آخرین خرابی" v={fa(m?.lastFailureKey || "—")} />
                <Row k="PM باز" v={`${fa(pms.filter(p => p.status !== "done").length)} مورد`} />
                <Row k="EM باز" v={`${fa(ems.filter(e => e.stage !== "closed").length)} مورد`} />
                <Row k="دستورکار باز" v={`${fa(wos.filter(w => w.stage !== "closed").length)} مورد`} />
              </div>
            </Panel>
            <Panel title="کامپوننت‌ها" icon="plug">
              <div className="space-y-1.5">
                {components.map(c => (
                  <div key={c.id} className="flex items-center gap-2 p-2 rounded-lg border border-line">
                    <Icon name="plug" size={14} className="text-mut" />
                    <span className="text-xs flex-1 truncate">{c.name}</span>
                    <CritBadge value={c.criticality} small />
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="سلامت تجهیز" icon="gauge">
              <div className="flex justify-center">
                <Gauge value={kk?.availability || 0} label="دسترسی‌پذیری ۶ ماه"
                  tone={(kk?.availability || 0) > 95 ? "var(--ok)" : (kk?.availability || 0) > 90 ? "var(--warn)" : "var(--nok)"} />
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === "tech" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel title="مشخصات پایه" icon="cog">
            <div className="space-y-2 text-xs">
              <Row k="کد تجهیز" v={eq.code} mono />
              <Row k="تگ فنی" v={m?.tag || "—"} mono />
              <Row k="سازنده" v={eq.brand} />
              <Row k="مدل" v={eq.model} />
              <Row k="شماره سریال" v={eq.serial} mono />
              <Row k="ظرفیت / توان" v={eq.capacity} />
              <Row k="تاریخ راه‌اندازی" v={fa(eq.commissionDate)} />
            </div>
          </Panel>
          <Panel title="موقعیت و مالکیت" icon="layers">
            <div className="space-y-2 text-xs">
              <Row k="سالن" v={eq.hall} />
              <Row k="خط تولید" v={eq.line} />
              <Row k="ناحیه" v={eq.area} />
              <Row k="گروه فنی" v={groupById(db, eq.groupId)?.name || "—"} />
              <Row k="مرکز هزینه" v={m?.costCenter || "—"} mono />
              <Row k="پایان گارانتی" v={fa(m?.warrantyTo || "—")} />
              <Row k="پایش ساعت کارکرد" v={groupById(db, eq.groupId)?.trackHours ? "فعال" : "غیرفعال"} />
            </div>
          </Panel>
        </div>
      )}

      {tab === "docs" && (
        <div>
          <Toolbar>
            <Select value={docCat} onChange={setDocCat} placeholder="همه دسته‌ها" className="!w-44"
              options={DOC_CATEGORIES.map(c => ({ value: c, label: c }))} />
            <Btn kind="primary" onClick={() => toast("بارگذاری مدرک در نسخه سرور فعال می‌شود", "info")}><Icon name="upload" size={15} />بارگذاری مدرک</Btn>
          </Toolbar>
          {docs.length === 0 ? <Empty title="مدرکی در این دسته وجود ندارد" icon="file" /> : (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {docs.map(d => (
                <div key={d.id} className="card p-3.5">
                  <div className="flex items-start gap-2.5 mb-2">
                    <span className="w-9 h-9 rounded-lg bg-panel2 border border-line flex items-center justify-center text-mut shrink-0 text-[9px] font-bold">{d.fileType.toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-bold truncate">{d.name}</span>
                      <span className="block text-[10.5px] text-mut">{d.category} — نسخه {fa(d.version)} / ویرایش {fa(d.revision)}</span>
                    </span>
                    <DocBadge value={d.status} />
                  </div>
                  <div className="flex items-center gap-2 text-[10.5px] text-mut border-t border-line pt-2">
                    <Icon name="calendar" size={11} />{fa(d.dateKey)}
                    <span>اعتبار: {fa(d.validTo)}</span>
                    <span className="mr-auto tabnums" dir="ltr">{fa(d.sizeKb)} KB</span>
                    <button className="text-acc hover:underline" onClick={() => toast("دانلود در نسخه سرور فعال می‌شود", "info")}><Icon name="download" size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "pm" && (
        pms.length === 0 ? <Empty title="برنامه PM ثبت نشده" action={<Btn kind="primary" onClick={() => nav("pm", { create: 1, eq: eq.id })}>ایجاد برنامه PM</Btn>} /> : (
          <div className="space-y-2">
            {pms.map(p => (
              <button key={p.id} onClick={() => nav("pm", { open: p.id })} className="w-full card card-h p-3.5 text-right flex flex-wrap items-center gap-3">
                <PmBadge value={p.status} />
                <span className="text-sm font-bold flex-1 min-w-0 truncate">{p.title}</span>
                <span className="text-[11px] text-mut tabnums" dir="ltr">{p.code}</span>
                <span className="text-[11px] text-mut">سررسید {fa(p.dueKey)}</span>
                <span className="text-[11px] text-mut">{fa(p.estHours)} ساعت</span>
                <span className="text-[11px] text-mut">{p.techId ? userById(db, p.techId)?.name : "بدون تکنسین"}</span>
              </button>
            ))}
          </div>
        )
      )}

      {tab === "em" && (
        ems.length === 0 ? <Empty title="درخواست تعمیر ثبت نشده" icon="wrench" /> : (
          <div className="space-y-2">
            {ems.map(e => (
              <button key={e.id} onClick={() => nav("em", { open: e.id })} className="w-full card card-h p-3.5 text-right flex flex-wrap items-center gap-3">
                <EmBadge value={e.stage} />
                <span className="text-sm font-bold flex-1 min-w-0 truncate">{e.title}</span>
                <span className="text-[11px] text-mut tabnums" dir="ltr">{e.code}</span>
                <span className="text-[11px] text-mut">{fa(e.createdKey)} — {e.createdTime}</span>
                <span className="text-[11px] text-mut">توقف {fa(fmtNum(e.downtimeH))} ساعت</span>
              </button>
            ))}
          </div>
        )
      )}

      {tab === "daily" && (
        controls.length === 0 ? <Empty title="کنترل روزانه‌ای ثبت نشده" icon="clipboard" /> : (
          <Panel pad={false} className="p-3">
            <DataTable rows={controls.slice(0, 60)} pageSize={12}
              columns={[
                { key: "date", label: "تاریخ", sortValue: r => r.dateKey, render: r => <span className="tabnums text-xs">{fa(dateTitle(r.dateKey))}</span> },
                { key: "shift", label: "شیفت", render: r => <span className="text-xs text-mut">{db.shifts.find(s => s.id === r.shiftId)?.name}</span> },
                { key: "tech", label: "تکنسین", render: r => <span className="text-xs">{userById(db, r.techId)?.name}</span> },
                { key: "st", label: "نتیجه", sortValue: r => r.status, render: r => <Badge tone={r.status === "nok" ? "nok" : r.status === "completed" ? "ok" : "warn"}>{r.status === "nok" ? "دارای انحراف" : r.status === "completed" ? "سالم" : "در جریان"}</Badge> },
                { key: "oh", label: "ساعت کارکرد", render: r => <span className="tabnums text-xs">{r.opHours != null ? fa(r.opHours) : "—"}</span>, hideMobile: true },
              ]}
              onRow={r => nav("form", { equipmentId: eq.id, controlId: r.id })} />
          </Panel>
        )
      )}

      {tab === "wo" && (
        wos.length === 0 ? <Empty title="دستورکاری صادر نشده" icon="list" /> : (
          <div className="space-y-2">
            {wos.map(w => (
              <button key={w.id} onClick={() => nav("wo", { id: w.id })} className="w-full card card-h p-3.5 text-right flex flex-wrap items-center gap-3">
                <WoBadge value={w.stage} />
                <Badge tone={w.kind === "pm" ? "info" : "warn"}>{w.kind === "pm" ? "PM" : "EM"}</Badge>
                <span className="text-sm font-bold flex-1 min-w-0 truncate">{w.title}</span>
                <span className="text-[11px] text-mut tabnums" dir="ltr">{w.code}</span>
                <span className="text-[11px] text-mut">{fa(fmtNum(w.manHours))} نفرساعت</span>
                <span className="text-[11px] text-mut">{money(w.laborCost + w.partsCost)}</span>
              </button>
            ))}
          </div>
        )
      )}

      {tab === "parts" && (
        <Panel title="قطعات مصرفی این تجهیز" icon="box">
          {(() => {
            const usage: Record<string, number> = {};
            wos.forEach(w => w.parts.forEach(p => { usage[p.partId] = (usage[p.partId] || 0) + p.qty; }));
            const list = Object.entries(usage);
            if (!list.length) return <Empty title="مصرف قطعه‌ای ثبت نشده" icon="box" />;
            return (
              <div className="space-y-2">
                {list.map(([pid, qty]) => {
                  const p = partById(eam, pid);
                  if (!p) return null;
                  const avail = p.stock - p.reserved;
                  return (
                    <div key={pid} className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-line">
                      <span className="text-xs font-bold flex-1 min-w-0 truncate">{p.name}</span>
                      <span className="text-[11px] text-mut tabnums" dir="ltr">{p.code}</span>
                      <span className="text-[11px] text-mut">مصرف: {fa(qty)} {p.unit}</span>
                      <Badge tone={avail < p.min ? "nok" : "ok"}>موجودی قابل استفاده {fa(avail)}</Badge>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </Panel>
      )}

      {tab === "down" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel title="توزیع علل توقف" icon="chart">
            <HBars unit="ساعت" tone="var(--nok)"
              data={Object.entries(fails.reduce<Record<string, number>>((acc, f) => {
                const name = causeById(eam, f.causeId)?.name || "نامشخص";
                acc[name] = (acc[name] || 0) + f.downtimeH;
                return acc;
              }, {})).map(([label, value]) => ({ label, value: Number(value.toFixed(1)) }))} />
          </Panel>
          <Panel title="آخرین توقفات" icon="timer">
            <div className="space-y-2">
              {fails.slice(-8).reverse().map(f => (
                <div key={f.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-line">
                  <Badge tone={f.planned ? "info" : "nok"}>{f.planned ? "برنامه‌ریزی‌شده" : "اضطراری"}</Badge>
                  <span className="text-xs flex-1 truncate">{causeById(eam, f.causeId)?.name}</span>
                  <span className="text-[11px] text-mut tabnums">{fa(f.dateKey)}</span>
                  <span className="text-[11px] font-bold tabnums">{fa(fmtNum(f.downtimeH))} ساعت</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {tab === "cost" && (
        <div className="grid lg:grid-cols-3 gap-4">
          <Panel title="هزینه تجمعی" icon="database">
            <div className="text-center py-4">
              <div className="font-disp text-3xl">{money((kk?.cost || 0))}</div>
              <div className="text-[11px] text-mut mt-1">هزینه خرابی ۶ ماه گذشته</div>
            </div>
          </Panel>
          <Panel title="تفکیک هزینه دستورکارها" icon="chart" className="lg:col-span-2">
            <HBars unit="م.ریال"
              data={wos.slice(0, 8).map(w => ({
                label: w.title, value: Math.round((w.laborCost + w.partsCost) / 1000000),
                sub: `${w.code} — نیروی انسانی ${money(w.laborCost)} / قطعات ${money(w.partsCost)}`,
              }))} onPick={() => nav("analytics", { tab: "cost" })} />
          </Panel>
        </div>
      )}

      {tab === "hist" && (
        <Panel title="تاریخچه رخدادهای تجهیز" icon="history">
          <Timeline events={[
            ...fails.slice(-10).map(f => ({
              time: f.dateKey, label: `${f.planned ? "توقف برنامه‌ریزی‌شده" : "خرابی"} — ${causeById(eam, f.causeId)?.name}`,
              sub: `توقف ${fa(fmtNum(f.downtimeH))} ساعت — تعمیر ${fa(fmtNum(f.repairH))} ساعت — ${money(f.cost)}`,
              tone: f.planned ? "info" : "nok",
            })),
            ...wos.slice(-6).map(w => ({
              time: w.openedKey, label: `دستورکار ${w.code} — ${w.title}`,
              sub: `${fa(fmtNum(w.manHours))} نفرساعت — وضعیت ${w.stage}`, tone: "ok",
            })),
          ].sort((a, b) => b.time.localeCompare(a.time)).map(e => ({ ...e, time: fa(e.time) }))} />
        </Panel>
      )}

      <Drawer open={qr} onClose={() => setQr(false)} title="برچسب اموال تجهیز" subtitle={eq.code} width="sm"
        footer={<Btn kind="primary" onClick={() => window.print()}><Icon name="printer" size={15} />چاپ برچسب</Btn>}>
        <div className="flex flex-col items-center gap-4 py-4">
          <QRPattern seed={eq.code} size={150} />
          <div className="text-center">
            <div className="font-disp text-lg">{eq.name}</div>
            <div className="text-xs text-mut tabnums" dir="ltr">{eq.code} — {m?.tag}</div>
            <div className="text-[11px] text-mut mt-1">{eq.hall} / {eq.line}</div>
          </div>
        </div>
      </Drawer>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-line last:border-0">
      <span className="text-mut">{k}</span>
      <span className={mono ? "tabnums font-bold" : "font-bold"} dir={mono ? "ltr" : undefined}>{v}</span>
    </div>
  );
}

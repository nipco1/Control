/* ── مرکز تحلیل و گزارش (بندهای ۳۹ تا ۴۷ سند طراحی) ────────────────
   هاب گزارش با کارت‌های موضوعی، فیلتر Drawer، نمودارها و Drill-down. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, Donut, LineChart, BarChart, Seg, download } from "../../components/ui";
import {
  DataTable, DatePresetBar, Empty, FilterDrawer, Gauge, HBars, KpiCard, PageHeader, Panel,
  StackBar, Toolbar, type Column, type FilterDef,
} from "../../components/ds";
import { useDB, eqById, groupById, toast } from "../../lib/store";
import { useEam, computeKpis, equipmentKpis, backlogAging, money, causeById, type EqKpi } from "../../lib/eam-store";
import { CRITICALITY_FA, EM_STAGES, EM_STAGE_FA } from "../../lib/eam-types";
import { addDays, fa, fmtNum, todayKey } from "../../lib/jalali";
import type { NavFn, NavParams } from "./nav";

const HUB = [
  { id: "availability", label: "دسترسی‌پذیری", icon: "gauge", tone: "ok", desc: "Availability تجهیزات و روند آن" },
  { id: "mttr", label: "MTTR", icon: "timer", tone: "warn", desc: "میانگین زمان تعمیر به تفکیک تجهیز" },
  { id: "mtbf", label: "MTBF", icon: "activity", tone: "info", desc: "میانگین زمان بین خرابی‌ها" },
  { id: "downtime", label: "توقفات", icon: "clock", tone: "nok", desc: "ساعت توقف و علل ریشه‌ای" },
  { id: "backlog", label: "Backlog", icon: "list", tone: "acc", desc: "سنین کارهای معوق" },
  { id: "cost", label: "هزینه نگهداری", icon: "database", tone: "acc", desc: "هزینه قطعات و نیروی انسانی" },
  { id: "pm", label: "پایبندی PM", icon: "calendar", tone: "ok", desc: "PM Compliance و عقب‌افتادگی" },
  { id: "em", label: "جریان EM", icon: "wrench", tone: "warn", desc: "توزیع مراحل و SLA" },
];

export default function Analytics({ nav, params }: { nav: NavFn; params: NavParams }) {
  const db = useDB();
  const eam = useEam();
  const [tab, setTab] = useState(String(params.tab || "hub"));
  const [preset, setPreset] = useState("h");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [drawer, setDrawer] = useState(false);
  const [drill, setDrill] = useState("");

  const days = preset === "today" ? 1 : preset === "week" ? 7 : preset === "month" ? 30 : preset === "q" ? 90 : preset === "year" ? 365 : 180;
  const k = useMemo(() => computeKpis(eam, days), [eam, days]);
  const eqk = useMemo(() => equipmentKpis(eam), [eam]);
  const fromKey = addDays(todayKey(), -days);

  const inScope = (eqId: string) => {
    const eq = eqById(db, eqId);
    if (!eq) return false;
    return (!filters.group || eq.groupId === filters.group)
      && (!filters.hall || eq.hall === filters.hall)
      && (!filters.eq || eq.id === filters.eq);
  };

  const scopedEqk = eqk.filter(e => inScope(e.eqId));
  const fails = eam.failures.filter(f => f.dateKey >= fromKey && inScope(f.eqId));
  const nameOf = (id: string) => eqById(db, id)?.name || "—";

  const defs: FilterDef[] = [
    { key: "group", label: "گروه تجهیزات", options: db.groups.map(g => ({ value: g.id, label: g.name })) },
    { key: "hall", label: "سالن", options: [...new Set(db.equipments.map(e => e.hall))].map(h => ({ value: h, label: h })) },
    { key: "eq", label: "تجهیز", options: db.equipments.map(e => ({ value: e.id, label: e.name })) },
    { key: "crit", label: "بحرانیت", options: Object.entries(CRITICALITY_FA).map(([value, label]) => ({ value, label })) },
  ];
  const filterCount = Object.values(filters).filter(Boolean).length;

  const trend = useMemo(() => {
    const labels: string[] = [], down: number[] = [], cost: number[] = [], cnt: number[] = [];
    const buckets = 8, step = Math.max(1, Math.round(days / buckets));
    for (let i = buckets - 1; i >= 0; i--) {
      const to = addDays(todayKey(), -i * step), from = addDays(to, -step);
      const rows = fails.filter(f => f.dateKey > from && f.dateKey <= to);
      labels.push(to.slice(5));
      down.push(Number(rows.reduce((a, f) => a + f.downtimeH, 0).toFixed(0)));
      cost.push(Math.round(rows.reduce((a, f) => a + f.cost, 0) / 1000000));
      cnt.push(rows.length);
    }
    return { labels, down, cost, cnt };
  }, [fails, days]);

  const causeRows = useMemo(() => {
    const map: Record<string, { count: number; hours: number; cost: number }> = {};
    fails.forEach(f => {
      const n = causeById(eam, f.causeId)?.name || "نامشخص";
      map[n] ||= { count: 0, hours: 0, cost: 0 };
      map[n].count++; map[n].hours += f.downtimeH; map[n].cost += f.cost;
    });
    return Object.entries(map).map(([name, v]) => ({ id: name, name, ...v })).sort((a, b) => b.hours - a.hours);
  }, [fails, eam]);

  const eqRows = scopedEqk.map(e => ({ ...e, id: e.eqId }));
  const eqCols: Column<EqKpi & { id: string }>[] = [
    { key: "eq", label: "تجهیز", sortValue: r => nameOf(r.eqId), render: r => <span className="font-bold text-[13px]">{nameOf(r.eqId)}</span> },
    { key: "grp", label: "گروه", render: r => <span className="text-xs text-mut">{groupById(db, eqById(db, r.eqId)?.groupId || "")?.name}</span>, hideMobile: true },
    { key: "av", label: "دسترسی‌پذیری", sortValue: r => r.availability, render: r => <span className={`tabnums text-xs font-bold ${r.availability > 95 ? "text-ok" : r.availability > 90 ? "text-warn" : "text-nok"}`}>{fa(fmtNum(r.availability))}%</span> },
    { key: "mttr", label: "MTTR", sortValue: r => r.mttr, render: r => <span className="tabnums text-xs">{fa(fmtNum(r.mttr))} ساعت</span> },
    { key: "mtbf", label: "MTBF", sortValue: r => r.mtbf, render: r => <span className="tabnums text-xs">{fa(fmtNum(r.mtbf))} ساعت</span> },
    { key: "f", label: "خرابی", sortValue: r => r.failures, render: r => <span className="tabnums text-xs">{fa(r.failures)}</span> },
    { key: "dt", label: "توقف", sortValue: r => r.downtimeH, render: r => <span className="tabnums text-xs">{fa(fmtNum(r.downtimeH))} ساعت</span>, hideMobile: true },
    { key: "c", label: "هزینه", sortValue: r => r.cost, render: r => <span className="tabnums text-xs">{money(r.cost)}</span> },
  ];

  const exportCsv = () => {
    const head = ["تجهیز", "دسترسی‌پذیری", "MTTR", "MTBF", "خرابی", "توقف", "هزینه"].join(",");
    const body = scopedEqk.map(r => [nameOf(r.eqId), r.availability, r.mttr, r.mtbf, r.failures, r.downtimeH, r.cost].join(",")).join("\n");
    download(`nipco-analytics-${todayKey().replace(/\//g, "-")}.csv`, `\uFEFF${head}\n${body}`);
    toast("خروجی CSV دانلود شد", "ok");
  };

  return (
    <div>
      <PageHeader title="تحلیل و گزارش" icon="chart"
        breadcrumb={["سامانه نت", "گزارش‌ها", HUB.find(h => h.id === tab)?.label || "هاب گزارش"]}
        subtitle="گزارش‌های موضوعی با قابلیت فیلتر، Drill-down و خروجی"
        actions={<>
          {tab !== "hub" && <Btn kind="ghost" onClick={() => setTab("hub")}><Icon name="grid" size={16} />هاب گزارش</Btn>}
          <Btn kind="soft" onClick={exportCsv}><Icon name="download" size={16} />خروجی CSV</Btn>
          <Btn kind="soft" onClick={() => window.print()}><Icon name="printer" size={16} />چاپ</Btn>
        </>} />

      <div className="card p-3 mb-4 space-y-3">
        <DatePresetBar value={preset} onChange={setPreset} />
        <Toolbar onFilters={() => setDrawer(true)} filterCount={filterCount}>
          <Badge tone="mut"><Icon name="calendar" size={11} />از {fa(fromKey)} تا {fa(todayKey())}</Badge>
          {filterCount > 0 && <Btn size="sm" kind="ghost" onClick={() => setFilters({})}><Icon name="x" size={13} />حذف فیلترها</Btn>}
        </Toolbar>
      </div>

      {tab === "hub" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            <KpiCard title="دسترسی‌پذیری" value={fa(fmtNum(k.availability))} unit="%" icon="gauge" tone="ok" onClick={() => setTab("availability")} />
            <KpiCard title="MTTR" value={fa(fmtNum(k.mttr))} unit="ساعت" icon="timer" tone="warn" onClick={() => setTab("mttr")} />
            <KpiCard title="MTBF" value={fa(fmtNum(k.mtbf))} unit="ساعت" icon="activity" tone="info" onClick={() => setTab("mtbf")} />
            <KpiCard title="هزینه نگهداری" value={money(k.cost)} icon="database" tone="acc" onClick={() => setTab("cost")} />
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {HUB.map(h => (
              <button key={h.id} onClick={() => setTab(h.id)} className="card card-h p-4 text-right">
                <span className="w-10 h-10 rounded-xl bg-panel2 border border-line flex items-center justify-center text-acc mb-3"><Icon name={h.icon} size={20} /></span>
                <div className="font-bold text-sm">{h.label}</div>
                <div className="text-[11px] text-mut mt-1 leading-5">{h.desc}</div>
                <div className="text-[11px] text-acc mt-2 flex items-center gap-1">مشاهده گزارش<Icon name="back" size={12} /></div>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "availability" && (
        <div className="space-y-4">
          <div className="grid lg:grid-cols-3 gap-4">
            <Panel title="دسترسی‌پذیری کل" icon="gauge">
              <div className="flex justify-center"><Gauge value={k.availability} label="Availability" /></div>
            </Panel>
            <Panel title="کمترین دسترسی‌پذیری" icon="alert" className="lg:col-span-2">
              <HBars unit="%" tone="var(--warn)" onPick={setDrill}
                data={[...scopedEqk].sort((a, b) => a.availability - b.availability).slice(0, 8)
                  .map(e => ({ label: nameOf(e.eqId), value: e.availability, sub: `${fa(e.failures)} خرابی — ${fa(fmtNum(e.downtimeH))} ساعت توقف` }))} />
            </Panel>
          </div>
          <Panel pad={false} className="p-3"><DataTable columns={eqCols} rows={eqRows} pageSize={10} onRow={r => nav("asset", { id: r.eqId })} /></Panel>
        </div>
      )}

      {(tab === "mttr" || tab === "mtbf") && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-3 gap-3">
            <KpiCard title={tab === "mttr" ? "MTTR کل" : "MTBF کل"} value={fa(fmtNum(tab === "mttr" ? k.mttr : k.mtbf))} unit="ساعت" icon="timer" tone={tab === "mttr" ? "warn" : "info"} />
            <KpiCard title="تعداد خرابی" value={fa(fails.filter(f => !f.planned).length)} icon="alert" tone="nok" />
            <KpiCard title="ساعت تعمیر" value={fa(fmtNum(fails.reduce((a, f) => a + f.repairH, 0)))} unit="ساعت" icon="wrench" tone="acc" />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title={tab === "mttr" ? "MTTR به تفکیک تجهیز" : "MTBF به تفکیک تجهیز"} icon="chart">
              <HBars unit="ساعت" tone={tab === "mttr" ? "var(--nok)" : "var(--info)"} onPick={setDrill}
                data={[...scopedEqk].sort((a, b) => tab === "mttr" ? b.mttr - a.mttr : a.mtbf - b.mtbf).slice(0, 10)
                  .map(e => ({ label: nameOf(e.eqId), value: tab === "mttr" ? e.mttr : e.mtbf }))} />
            </Panel>
            <Panel title="روند خرابی و توقف" icon="activity">
              <LineChart labels={trend.labels.map(l => fa(l))} series={[
                { name: "تعداد خرابی", color: "var(--nok)", points: trend.cnt },
                { name: "ساعت توقف", color: "var(--acc)", points: trend.down },
              ]} />
            </Panel>
          </div>
          <Panel pad={false} className="p-3"><DataTable columns={eqCols} rows={eqRows} pageSize={10} onRow={r => nav("asset", { id: r.eqId })} /></Panel>
        </div>
      )}

      {tab === "downtime" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <KpiCard title="ساعت توقف" value={fa(fmtNum(fails.reduce((a, f) => a + f.downtimeH, 0)))} icon="clock" tone="nok" />
            <KpiCard title="توقف برنامه‌ریزی‌شده" value={fa(fmtNum(fails.filter(f => f.planned).reduce((a, f) => a + f.downtimeH, 0)))} icon="calendar" tone="info" />
            <KpiCard title="توقف اضطراری" value={fa(fmtNum(fails.filter(f => !f.planned).reduce((a, f) => a + f.downtimeH, 0)))} icon="alert" tone="nok" />
            <KpiCard title="میانگین هر توقف" value={fa(fmtNum(fails.reduce((a, f) => a + f.downtimeH, 0) / Math.max(1, fails.length)))} unit="ساعت" icon="timer" tone="warn" />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title="توزیع علل توقف" icon="chart">
              <Donut centerLabel="خرابی" onSlice={setDrill}
                slices={causeRows.slice(0, 6).map((c, i) => ({
                  label: c.name, value: c.count,
                  color: ["var(--acc)", "var(--info)", "var(--nok)", "var(--warn)", "var(--ok)", "var(--line2)"][i],
                }))} />
            </Panel>
            <Panel title="ساعت توقف بر پایه علت" icon="timer">
              <HBars unit="ساعت" tone="var(--nok)" onPick={setDrill}
                data={causeRows.slice(0, 8).map(c => ({ label: c.name, value: Number(c.hours.toFixed(1)), sub: `${fa(c.count)} رخداد — ${money(c.cost)}` }))} />
            </Panel>
          </div>
          <Panel title="برنامه‌ریزی‌شده در برابر اضطراری" icon="chart">
            <BarChart aLabel="برنامه‌ریزی‌شده" bLabel="اضطراری" onBar={setDrill}
              data={trend.labels.map((l, i) => {
                const to = addDays(todayKey(), -(trend.labels.length - 1 - i) * Math.max(1, Math.round(days / 8)));
                const from = addDays(to, -Math.max(1, Math.round(days / 8)));
                const rows = fails.filter(f => f.dateKey > from && f.dateKey <= to);
                return { label: fa(l), a: rows.filter(f => f.planned).length, b: rows.filter(f => !f.planned).length };
              })} />
          </Panel>
        </div>
      )}

      {tab === "backlog" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <KpiCard title="کل Backlog" value={fa(k.backlog)} icon="list" tone="acc" />
            <KpiCard title="PM عقب‌افتاده" value={fa(k.pmOverdue)} icon="calendar" tone="nok" onClick={() => nav("pm", { status: "overdue" })} />
            <KpiCard title="انتظار قطعه" value={fa(eam.ems.filter(e => e.stage === "waiting").length)} icon="box" tone="warn" onClick={() => nav("em", { stage: "waiting" })} />
            <KpiCard title="کمبود قطعه" value={fa(k.partsShortage)} icon="alert" tone="nok" onClick={() => nav("parts")} />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title="سنین Backlog" icon="history">
              <HBars unit="کار" tone="var(--warn)" data={backlogAging(eam).map(b => ({ label: b.label, value: b.count }))} />
            </Panel>
            <Panel title="ترکیب Backlog" icon="chart">
              <StackBar parts={[
                { label: "PM عقب‌افتاده", value: k.pmOverdue, color: "var(--nok)" },
                { label: "انتظار قطعه", value: eam.ems.filter(e => e.stage === "waiting").length, color: "var(--warn)" },
                { label: "در حال اجرا", value: eam.ems.filter(e => e.stage === "inprogress").length, color: "var(--info)" },
              ]} />
            </Panel>
          </div>
        </div>
      )}

      {tab === "cost" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <KpiCard title="هزینه کل" value={money(k.cost)} icon="database" tone="acc" />
            <KpiCard title="هزینه نیروی انسانی" value={money(eam.wos.reduce((a, w) => a + w.laborCost, 0))} icon="users" tone="info" />
            <KpiCard title="هزینه قطعات" value={money(eam.wos.reduce((a, w) => a + w.partsCost, 0))} icon="box" tone="warn" />
            <KpiCard title="هزینه خرابی" value={money(fails.reduce((a, f) => a + f.cost, 0))} icon="alert" tone="nok" />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title="روند هزینه" icon="chart">
              <LineChart labels={trend.labels.map(l => fa(l))} series={[{ name: "هزینه (م.ریال)", color: "var(--acc)", points: trend.cost }]} />
            </Panel>
            <Panel title="پرهزینه‌ترین تجهیزات" icon="database">
              <HBars unit="م.ریال" onPick={setDrill}
                data={[...scopedEqk].sort((a, b) => b.cost - a.cost).slice(0, 8)
                  .map(e => ({ label: nameOf(e.eqId), value: Math.round(e.cost / 1000000), sub: `${fa(e.failures)} خرابی` }))} />
            </Panel>
          </div>
        </div>
      )}

      {tab === "pm" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <KpiCard title="پایبندی PM" value={fa(fmtNum(k.pmCompliance))} unit="%" icon="check" tone="ok" />
            <KpiCard title="سررسید" value={fa(k.pmDue)} icon="clock" tone="warn" onClick={() => nav("pm", { status: "due" })} />
            <KpiCard title="عقب‌افتاده" value={fa(k.pmOverdue)} icon="alert" tone="nok" onClick={() => nav("pm", { status: "overdue" })} />
            <KpiCard title="انجام‌شده" value={fa(eam.pms.filter(p => p.status === "done").length)} icon="check" tone="ok" />
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Panel title="وضعیت برنامه‌های PM" icon="calendar">
              <Donut centerLabel="برنامه PM" onSlice={setDrill} slices={[
                { label: "برنامه‌ریزی‌شده", value: eam.pms.filter(p => p.status === "scheduled").length, color: "var(--info)" },
                { label: "سررسید", value: k.pmDue, color: "var(--warn)" },
                { label: "عقب‌افتاده", value: k.pmOverdue, color: "var(--nok)" },
                { label: "انجام‌شده", value: eam.pms.filter(p => p.status === "done").length, color: "var(--ok)" },
                { label: "در حال اجرا", value: eam.pms.filter(p => p.status === "inprogress").length, color: "var(--acc)" },
              ]} />
            </Panel>
            <Panel title="بیشترین PM به تفکیک تجهیز" icon="chart">
              <HBars unit="برنامه" onPick={setDrill}
                data={Object.entries(eam.pms.reduce<Record<string, number>>((acc, p) => {
                  const n = nameOf(p.eqId); acc[n] = (acc[n] || 0) + 1; return acc;
                }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }))} />
            </Panel>
          </div>
        </div>
      )}

      {tab === "em" && (
        <div className="space-y-4">
          <div className="grid md:grid-cols-4 gap-3">
            <KpiCard title="درخواست باز" value={fa(k.emOpen)} icon="wrench" tone="info" onClick={() => nav("em")} />
            <KpiCard title="بحرانی" value={fa(k.criticalFailures)} icon="flame" tone="nok" />
            <KpiCard title="دستورکار باز" value={fa(k.woOpen)} icon="list" tone="warn" />
            <KpiCard title="ساعت توقف EM" value={fa(fmtNum(eam.ems.reduce((a, e) => a + e.downtimeH, 0)))} icon="timer" tone="nok" />
          </div>
          <Panel title="توزیع مراحل جریان کار" icon="activity">
            <HBars unit="درخواست" onPick={setDrill}
              data={EM_STAGES.map(s => ({ label: EM_STAGE_FA[s], value: eam.ems.filter(e => e.stage === s).length }))} />
          </Panel>
          <Panel title="درخواست‌ها بر پایه واحد درخواست‌کننده" icon="users">
            <Donut centerLabel="درخواست" onSlice={setDrill}
              slices={Object.entries(eam.ems.reduce<Record<string, number>>((acc, e) => { acc[e.unit] = (acc[e.unit] || 0) + 1; return acc; }, {}))
                .map(([label, value], i) => ({ label, value, color: ["var(--acc)", "var(--info)", "var(--ok)", "var(--warn)", "var(--nok)"][i % 5] }))} />
          </Panel>
        </div>
      )}

      {drill && (
        <Panel title={`جزئیات: ${drill}`} icon="search" className="mt-4"
          actions={<Btn size="sm" kind="ghost" onClick={() => setDrill("")}><Icon name="x" size={14} />بستن</Btn>}>
          {(() => {
            const eq = db.equipments.find(e => e.name === drill);
            if (eq) {
              const rows = eam.failures.filter(f => f.eqId === eq.id).slice(-10).reverse();
              return rows.length === 0 ? <Empty title="رخدادی ثبت نشده" /> : (
                <div className="space-y-2">
                  {rows.map(f => (
                    <div key={f.id} className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-line text-xs">
                      <Badge tone={f.planned ? "info" : "nok"}>{f.planned ? "برنامه‌ریزی‌شده" : "اضطراری"}</Badge>
                      <span className="flex-1 truncate">{causeById(eam, f.causeId)?.name}</span>
                      <span className="tabnums text-mut">{fa(f.dateKey)}</span>
                      <span className="tabnums">{fa(fmtNum(f.downtimeH))} ساعت</span>
                      <span className="tabnums">{money(f.cost)}</span>
                    </div>
                  ))}
                  <Btn size="sm" kind="soft" onClick={() => nav("asset", { id: eq.id })}><Icon name="factory" size={14} />صفحه تجهیز</Btn>
                </div>
              );
            }
            const cause = causeRows.find(c => c.name === drill);
            if (cause) return (
              <div className="grid sm:grid-cols-3 gap-3">
                <KpiCard dense title="تعداد رخداد" value={fa(cause.count)} icon="alert" tone="nok" />
                <KpiCard dense title="ساعت توقف" value={fa(fmtNum(cause.hours))} icon="timer" tone="warn" />
                <KpiCard dense title="هزینه" value={money(cause.cost)} icon="database" tone="acc" />
              </div>
            );
            return <Empty title="داده تفصیلی برای این انتخاب موجود نیست" />;
          })()}
        </Panel>
      )}

      <FilterDrawer open={drawer} onClose={() => setDrawer(false)} defs={defs} value={filters}
        onChange={setFilters} onReset={() => setFilters({})}
        extra={<div className="mb-3">
          <label className="lbl">بازه زمانی</label>
          <Seg options={[{ id: "month", label: "ماه" }, { id: "q", label: "سه‌ماه" }, { id: "h", label: "شش‌ماه" }, { id: "year", label: "سال" }]} value={preset} onChange={setPreset} />
        </div>} />
    </div>
  );
}

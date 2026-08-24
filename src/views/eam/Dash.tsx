/* ── داشبورد نقش‌محور (بندهای ۹ تا ۱۴ سند طراحی) ─────────────────
   هر نقش داشبورد اختصاصی خود را می‌بیند: مدیر نت، برنامه‌ریز، تکنسین. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, LineChart, Seg } from "../../components/ui";
import {
  CapacityBar, Empty, Gauge, HBars, KpiCard, PageHeader, Panel, PriorityBadge, PmBadge, EmBadge,
  SkeletonCards, StackBar, useBriefLoading,
} from "../../components/ds";
import { useDB, eqById, can } from "../../lib/store";
import {
  useEam, computeKpis, equipmentKpis, backlogAging, capacityOf, slaRisk, slaPct, money, metaOf,
} from "../../lib/eam-store";
import { EM_STAGES, EM_STAGE_FA } from "../../lib/eam-types";
import { addDays, dateTitle, fa, fmtNum, todayKey, weekdayFull } from "../../lib/jalali";
import type { User } from "../../lib/types";
import type { NavFn } from "./nav";

export default function Dash({ user, nav }: { user: User; nav: NavFn }) {
  const roleDefault = user.role === "technician" ? "tech" : user.role === "engineer" ? "planner" : "manager";
  const [mode, setMode] = useState(roleDefault);

  const views = [
    { id: "manager", label: "مدیر نت" },
    { id: "planner", label: "برنامه‌ریز" },
    { id: "tech", label: "تکنسین" },
  ].filter(v => user.role === "technician" ? v.id === "tech" : true);

  return (
    <div>
      <PageHeader
        title={`سلام ${user.name.split(" ")[0]}`}
        subtitle={`${weekdayFull(todayKey())} ${fa(dateTitle(todayKey()))} — نمای ${views.find(v => v.id === mode)?.label}`}
        icon="dashboard"
        actions={views.length > 1 ? <Seg options={views.map(v => ({ id: v.id, label: v.label }))} value={mode} onChange={setMode} /> : undefined}
      />
      {mode === "manager" && <Manager nav={nav} />}
      {mode === "planner" && <Planner nav={nav} />}
      {mode === "tech" && <Tech user={user} nav={nav} />}
    </div>
  );
}

/* ── داشبورد مدیر نت (بند ۱۰) ── */
function Manager({ nav }: { nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  const [days, setDays] = useState("180");
  const loading = useBriefLoading([days]);
  const k = useMemo(() => computeKpis(eam, Number(days)), [eam, days]);
  const eqk = useMemo(() => equipmentKpis(eam), [eam]);
  const aging = useMemo(() => backlogAging(eam), [eam]);
  const risks = useMemo(() => slaRisk(eam).slice(0, 6), [eam]);

  const nameOf = (id: string) => eqById(db, id)?.name || "—";
  const worstMttr = [...eqk].sort((a, b) => b.mttr - a.mttr).slice(0, 6);
  const worstAvail = [...eqk].sort((a, b) => a.availability - b.availability).slice(0, 6);

  /* روند خرابی و توقف در ۸ بازه زمانی */
  const trend = useMemo(() => {
    const labels: string[] = [], fails: number[] = [], down: number[] = [];
    for (let i = 7; i >= 0; i--) {
      const to = addDays(todayKey(), -i * 22), from = addDays(to, -22);
      const rows = eam.failures.filter(f => f.dateKey > from && f.dateKey <= to);
      labels.push(to.slice(5).replace("/", "/"));
      fails.push(rows.length);
      down.push(Number(rows.reduce((a, f) => a + f.downtimeH, 0).toFixed(0)));
    }
    return { labels, fails, down };
  }, [eam]);

  const causeSplit = useMemo(() => {
    const g: Record<string, number> = { mechanical: 0, electrical: 0, operational: 0, external: 0 };
    eam.failures.forEach(f => {
      const c = eam.causes.find(x => x.id === f.causeId);
      if (c) g[c.group]++;
    });
    return [
      { label: "مکانیکی", value: g.mechanical, color: "var(--acc)" },
      { label: "برقی", value: g.electrical, color: "var(--info)" },
      { label: "بهره‌برداری", value: g.operational, color: "var(--warn)" },
      { label: "بیرونی", value: g.external, color: "var(--nok)" },
    ];
  }, [eam]);

  if (loading) return <SkeletonCards count={8} height="h-28" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="t-label text-mut">شاخص‌های کلیدی نگهداری و تعمیرات</span>
        <Seg options={[{ id: "30", label: "۳۰ روز" }, { id: "90", label: "۹۰ روز" }, { id: "180", label: "۶ ماه" }]} value={days} onChange={setDays} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        <KpiCard title="تجهیزات فعال" value={fa(k.activeEquipment)} icon="factory" tone="ok" period={`${fa(days)} روز`} onClick={() => nav("assets")} />
        <KpiCard title="تجهیزات بحرانی" value={fa(k.criticalEquipment)} icon="flame" tone="nok" onClick={() => nav("assets", { crit: "critical" })} />
        <KpiCard title="PM سررسید" value={fa(k.pmDue)} icon="calendar" tone="warn" onClick={() => nav("pm", { status: "due" })} />
        <KpiCard title="PM عقب‌افتاده" value={fa(k.pmOverdue)} icon="alert" tone="nok" onClick={() => nav("pm", { status: "overdue" })} />
        <KpiCard title="پایبندی به PM" value={fa(fmtNum(k.pmCompliance))} unit="%" icon="check" tone="ok" onClick={() => nav("pm")} />
        <KpiCard title="EM باز" value={fa(k.emOpen)} icon="wrench" tone="info" onClick={() => nav("em")} />
        <KpiCard title="خرابی بحرانی" value={fa(k.criticalFailures)} icon="flame" tone="nok" onClick={() => nav("em", { priority: "critical" })} />
        <KpiCard title="Backlog" value={fa(k.backlog)} icon="list" tone="warn" onClick={() => nav("analytics", { tab: "backlog" })} />
        <KpiCard title="زمان توقف" value={fa(fmtNum(k.downtimeH))} unit="ساعت" icon="timer" tone="nok" onClick={() => nav("analytics", { tab: "downtime" })} />
        <KpiCard title="MTTR" value={fa(fmtNum(k.mttr))} unit="ساعت" icon="wrench" tone="warn" onClick={() => nav("analytics", { tab: "mttr" })} />
        <KpiCard title="MTBF" value={fa(fmtNum(k.mtbf))} unit="ساعت" icon="activity" tone="info" onClick={() => nav("analytics", { tab: "mtbf" })} />
        <KpiCard title="هزینه نگهداری" value={money(k.cost)} icon="database" tone="acc" onClick={() => nav("analytics", { tab: "cost" })} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="دسترسی‌پذیری تجهیزات" icon="gauge">
          <div className="flex flex-col items-center gap-3">
            <Gauge value={k.availability} label="Availability" tone={k.availability > 95 ? "var(--ok)" : k.availability > 90 ? "var(--warn)" : "var(--nok)"} />
            <div className="w-full">
              <StackBar parts={[
                { label: "کارکرد", value: Math.round(k.availability), color: "var(--ok)" },
                { label: "توقف", value: Math.round(100 - k.availability), color: "var(--nok)" },
              ]} />
            </div>
          </div>
        </Panel>

        <Panel title="روند خرابی و توقف" icon="chart" className="lg:col-span-2">
          <LineChart labels={trend.labels.map(l => fa(l))} series={[
            { name: "تعداد خرابی", color: "var(--nok)", points: trend.fails },
            { name: "ساعت توقف", color: "var(--acc)", points: trend.down },
          ]} />
        </Panel>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="بیشترین MTTR" icon="timer">
          <HBars unit="ساعت" tone="var(--nok)"
            data={worstMttr.map(e => ({ label: nameOf(e.eqId), value: e.mttr, sub: `${fa(e.failures)} خرابی — ${fa(fmtNum(e.downtimeH))} ساعت توقف` }))}
            onPick={() => nav("analytics", { tab: "mttr" })} />
        </Panel>
        <Panel title="کمترین دسترسی‌پذیری" icon="gauge">
          <HBars unit="%" tone="var(--warn)"
            data={worstAvail.map(e => ({ label: nameOf(e.eqId), value: e.availability, sub: `MTBF ${fa(fmtNum(e.mtbf))} ساعت` }))}
            onPick={() => nav("analytics", { tab: "availability" })} />
        </Panel>
        <Panel title="سنین Backlog" icon="list">
          <HBars unit="کار" tone="var(--acc)" data={aging.map(a => ({ label: a.label, value: a.count }))}
            onPick={() => nav("analytics", { tab: "backlog" })} />
          <div className="mt-4 pt-3 border-t border-line">
            <StackBar parts={causeSplit} />
          </div>
        </Panel>
      </div>

      <Panel title="ریسک نقض SLA" icon="alert"
        actions={<Btn size="sm" kind="ghost" onClick={() => nav("em")}>مشاهده همه<Icon name="back" size={14} /></Btn>}>
        {risks.length === 0 ? <Empty title="هیچ درخواستی در ریسک SLA نیست" icon="check" /> : (
          <div className="space-y-2.5">
            {risks.map(e => {
              const pct = slaPct(e);
              return (
                <button key={e.id} onClick={() => nav("em", { open: e.id })} className="w-full text-right card p-3 card-h">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <PriorityBadge value={e.priority} />
                    <span className="text-sm font-bold truncate">{e.title}</span>
                    <span className="text-[11px] text-mut">{eqById(db, e.eqId)?.name}</span>
                    <span className="mr-auto tabnums text-xs font-bold" style={{ color: pct >= 100 ? "var(--nok)" : "var(--warn)" }}>{fa(pct)}% SLA</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-panel2 overflow-hidden">
                    <div className="h-full transition-all" style={{ width: `${Math.min(100, pct)}%`, background: pct >= 100 ? "var(--nok)" : "var(--warn)" }} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title="وضعیت جریان کار تعمیرات اضطراری" icon="activity" pad={false}>
        <div className="grid grid-cols-3 md:grid-cols-5 xl:grid-cols-9 divide-x divide-line" style={{ direction: "rtl" }}>
          {EM_STAGES.map(s => {
            const n = eam.ems.filter(e => e.stage === s).length;
            return (
              <button key={s} onClick={() => nav("em", { stage: s })} className="p-3 text-center hover:bg-panel2 transition-colors">
                <div className="font-disp text-2xl tabnums">{fa(n)}</div>
                <div className="text-[10.5px] text-mut mt-0.5">{EM_STAGE_FA[s]}</div>
              </button>
            );
          })}
        </div>
      </Panel>

      {can("equipment:view") && (
        <Panel title="تجهیزات بحرانی نیازمند توجه" icon="flame">
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {db.equipments.filter(e => metaOf(eam, e.id)?.criticality === "critical").slice(0, 6).map(e => {
              const kk = eqk.find(x => x.eqId === e.id);
              const meta = metaOf(eam, e.id);
              return (
                <button key={e.id} onClick={() => nav("asset", { id: e.id })} className="card card-h p-3.5 text-right">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-sm truncate">{e.name}</span>
                    <Badge tone="nok">بحرانی</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div><div className="tabnums font-disp text-lg">{fa(fmtNum(kk?.availability || 0))}%</div><div className="text-[10px] text-mut">دسترسی</div></div>
                    <div><div className="tabnums font-disp text-lg">{fa(fmtNum(kk?.mttr || 0))}</div><div className="text-[10px] text-mut">MTTR</div></div>
                    <div><div className="tabnums font-disp text-lg">{fa(kk?.failures || 0)}</div><div className="text-[10px] text-mut">خرابی</div></div>
                  </div>
                  <div className="text-[10.5px] text-mut mt-2 pt-2 border-t border-line flex items-center gap-1.5">
                    <Icon name="calendar" size={12} />PM بعدی: {meta?.nextPmKey ? fa(meta.nextPmKey) : "—"}
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ── داشبورد برنامه‌ریز (بند ۱۱) ── */
function Planner({ nav }: { nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  const today = todayKey();
  const cap = useMemo(() => capacityOf(eam, today), [eam, today]);
  const over = cap.filter(c => c.over);
  const todayPms = eam.pms.filter(p => p.dueKey === today);
  const duePms = eam.pms.filter(p => p.status === "due" || p.status === "overdue");
  const noTech = eam.ems.filter(e => !e.techId && e.stage !== "closed" && e.stage !== "done");
  const noParts = eam.ems.filter(e => e.stage === "waiting");
  const risks = slaRisk(eam);

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const key = addDays(today, i);
    return {
      key,
      pms: eam.pms.filter(p => p.dueKey === key),
      load: capacityOf(eam, key).reduce((a, c) => a + c.used, 0),
    };
  }), [eam, today]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard dense title="PM امروز" value={fa(todayPms.length)} icon="calendar" tone="acc" onClick={() => nav("pm", { view: "calendar" })} />
        <KpiCard dense title="PM سررسید" value={fa(duePms.length)} icon="clock" tone="warn" onClick={() => nav("pm", { status: "due" })} />
        <KpiCard dense title="بدون تکنسین" value={fa(noTech.length)} icon="user" tone="nok" onClick={() => nav("planning")} />
        <KpiCard dense title="در انتظار قطعه" value={fa(noParts.length)} icon="box" tone="nok" onClick={() => nav("parts")} />
        <KpiCard dense title="ریسک SLA" value={fa(risks.length)} icon="alert" tone="warn" onClick={() => nav("em")} />
        <KpiCard dense title="اضافه‌بار نفرات" value={fa(over.length)} icon="users" tone={over.length ? "nok" : "ok"} onClick={() => nav("planning")} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="ظرفیت تیم — امروز" icon="users"
          actions={<Btn size="sm" kind="ghost" onClick={() => nav("planning")}>تخته برنامه‌ریزی<Icon name="back" size={14} /></Btn>}>
          <div className="space-y-3.5">
            {cap.map(c => (
              <CapacityBar key={c.personId} pct={c.pct} over={c.over} label={c.name}
                hint={`${fa(fmtNum(c.used))} از ${fa(c.capacity)} ساعت — ${fa(c.items.length)} کار`} />
            ))}
          </div>
        </Panel>

        <Panel title="نمای هفته آینده" icon="calendar">
          <div className="space-y-2">
            {week.map(w => (
              <button key={w.key} onClick={() => nav("pm", { view: "calendar", date: w.key })}
                className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-right transition-colors hover:bg-panel2 ${w.key === today ? "border-acc/40 bg-acc/8" : "border-line"}`}>
                <span className="w-16 shrink-0 text-[11px] text-mut">{weekdayFull(w.key)}</span>
                <span className="tabnums text-xs shrink-0">{fa(w.key.slice(5))}</span>
                <span className="flex-1 flex gap-1 items-center">
                  {w.pms.slice(0, 8).map(p => <i key={p.id} className="w-2 h-2 rounded-full" style={{ background: p.status === "overdue" ? "var(--nok)" : p.status === "due" ? "var(--warn)" : "var(--info)" }} />)}
                </span>
                <span className="text-[11px] text-mut tabnums">{fa(w.pms.length)} PM</span>
                <span className="text-[11px] tabnums font-bold" style={{ color: w.load > cap.length * 8 ? "var(--nok)" : "var(--mut)" }}>{fa(fmtNum(w.load))} ساعت</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="کارهای بدون تکنسین" icon="user"
          actions={<Badge tone="nok">{fa(noTech.length)}</Badge>}>
          {noTech.length === 0 ? <Empty title="همه کارها تخصیص یافته‌اند" icon="check" /> : (
            <div className="space-y-2">
              {noTech.slice(0, 7).map(e => (
                <button key={e.id} onClick={() => nav("em", { open: e.id })} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-line hover:bg-panel2 text-right">
                  <PriorityBadge value={e.priority} />
                  <span className="text-xs flex-1 truncate">{e.title}</span>
                  <span className="text-[11px] text-mut truncate">{eqById(db, e.eqId)?.name}</span>
                  <EmBadge value={e.stage} />
                </button>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="PM های سررسید و عقب‌افتاده" icon="alert"
          actions={<Btn size="sm" kind="ghost" onClick={() => nav("pm", { status: "overdue" })}>همه<Icon name="back" size={14} /></Btn>}>
          {duePms.length === 0 ? <Empty title="PM عقب‌افتاده‌ای وجود ندارد" icon="check" /> : (
            <div className="space-y-2">
              {duePms.slice(0, 7).map(p => (
                <button key={p.id} onClick={() => nav("pm", { open: p.id })} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-line hover:bg-panel2 text-right">
                  <PmBadge value={p.status} />
                  <span className="text-xs flex-1 truncate">{p.title}</span>
                  <span className="text-[11px] text-mut truncate">{eqById(db, p.eqId)?.name}</span>
                  <span className="tabnums text-[11px] text-mut">{fa(p.dueKey.slice(5))}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ── داشبورد تکنسین (بند ۱۲) — ساده، بزرگ، موبایل‌محور ── */
function Tech({ user, nav }: { user: User; nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  const today = todayKey();
  const mine = eam.assignments.filter(a => a.personId === user.id && a.dateKey === today);
  const myEms = eam.ems.filter(e => e.techId === user.id && e.stage !== "closed");
  const myPms = eam.pms.filter(p => p.techId === user.id && p.status !== "done");
  const used = mine.reduce((a, x) => a + x.hours, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <KpiCard title="کارهای امروز" value={fa(mine.length)} icon="clipboard" tone="acc" onClick={() => nav("planning")} />
        <KpiCard title="بار کاری" value={fa(fmtNum(used))} unit="از ۸ ساعت" icon="timer" tone={used > 8 ? "nok" : "ok"} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Btn kind="primary" className="!py-5 !flex-col !gap-1.5" onClick={() => nav("control")}>
          <Icon name="clipboard" size={26} /><span className="text-sm">کنترل روزانه</span>
        </Btn>
        <Btn kind="soft" className="!py-5 !flex-col !gap-1.5" onClick={() => nav("em", { create: 1 })}>
          <Icon name="alert" size={26} /><span className="text-sm">ثبت خرابی</span>
        </Btn>
        <Btn kind="soft" className="!py-5 !flex-col !gap-1.5" onClick={() => nav("assets", { scan: 1 })}>
          <Icon name="scan" size={26} /><span className="text-sm">اسکن QR تجهیز</span>
        </Btn>
        <Btn kind="soft" className="!py-5 !flex-col !gap-1.5" onClick={() => nav("pm")}>
          <Icon name="wrench" size={26} /><span className="text-sm">کارهای PM</span>
        </Btn>
      </div>

      <Panel title="برنامه امروز من" icon="calendar">
        {mine.length === 0 ? <Empty title="برای امروز کاری به شما تخصیص نیافته" sub="در صورت نیاز با برنامه‌ریز نت تماس بگیرید" icon="check" /> : (
          <div className="space-y-2.5">
            {mine.sort((a, b) => a.from.localeCompare(b.from)).map(a => (
              <button key={a.id} onClick={() => nav(a.refType === "pm" ? "pm" : "em", { open: a.refId })}
                className="w-full card card-h p-3.5 text-right flex items-center gap-3">
                <span className="shrink-0 text-center">
                  <span className="block font-disp text-xl tabnums" dir="ltr">{a.from}</span>
                  <span className="block text-[10px] text-mut">{fa(a.hours)} ساعت</span>
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold truncate">{a.title}</span>
                  <span className="block text-[11px] text-mut truncate">{eqById(db, eam.pms.find(p => p.id === a.refId)?.eqId || eam.ems.find(e => e.id === a.refId)?.eqId || "")?.name || "—"}</span>
                </span>
                <PriorityBadge value={a.priority} />
                <Icon name="back" size={16} className="text-mut" />
              </button>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="درخواست‌های تعمیر من" icon="wrench">
          {myEms.length === 0 ? <Empty title="درخواست بازی ندارید" icon="check" /> : (
            <div className="space-y-2">
              {myEms.map(e => (
                <button key={e.id} onClick={() => nav("em", { open: e.id })} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-line hover:bg-panel2 text-right">
                  <EmBadge value={e.stage} />
                  <span className="text-xs flex-1 truncate">{e.title}</span>
                  <PriorityBadge value={e.priority} />
                </button>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="PM های من" icon="calendar">
          {myPms.length === 0 ? <Empty title="PM بازی ندارید" icon="check" /> : (
            <div className="space-y-2">
              {myPms.slice(0, 8).map(p => (
                <button key={p.id} onClick={() => nav("pm", { open: p.id })} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-line hover:bg-panel2 text-right">
                  <PmBadge value={p.status} />
                  <span className="text-xs flex-1 truncate">{p.title}</span>
                  <span className="tabnums text-[11px] text-mut">{fa(p.dueKey.slice(5))}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

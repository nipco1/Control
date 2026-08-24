/* ── تخته برنامه‌ریزی (بندهای ۳۰ تا ۳۴ سند طراحی) ─────────────────
   Drag & Drop تخصیص کار به نفرات، نمایش ظرفیت، کنترل تعارض و تقویم شیفت. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, JDatePicker, Seg } from "../../components/ui";
import {
  CapacityBar, Empty, KpiCard, PageHeader, Panel, PriorityBadge, EmBadge, PmBadge,
} from "../../components/ds";
import { useDB, eqById, toast, uid } from "../../lib/store";
import { useEam, mutateEam, moveAssignment, capacityOf } from "../../lib/eam-store";
import type { Assignment, Priority } from "../../lib/eam-types";
import { addDays, dateTitle, fa, fmtNum, todayKey, weekdayFull } from "../../lib/jalali";
import type { NavFn } from "./nav";

const SLOTS = ["07:00", "09:00", "11:00", "13:00", "15:00", "17:00", "19:00", "21:00"];

interface Pending { kind: "pm" | "em"; id: string; title: string; hours: number; priority: Priority; eqId: string }

export default function Planning({ nav }: { nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  const [date, setDate] = useState(todayKey());
  const [mode, setMode] = useState("board");
  const [drag, setDrag] = useState<{ type: "pending" | "assignment"; payload: Pending | Assignment } | null>(null);
  const [hover, setHover] = useState<string>("");

  const cap = useMemo(() => capacityOf(eam, date), [eam, date]);
  const people = cap;

  /* کارهای بدون تخصیص در تاریخ انتخابی */
  const pending: Pending[] = useMemo(() => {
    const assigned = new Set(eam.assignments.filter(a => a.dateKey === date).map(a => a.refId));
    const pms = eam.pms
      .filter(p => p.dueKey <= date && p.status !== "done" && p.status !== "cancelled" && !assigned.has(p.id))
      .map<Pending>(p => ({ kind: "pm", id: p.id, title: p.title, hours: p.estHours, priority: "normal", eqId: p.eqId }));
    const ems = eam.ems
      .filter(e => !["done", "closed"].includes(e.stage) && !assigned.has(e.id))
      .map<Pending>(e => ({ kind: "em", id: e.id, title: e.title, hours: Math.max(1, Math.round(e.repairH || 2)), priority: e.priority, eqId: e.eqId }));
    return [...ems, ...pms].slice(0, 30);
  }, [eam, date]);

  const assign = (personId: string, from: string) => {
    setHover("");
    if (!drag) return;
    const person = people.find(p => p.personId === personId);
    if (!person) return;

    if (drag.type === "assignment") {
      const a = drag.payload as Assignment;
      const clash = eam.assignments.some(x => x.id !== a.id && x.personId === personId && x.dateKey === date && x.from === from);
      if (clash) { toast("در این بازه زمانی کار دیگری تخصیص یافته است", "err"); setDrag(null); return; }
      moveAssignment(a.id, personId, from);
      toast("تخصیص جابه‌جا شد", "ok");
    } else {
      const p = drag.payload as Pending;
      const clash = eam.assignments.some(x => x.personId === personId && x.dateKey === date && x.from === from);
      if (clash) { toast("این بازه پر است؛ بازه دیگری انتخاب کنید", "err"); setDrag(null); return; }
      if (person.used + p.hours > person.capacity) toast(`هشدار: ${person.name} با این تخصیص از ظرفیت شیفت عبور می‌کند`, "info");
      mutateEam(d => {
        d.assignments.push({
          id: uid(), personId, dateKey: date, from, hours: p.hours,
          refType: p.kind, refId: p.id, title: p.title, priority: p.priority,
        });
        if (p.kind === "em") { const em = d.ems.find(e => e.id === p.id); if (em) { em.techId = personId; if (em.stage === "approved" || em.stage === "new") em.stage = "assigned"; } }
        if (p.kind === "pm") { const pm = d.pms.find(x => x.id === p.id); if (pm) pm.techId = personId; }
      }, { action: "INSERT", entity: "Assignment", detail: `تخصیص «${p.title}»` });
      toast(`«${p.title}» تخصیص یافت`, "ok");
    }
    setDrag(null);
  };

  const remove = (a: Assignment) => {
    mutateEam(d => { d.assignments = d.assignments.filter(x => x.id !== a.id); },
      { action: "DELETE", entity: "Assignment", detail: `حذف تخصیص «${a.title}»` });
    toast("تخصیص حذف شد", "ok");
  };

  const totalLoad = people.reduce((a, p) => a + p.used, 0);
  const totalCap = people.reduce((a, p) => a + p.capacity, 0);

  return (
    <div>
      <PageHeader title="تخته برنامه‌ریزی" icon="users"
        breadcrumb={["سامانه نت", "برنامه‌ریزی"]}
        subtitle="کارها را با کشیدن و رها کردن به نفرات و بازه‌های زمانی تخصیص دهید"
        actions={<>
          <div className="w-44"><JDatePicker value={date} onChange={setDate} small /></div>
          <Seg options={[{ id: "board", label: "تخصیص" }, { id: "capacity", label: "ظرفیت" }, { id: "shift", label: "تقویم شیفت" }]} value={mode} onChange={setMode} />
        </>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <KpiCard dense title="بار کاری روز" value={fa(fmtNum(totalLoad))} unit={`از ${fa(totalCap)} ساعت`} icon="timer" tone="acc" />
        <KpiCard dense title="کارهای بدون تخصیص" value={fa(pending.length)} icon="list" tone="warn" />
        <KpiCard dense title="نفرات دارای اضافه‌بار" value={fa(people.filter(p => p.over).length)} icon="alert" tone={people.some(p => p.over) ? "nok" : "ok"} />
        <KpiCard dense title="بهره‌وری ظرفیت" value={fa(Math.round((totalLoad / Math.max(1, totalCap)) * 100))} unit="%" icon="gauge" tone="info" />
      </div>

      {mode === "board" && (
        <div className="grid lg:grid-cols-[300px_1fr] gap-4">
          <Panel title="کارهای بدون تخصیص" icon="list" className="self-start">
            <div className="space-y-2 max-h-[560px] overflow-y-auto">
              {pending.length === 0 ? <Empty title="همه کارها تخصیص یافته‌اند" icon="check" /> : pending.map(p => (
                <article key={`${p.kind}-${p.id}`} draggable
                  onDragStart={() => setDrag({ type: "pending", payload: p })}
                  onDragEnd={() => setDrag(null)}
                  onClick={() => nav(p.kind === "pm" ? "pm" : "em", { open: p.id })}
                  className="board-card">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <Badge tone={p.kind === "pm" ? "info" : "warn"}>{p.kind === "pm" ? "PM" : "EM"}</Badge>
                    {p.kind === "em" && <PriorityBadge value={p.priority} />}
                    <span className="mr-auto tabnums text-[10px] text-mut">{fa(p.hours)} ساعت</span>
                  </div>
                  <p className="text-xs font-bold leading-5">{p.title}</p>
                  <p className="text-[10.5px] text-mut mt-1 flex items-center gap-1"><Icon name="factory" size={11} />{eqById(db, p.eqId)?.name}</p>
                </article>
              ))}
            </div>
          </Panel>

          <Panel title={`تخصیص نفرات — ${weekdayFull(date)} ${fa(dateTitle(date))}`} icon="calendar" pad={false}>
            <div className="overflow-x-auto p-3">
              <table className="w-full" style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th className="text-right text-[11px] text-mut font-bold p-2 w-36">نفر</th>
                    {SLOTS.map(s => <th key={s} className="text-[11px] text-mut font-bold p-2 tabnums" dir="ltr">{s}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {people.map(p => (
                    <tr key={p.personId}>
                      <td className="p-2 align-top">
                        <div className="text-xs font-bold truncate">{p.name}</div>
                        <div className={`text-[10px] tabnums ${p.over ? "text-nok" : "text-mut"}`}>{fa(fmtNum(p.used))}/{fa(p.capacity)} ساعت</div>
                      </td>
                      {SLOTS.map(slot => {
                        const items = eam.assignments.filter(a => a.personId === p.personId && a.dateKey === date && a.from === slot);
                        const key = `${p.personId}|${slot}`;
                        return (
                          <td key={slot} className="p-1 align-top"
                            onDragOver={e => { e.preventDefault(); setHover(key); }}
                            onDragLeave={() => setHover(h => h === key ? "" : h)}
                            onDrop={() => assign(p.personId, slot)}>
                            <div className={`min-h-[68px] rounded-lg border border-dashed p-1 transition-colors ${hover === key ? "border-acc bg-acc/8" : "border-line"}`}>
                              {items.map(a => (
                                <div key={a.id} draggable
                                  onDragStart={() => setDrag({ type: "assignment", payload: a })}
                                  onDragEnd={() => setDrag(null)}
                                  className="board-card !p-1.5 mb-1">
                                  <div className="flex items-center gap-1">
                                    <Badge tone={a.refType === "pm" ? "info" : "warn"}>{a.refType === "pm" ? "PM" : "EM"}</Badge>
                                    <button onClick={() => remove(a)} className="mr-auto text-mut hover:text-nok"><Icon name="x" size={11} /></button>
                                  </div>
                                  <p className="text-[10.5px] leading-4 mt-1 line-clamp-2">{a.title}</p>
                                  <p className="text-[9.5px] text-mut tabnums mt-0.5">{fa(a.hours)} ساعت</p>
                                </div>
                              ))}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {mode === "capacity" && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Panel title="ظرفیت نفرات — روز انتخابی" icon="users">
            <div className="space-y-3.5">
              {people.map(p => (
                <CapacityBar key={p.personId} pct={p.pct} over={p.over} label={p.name}
                  hint={`${fa(p.items.length)} کار — ${fa(fmtNum(p.used))} از ${fa(p.capacity)} ساعت`} />
              ))}
            </div>
          </Panel>
          <Panel title="ظرفیت هفته آینده" icon="chart">
            <div className="space-y-3.5">
              {Array.from({ length: 7 }, (_, i) => addDays(date, i)).map(k => {
                const c = capacityOf(eam, k);
                const used = c.reduce((a, x) => a + x.used, 0);
                const total = c.reduce((a, x) => a + x.capacity, 0) || 1;
                const pct = Math.round((used / total) * 100);
                return <CapacityBar key={k} pct={pct} over={pct > 100} label={`${weekdayFull(k)} ${fa(k.slice(5))}`}
                  hint={`${fa(fmtNum(used))} از ${fa(total)} ساعت`} />;
              })}
            </div>
          </Panel>
        </div>
      )}

      {mode === "shift" && (
        <Panel title="تقویم شیفت تیم‌ها" icon="calendar" pad={false}>
          <div className="overflow-x-auto p-3">
            <table className="w-full" style={{ minWidth: 700 }}>
              <thead>
                <tr>
                  <th className="text-right text-[11px] text-mut p-2 w-40">تیم / شیفت</th>
                  {Array.from({ length: 7 }, (_, i) => addDays(date, i)).map(k => (
                    <th key={k} className="text-[11px] text-mut p-2">{weekdayFull(k)}<div className="tabnums font-normal">{fa(k.slice(5))}</div></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {eam.teams.map(t => {
                  const shift = db.shifts.find(s => s.id === t.shiftId);
                  return (
                    <tr key={t.id}>
                      <td className="p-2">
                        <div className="text-xs font-bold">{t.name}</div>
                        <div className="text-[10px] text-mut tabnums" dir="ltr">{shift?.from} - {shift?.to}</div>
                        <div className="text-[10px] text-mut">{fa(t.memberIds.length)} نفر</div>
                      </td>
                      {Array.from({ length: 7 }, (_, i) => addDays(date, i)).map(k => {
                        const items = eam.assignments.filter(a => a.dateKey === k && t.memberIds.includes(a.personId));
                        const hrs = items.reduce((s, x) => s + x.hours, 0);
                        const capH = t.memberIds.length * 8;
                        return (
                          <td key={k} className="p-1.5">
                            <div className={`rounded-lg border p-2 text-center ${hrs > capH ? "border-nok/45 bg-nok/8" : hrs > 0 ? "border-line bg-panel2" : "border-line"}`}>
                              <div className="font-disp text-base tabnums">{fa(items.length)}</div>
                              <div className="text-[9.5px] text-mut tabnums">{fa(fmtNum(hrs))}/{fa(capH)} ساعت</div>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel title="تخصیص‌های امروز" icon="clipboard" className="mt-4">
        {eam.assignments.filter(a => a.dateKey === date).length === 0 ? <Empty title="تخصیصی برای این روز ثبت نشده" icon="calendar" /> : (
          <div className="space-y-2">
            {eam.assignments.filter(a => a.dateKey === date).sort((a, b) => a.from.localeCompare(b.from)).map(a => {
              const pm = eam.pms.find(p => p.id === a.refId);
              const em = eam.ems.find(e => e.id === a.refId);
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-line">
                  <span className="tabnums text-xs font-bold w-14" dir="ltr">{a.from}</span>
                  {pm && <PmBadge value={pm.status} />}
                  {em && <EmBadge value={em.stage} />}
                  <span className="text-xs flex-1 min-w-0 truncate">{a.title}</span>
                  <span className="text-[11px] text-mut">{people.find(p => p.personId === a.personId)?.name}</span>
                  <span className="text-[11px] text-mut tabnums">{fa(a.hours)} ساعت</span>
                  <button onClick={() => remove(a)} className="text-mut hover:text-nok"><Icon name="trash" size={14} /></button>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

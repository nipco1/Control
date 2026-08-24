/* ── ماژول تعمیرات اضطراری EM (بندهای ۲۶ تا ۲۹ سند طراحی) ─────────
   کانبان ۹ مرحله‌ای با Drag & Drop، اولویت‌بندی، SLA و ثبت درخواست. */
import { useMemo, useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, Confirm, Field, Seg, Select } from "../../components/ui";
import {
  DataTable, Drawer, Empty, EmBadge, KpiCard, PageHeader, Panel, PriorityBadge, Timeline, Toolbar, type Column,
} from "../../components/ds";
import { useDB, eqById, userById, getSessionUser, toast, uid } from "../../lib/store";
import { useEam, mutateEam, moveEmStage, slaPct, causeById, money } from "../../lib/eam-store";
import {
  EM_STAGES, EM_STAGE_FA, PRIORITY_FA, type EmRequest, type EmStage, type Priority,
} from "../../lib/eam-types";
import { fa, fmtNum, nowHM, todayKey } from "../../lib/jalali";
import type { NavFn, NavParams } from "./nav";

const SLA_BY_PRIORITY: Record<Priority, number> = { critical: 4, urgent: 8, high: 24, normal: 48, low: 96 };

export default function Em({ nav, params }: { nav: NavFn; params: NavParams }) {
  const db = useDB();
  const eam = useEam();
  const [view, setView] = useState("board");
  const [q, setQ] = useState("");
  const [priority, setPriority] = useState(String(params.priority || ""));
  const [stage, setStage] = useState(String(params.stage || ""));
  const [open, setOpen] = useState(String(params.open || ""));
  const [create, setCreate] = useState(Boolean(params.create));
  const [drag, setDrag] = useState<string | null>(null);
  const [dropCol, setDropCol] = useState<EmStage | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; to: EmStage } | null>(null);

  const rows = eam.ems.filter(e => {
    const text = `${e.title} ${e.code} ${eqById(db, e.eqId)?.name || ""}`.toLowerCase();
    return (!q || text.includes(q.toLowerCase())) && (!priority || e.priority === priority) && (!stage || e.stage === stage);
  });

  const openStages: EmStage[] = ["new", "review", "approved", "assigned", "inprogress", "waiting", "test"];
  const kpis = {
    open: eam.ems.filter(e => openStages.includes(e.stage)).length,
    critical: eam.ems.filter(e => e.priority === "critical" && openStages.includes(e.stage)).length,
    waiting: eam.ems.filter(e => e.stage === "waiting").length,
    breach: eam.ems.filter(e => openStages.includes(e.stage) && slaPct(e) >= 100).length,
    downtime: eam.ems.reduce((a, e) => a + e.downtimeH, 0),
  };

  const drop = (to: EmStage) => {
    setDropCol(null);
    if (!drag) return;
    const em = eam.ems.find(e => e.id === drag);
    setDrag(null);
    if (!em || em.stage === to) return;
    /* تأیید فقط برای عملیات خطرناک (بند ۵۰) */
    if (to === "closed" || to === "approved") setConfirm({ id: em.id, to });
    else { moveEmStage(em.id, to); toast(`«${em.title}» به مرحله ${EM_STAGE_FA[to]} منتقل شد`, "ok"); }
  };

  const cols: Column<EmRequest>[] = [
    { key: "code", label: "کد", sortValue: r => r.code, render: r => <span className="tabnums text-xs" dir="ltr">{r.code}</span> },
    { key: "title", label: "شرح خرابی", sortValue: r => r.title, render: r => <span className="font-bold text-[13px]">{r.title}</span> },
    { key: "eq", label: "تجهیز", sortValue: r => eqById(db, r.eqId)?.name || "", render: r => <span className="text-xs text-mut">{eqById(db, r.eqId)?.name}</span> },
    { key: "pr", label: "اولویت", sortValue: r => r.priority, render: r => <PriorityBadge value={r.priority} /> },
    { key: "st", label: "مرحله", sortValue: r => r.stage, render: r => <EmBadge value={r.stage} /> },
    { key: "sla", label: "SLA", sortValue: r => slaPct(r), render: r => {
      const p = slaPct(r);
      return <span className={`tabnums text-xs font-bold ${p >= 100 ? "text-nok" : p >= 75 ? "text-warn" : "text-ok"}`}>{fa(p)}%</span>;
    } },
    { key: "tech", label: "تکنسین", render: r => <span className="text-xs">{r.techId ? userById(db, r.techId)?.name : <span className="text-nok">تخصیص نیافته</span>}</span>, hideMobile: true },
    { key: "dt", label: "توقف", sortValue: r => r.downtimeH, render: r => <span className="tabnums text-xs">{fa(fmtNum(r.downtimeH))} ساعت</span>, hideMobile: true },
  ];

  const em = eam.ems.find(e => e.id === open);

  return (
    <div>
      <PageHeader title="تعمیرات اضطراری (EM)" icon="wrench"
        breadcrumb={["سامانه نت", "EM"]}
        subtitle="جریان کار ۹ مرحله‌ای درخواست تا بستن کار"
        actions={<>
          <Seg options={[{ id: "board", label: "کانبان" }, { id: "list", label: "فهرست" }]} value={view} onChange={setView} />
          <Btn kind="primary" onClick={() => setCreate(true)}><Icon name="plus" size={16} />ثبت درخواست</Btn>
        </>} />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
        <KpiCard dense title="درخواست باز" value={fa(kpis.open)} icon="wrench" tone="info" />
        <KpiCard dense title="بحرانی" value={fa(kpis.critical)} icon="flame" tone="nok" onClick={() => setPriority("critical")} />
        <KpiCard dense title="انتظار قطعه" value={fa(kpis.waiting)} icon="box" tone="warn" onClick={() => setStage("waiting")} />
        <KpiCard dense title="نقض SLA" value={fa(kpis.breach)} icon="alert" tone="nok" />
        <KpiCard dense title="مجموع توقف" value={fa(fmtNum(kpis.downtime))} unit="ساعت" icon="timer" tone="acc" />
      </div>

      <Toolbar search={q} onSearch={setQ} placeholder="جست‌وجوی شرح خرابی، کد یا تجهیز…">
        <Select value={priority} onChange={setPriority} placeholder="همه اولویت‌ها" className="!w-40"
          options={Object.entries(PRIORITY_FA).map(([value, label]) => ({ value, label }))} />
        <Select value={stage} onChange={setStage} placeholder="همه مراحل" className="!w-40"
          options={EM_STAGES.map(s => ({ value: s, label: EM_STAGE_FA[s] }))} />
      </Toolbar>

      {view === "board" && (
        <div className="board" style={{ minHeight: 460 }}>
          {EM_STAGES.map(s => {
            const items = rows.filter(e => e.stage === s);
            return (
              <div key={s} className={`board-col ${dropCol === s ? "drop-on" : ""}`}
                onDragOver={e => { e.preventDefault(); setDropCol(s); }}
                onDragLeave={() => setDropCol(c => c === s ? null : c)}
                onDrop={() => drop(s)}>
                <header className="flex items-center gap-2 px-3 py-2.5 border-b border-line">
                  <span className="text-xs font-bold">{EM_STAGE_FA[s]}</span>
                  <span className="tabnums text-[10.5px] text-mut bg-panel2 rounded-full px-1.5">{fa(items.length)}</span>
                  <span className="mr-auto tabnums text-[10px] text-mut">{fa(fmtNum(items.reduce((a, x) => a + x.downtimeH, 0)))} ساعت</span>
                </header>
                <div className="p-2 space-y-2 overflow-y-auto" style={{ maxHeight: 560 }}>
                  {items.map(e => {
                    const pct = slaPct(e);
                    return (
                      <article key={e.id} draggable
                        onDragStart={() => setDrag(e.id)} onDragEnd={() => setDrag(null)}
                        onClick={() => setOpen(e.id)}
                        className={`board-card ${drag === e.id ? "dragging" : ""}`}>
                        <div className="flex items-start gap-1.5 mb-1.5">
                          <PriorityBadge value={e.priority} />
                          <span className="mr-auto tabnums text-[10px] text-mut" dir="ltr">{e.code}</span>
                        </div>
                        <p className="text-xs font-bold leading-5 mb-1.5">{e.title}</p>
                        <div className="text-[10.5px] text-mut space-y-1">
                          <div className="flex items-center gap-1"><Icon name="factory" size={11} />{eqById(db, e.eqId)?.name}</div>
                          <div className="flex items-center gap-1"><Icon name="user" size={11} />{e.techId ? userById(db, e.techId)?.name : "بدون تکنسین"}</div>
                        </div>
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[10px] mb-1">
                            <span className="text-mut">SLA {fa(e.slaHours)} ساعت</span>
                            <span className="tabnums font-bold" style={{ color: pct >= 100 ? "var(--nok)" : pct >= 75 ? "var(--warn)" : "var(--ok)" }}>{fa(pct)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-panel overflow-hidden">
                            <div className="h-full" style={{ width: `${Math.min(100, pct)}%`, background: pct >= 100 ? "var(--nok)" : pct >= 75 ? "var(--warn)" : "var(--ok)" }} />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  {items.length === 0 && <p className="text-[11px] text-mut text-center py-6">موردی نیست</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === "list" && (
        <Panel pad={false} className="p-3">
          <DataTable columns={cols} rows={rows} pageSize={12} onRow={r => setOpen(r.id)}
            emptyTitle="درخواستی با این فیلترها یافت نشد" />
        </Panel>
      )}

      <Drawer open={!!em} onClose={() => setOpen("")} width="lg"
        title={em?.title || ""} subtitle={em ? `${em.code} — ${eqById(db, em.eqId)?.name}` : ""}
        footer={em ? <>
          <Select value={em.stage} onChange={v => { moveEmStage(em.id, v as EmStage); toast("مرحله به‌روزرسانی شد", "ok"); }}
            className="!w-44" options={EM_STAGES.map(s => ({ value: s, label: EM_STAGE_FA[s] }))} />
          <Btn kind="soft" onClick={() => nav("asset", { id: em.eqId })}><Icon name="factory" size={15} />صفحه تجهیز</Btn>
          <Btn kind="ghost" onClick={() => nav("planning")}><Icon name="users" size={15} />تخصیص</Btn>
        </> : undefined}>
        {em && <EmDetail em={em} nav={nav} />}
      </Drawer>

      <CreateEm open={create} onClose={() => setCreate(false)} eqPreset={String(params.eq || "")} />

      <Confirm open={!!confirm} onClose={() => setConfirm(null)} danger
        title={confirm?.to === "closed" ? "بستن درخواست تعمیر" : "تأیید درخواست تعمیر"}
        text={confirm?.to === "closed"
          ? "با بستن درخواست، امکان ویرایش اطلاعات آن وجود نخواهد داشت. ادامه می‌دهید؟"
          : "تأیید درخواست باعث ورود آن به چرخه تخصیص و اجرا می‌شود. ادامه می‌دهید؟"}
        onYes={() => { if (confirm) { moveEmStage(confirm.id, confirm.to); toast("مرحله تغییر کرد", "ok"); } setConfirm(null); }} />
    </div>
  );
}

function EmDetail({ em, nav }: { em: EmRequest; nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  const wo = eam.wos.find(w => w.kind === "em" && w.refId === em.id);
  const pct = slaPct(em);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <PriorityBadge value={em.priority} />
        <EmBadge value={em.stage} />
        <Badge tone={pct >= 100 ? "nok" : pct >= 75 ? "warn" : "ok"}><Icon name="clock" size={11} />SLA {fa(pct)}%</Badge>
        <Badge tone="mut"><Icon name="timer" size={11} />توقف {fa(fmtNum(em.downtimeH))} ساعت</Badge>
        <Badge tone="mut"><Icon name="wrench" size={11} />تعمیر {fa(fmtNum(em.repairH))} ساعت</Badge>
      </div>

      <Panel title="اطلاعات درخواست" icon="info">
        <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
          <Info k="تجهیز" v={eqById(db, em.eqId)?.name || "—"} />
          <Info k="واحد درخواست‌کننده" v={em.unit} />
          <Info k="ثبت‌کننده" v={userById(db, em.requesterId)?.name || "—"} />
          <Info k="تاریخ و ساعت" v={`${fa(em.createdKey)} — ${em.createdTime}`} />
          <Info k="تکنسین" v={em.techId ? userById(db, em.techId)?.name || "—" : "تخصیص نیافته"} />
          <Info k="علت ریشه‌ای" v={causeById(eam, em.causeId)?.name || "—"} />
          <Info k="مهلت SLA" v={`${fa(em.slaHours)} ساعت`} />
          <Info k="زمان سپری‌شده" v={`${fa(fmtNum(em.elapsedHours))} ساعت`} />
        </div>
        <p className="text-xs leading-6 text-mut mt-3 pt-3 border-t border-line">{em.description}</p>
      </Panel>

      <Panel title="مراحل جریان کار" icon="activity">
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {EM_STAGES.map((s, i) => {
            const idx = EM_STAGES.indexOf(em.stage);
            const state = i < idx ? "done" : i === idx ? "cur" : "todo";
            return (
              <div key={s} className="flex items-center gap-1 shrink-0">
                <span className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold border ${state === "cur" ? "bg-acc text-accink border-transparent" : state === "done" ? "border-ok/40 text-ok bg-ok/8" : "border-line text-mut"}`}>
                  {EM_STAGE_FA[s]}
                </span>
                {i < EM_STAGES.length - 1 && <Icon name="back" size={11} className="text-mut" />}
              </div>
            );
          })}
        </div>
      </Panel>

      {wo ? (
        <Panel title="دستورکار مرتبط" icon="list"
          actions={<Btn size="sm" kind="ghost" onClick={() => nav("wo", { id: wo.id })}>مشاهده<Icon name="back" size={13} /></Btn>}>
          <div className="grid sm:grid-cols-4 gap-2.5">
            <Info k="کد" v={wo.code} />
            <Info k="نفرساعت" v={`${fa(fmtNum(wo.manHours))}`} />
            <Info k="هزینه" v={money(wo.laborCost + wo.partsCost)} />
            <Info k="نتیجه تست" v={wo.testResult === "passed" ? "قبول" : wo.testResult === "failed" ? "رد" : "در انتظار"} />
          </div>
          <div className="mt-3"><Timeline events={wo.timeline.map(t => ({ time: t.time, label: t.label, sub: userById(db, t.userId)?.name, tone: t.tone }))} /></div>
        </Panel>
      ) : (
        <Empty title="دستورکاری برای این درخواست صادر نشده" icon="list" />
      )}
    </div>
  );
}

/* ── ثبت درخواست تعمیر (بند ۶۱: فرم بخش‌بندی‌شده با اعتبارسنجی) ── */
function CreateEm({ open, onClose, eqPreset }: { open: boolean; onClose: () => void; eqPreset: string }) {
  const db = useDB();
  const eam = useEam();
  const [eq, setEq] = useState(eqPreset);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>("high");
  const [unit, setUnit] = useState("تولید");
  const [cause, setCause] = useState(eam.causes[0]?.id || "");
  const [desc, setDesc] = useState("");
  const [touched, setTouched] = useState(false);

  const errors = {
    eq: !eq ? "انتخاب تجهیز الزامی است" : "",
    title: title.trim().length < 4 ? "شرح خرابی حداقل ۴ کاراکتر باشد" : "",
    desc: desc.trim().length < 10 ? "توضیح دقیق‌تری وارد کنید (حداقل ۱۰ کاراکتر)" : "",
  };
  const hasError = Object.values(errors).some(Boolean);

  const submit = () => {
    setTouched(true);
    if (hasError) { toast("فرم دارای خطا است؛ موارد مشخص‌شده را اصلاح کنید", "err"); return; }
    const code = `EM-${String(eam.ems.length + 1).padStart(4, "0")}`;
    const me = getSessionUser();
    mutateEam(d => {
      d.ems.push({
        id: uid(), code, eqId: eq, title, stage: "new", priority,
        techId: null, requesterId: me?.id || db.users[0].id,
        createdKey: todayKey(), createdTime: nowHM(),
        slaHours: SLA_BY_PRIORITY[priority], elapsedHours: 0,
        unit, causeId: cause, downtimeH: 0, repairH: 0, description: desc,
      });
    }, { action: "INSERT", entity: "EmRequest", detail: `ثبت درخواست تعمیر ${code}` });
    toast(`درخواست ${code} ثبت شد`, "ok");
    setTitle(""); setDesc(""); setTouched(false);
    onClose();
  };

  return (
    <Drawer open={open} onClose={onClose} title="ثبت درخواست تعمیر اضطراری" subtitle="پس از ثبت، درخواست در مرحله «جدید» کانبان قرار می‌گیرد"
      footer={<>
        <Btn kind="primary" onClick={submit}><Icon name="save" size={15} />ثبت درخواست</Btn>
        <Btn kind="ghost" onClick={onClose}>انصراف</Btn>
      </>}>
      <div className="space-y-3">
        <Field label="تجهیز" req hint={touched ? errors.eq : undefined}>
          <Select value={eq} onChange={setEq} placeholder="انتخاب تجهیز" options={db.equipments.map(e => ({ value: e.id, label: `${e.name} — ${e.code}` }))} />
        </Field>
        <Field label="شرح خرابی" req hint={touched ? errors.title : undefined}>
          <input className="inp" value={title} onChange={e => setTitle(e.target.value)} placeholder="مثال: نشتی روغن از گیربکس اصلی" />
        </Field>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="اولویت" req hint={`مهلت SLA: ${fa(SLA_BY_PRIORITY[priority])} ساعت`}>
            <Select value={priority} onChange={v => setPriority(v as Priority)} options={Object.entries(PRIORITY_FA).map(([value, label]) => ({ value, label }))} />
          </Field>
          <Field label="واحد درخواست‌کننده">
            <Select value={unit} onChange={setUnit} options={["تولید", "کیفیت", "تأسیسات", "انبار", "HSE"].map(u => ({ value: u, label: u }))} />
          </Field>
          <Field label="علت اولیه">
            <Select value={cause} onChange={setCause} options={eam.causes.map(c => ({ value: c.id, label: c.name }))} />
          </Field>
        </div>
        <Field label="توضیحات تکمیلی" req hint={touched ? errors.desc : "شرایط بروز خرابی، صداها، آلارم‌ها و اقدامات انجام‌شده"}>
          <textarea className="inp !h-28 resize-none" value={desc} onChange={e => setDesc(e.target.value)} />
        </Field>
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

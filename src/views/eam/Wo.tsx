/* ── صفحه دستورکار (بندهای ۳۵ تا ۳۷ سند طراحی) ────────────────────
   سرصفحه، Timeline، تجهیز، تخصیص، قطعات، ابزار، توقف، نفرساعت، هزینه، تست و تأیید. */
import { useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, Confirm, Select } from "../../components/ui";
import {
  Empty, KpiCard, PageHeader, Panel, PriorityBadge, StackBar, Timeline, WoBadge,
} from "../../components/ds";
import { useDB, eqById, userById, getSessionUser, toast } from "../../lib/store";
import { useEam, mutateEam, money, partById, reservePart, docsOf } from "../../lib/eam-store";
import { WO_STAGE_FA, type WoStage } from "../../lib/eam-types";
import { fa, fmtNum, nowHM, todayKey } from "../../lib/jalali";
import type { NavFn, NavParams } from "./nav";

export default function Wo({ nav, params }: { nav: NavFn; params: NavParams }) {
  const db = useDB();
  const eam = useEam();
  const [addPart, setAddPart] = useState("");
  const [qty, setQty] = useState("1");
  const [closing, setClosing] = useState(false);
  const wo = eam.wos.find(w => w.id === String(params.id || ""));

  if (!wo) return <Empty title="دستورکار یافت نشد" action={<Btn onClick={() => nav("em")}>بازگشت</Btn>} />;

  const eq = eqById(db, wo.eqId);
  const pm = eam.pms.find(p => p.id === wo.refId);
  const em = eam.ems.find(e => e.id === wo.refId);
  const docs = docsOf(eam, wo.eqId).slice(0, 4);
  const me = getSessionUser();

  const push = (label: string, tone: "info" | "ok" | "warn" | "nok" | "mut") =>
    mutateEam(d => {
      const w = d.wos.find(x => x.id === wo.id);
      if (w) w.timeline.push({ time: nowHM(), label, userId: me?.id || db.users[0].id, tone });
    }, { action: "UPDATE", entity: "WorkOrder", detail: `${wo.code}: ${label}` });

  const setStage = (stage: WoStage) => {
    mutateEam(d => { const w = d.wos.find(x => x.id === wo.id); if (w) w.stage = stage; });
    push(`تغییر وضعیت به ${WO_STAGE_FA[stage]}`, stage === "closed" ? "mut" : "info");
    toast(`وضعیت دستورکار: ${WO_STAGE_FA[stage]}`, "ok");
  };

  const attachPart = () => {
    const p = partById(eam, addPart);
    if (!p) { toast("قطعه انتخاب نشده است", "err"); return; }
    const n = Math.max(1, Number(qty) || 1);
    if (p.stock - p.reserved < n) { toast("موجودی قابل استفاده کافی نیست", "err"); return; }
    mutateEam(d => {
      const w = d.wos.find(x => x.id === wo.id);
      if (!w) return;
      const ex = w.parts.find(x => x.partId === p.id);
      if (ex) ex.qty += n; else w.parts.push({ partId: p.id, qty: n });
      w.partsCost += p.unitPrice * n;
    });
    reservePart(p.id, n);
    push(`رزرو ${fa(n)} ${p.unit} ${p.name}`, "warn");
    toast(`${p.name} به دستورکار افزوده و رزرو شد`, "ok");
    setAddPart(""); setQty("1");
  };

  const testResult = (r: "passed" | "failed") => {
    mutateEam(d => { const w = d.wos.find(x => x.id === wo.id); if (w) { w.testResult = r; w.stage = r === "passed" ? "done" : "inprogress"; } });
    push(r === "passed" ? "تست عملکرد: قبول" : "تست عملکرد: رد — بازگشت به اجرا", r === "passed" ? "ok" : "nok");
  };

  return (
    <div>
      <PageHeader title={wo.title} icon="list"
        breadcrumb={["سامانه نت", "دستورکارها", wo.code]}
        tone={wo.priority === "critical" ? "nok" : "acc"}
        subtitle={`${wo.kind === "pm" ? "نگهداری پیشگیرانه" : "تعمیر اضطراری"} — ${eq?.name} — صدور ${fa(wo.openedKey)}`}
        actions={<>
          <Select value={wo.stage} onChange={v => setStage(v as WoStage)} className="!w-40"
            options={(Object.keys(WO_STAGE_FA) as WoStage[]).filter(s => s !== "closed").map(s => ({ value: s, label: WO_STAGE_FA[s] }))} />
          <Btn kind="soft" onClick={() => window.print()}><Icon name="printer" size={16} />چاپ</Btn>
          <Btn kind="danger" onClick={() => setClosing(true)} disabled={wo.stage === "closed"}><Icon name="lock" size={16} />بستن دستورکار</Btn>
        </>} />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <WoBadge value={wo.stage} />
        <PriorityBadge value={wo.priority} />
        <Badge tone={wo.kind === "pm" ? "info" : "warn"}>{wo.kind === "pm" ? "PM" : "EM"}</Badge>
        <Badge tone="mut"><Icon name="key" size={11} />{wo.code}</Badge>
        <Badge tone={wo.testResult === "passed" ? "ok" : wo.testResult === "failed" ? "nok" : "mut"}>
          <Icon name="check" size={11} />تست: {wo.testResult === "passed" ? "قبول" : wo.testResult === "failed" ? "رد" : "در انتظار"}
        </Badge>
        {wo.approvedBy && <Badge tone="ok"><Icon name="shield" size={11} />تأیید {userById(db, wo.approvedBy)?.name}</Badge>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
        <KpiCard dense title="نفرساعت" value={fa(fmtNum(wo.manHours))} icon="users" tone="info" />
        <KpiCard dense title="ساعت توقف" value={fa(fmtNum(wo.downtimeH))} icon="timer" tone="nok" />
        <KpiCard dense title="هزینه نیروی انسانی" value={money(wo.laborCost)} icon="user" tone="acc" />
        <KpiCard dense title="هزینه قطعات" value={money(wo.partsCost)} icon="box" tone="warn" />
        <KpiCard dense title="هزینه کل" value={money(wo.laborCost + wo.partsCost)} icon="database" tone="ok" />
        <KpiCard dense title="تعداد قطعات" value={fa(wo.parts.length)} icon="box" tone="mut" />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Panel title="منشأ کار" icon="info">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <Info k="تجهیز" v={eq?.name || "—"} />
              <Info k="کد تجهیز" v={eq?.code || "—"} />
              <Info k="موقعیت" v={`${eq?.hall} / ${eq?.line}`} />
              <Info k="مرجع" v={pm ? `برنامه PM ${pm.code}` : em ? `درخواست ${em.code}` : "—"} />
              <Info k="تاریخ صدور" v={fa(wo.openedKey)} />
              <Info k="تاریخ بستن" v={wo.closedKey ? fa(wo.closedKey) : "—"} />
            </div>
            <div className="flex gap-2 mt-3">
              <Btn size="sm" kind="soft" onClick={() => nav("asset", { id: wo.eqId })}><Icon name="factory" size={14} />صفحه تجهیز</Btn>
              {pm && <Btn size="sm" kind="ghost" onClick={() => nav("pm", { open: pm.id })}><Icon name="calendar" size={14} />برنامه PM</Btn>}
              {em && <Btn size="sm" kind="ghost" onClick={() => nav("em", { open: em.id })}><Icon name="wrench" size={14} />درخواست EM</Btn>}
            </div>
          </Panel>

          <Panel title="قطعات مصرفی و رزرو" icon="box">
            <div className="flex flex-wrap items-end gap-2 mb-3">
              <div className="flex-1 min-w-[200px]">
                <label className="lbl">قطعه</label>
                <Select value={addPart} onChange={setAddPart} placeholder="انتخاب قطعه از انبار"
                  options={eam.parts.map(p => ({ value: p.id, label: `${p.name} — قابل استفاده ${p.stock - p.reserved} ${p.unit}` }))} />
              </div>
              <div className="w-24">
                <label className="lbl">تعداد</label>
                <input className="inp tabnums" type="number" min={1} value={qty} onChange={e => setQty(e.target.value)} />
              </div>
              <Btn kind="primary" onClick={attachPart}><Icon name="plus" size={15} />افزودن و رزرو</Btn>
            </div>
            {wo.parts.length === 0 ? <p className="text-xs text-mut">قطعه‌ای ثبت نشده است.</p> : (
              <div className="space-y-2">
                {wo.parts.map(x => {
                  const p = partById(eam, x.partId);
                  if (!p) return null;
                  const avail = p.stock - p.reserved;
                  return (
                    <div key={x.partId} className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-lg border border-line text-xs">
                      <span className="font-bold flex-1 min-w-0 truncate">{p.name}</span>
                      <span className="text-mut tabnums" dir="ltr">{p.code}</span>
                      <Badge tone="info">مصرف {fa(x.qty)} {p.unit}</Badge>
                      <Badge tone={avail <= p.min ? "nok" : "ok"}>موجودی قابل استفاده {fa(avail)}</Badge>
                      <span className="tabnums text-mut">{money(p.unitPrice * x.qty)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel title="تست عملکرد و تأیید نهایی" icon="check">
            <div className="flex flex-wrap items-center gap-2">
              <Btn kind="ok" onClick={() => testResult("passed")} disabled={wo.stage === "closed"}><Icon name="check" size={15} />ثبت تست موفق</Btn>
              <Btn kind="danger" onClick={() => testResult("failed")} disabled={wo.stage === "closed"}><Icon name="x" size={15} />ثبت تست ناموفق</Btn>
              <Btn kind="soft" disabled={wo.testResult !== "passed" || !!wo.approvedBy}
                onClick={() => {
                  mutateEam(d => { const w = d.wos.find(x => x.id === wo.id); if (w) w.approvedBy = me?.id || null; });
                  push("تأیید نهایی دستورکار", "ok"); toast("دستورکار تأیید شد", "ok");
                }}>
                <Icon name="shield" size={15} />تأیید نهایی
              </Btn>
            </div>
            <p className="text-[11px] text-mut mt-2.5 leading-6">تأیید نهایی تنها پس از ثبت تست موفق فعال می‌شود. بستن دستورکار نیازمند تأیید صریح است.</p>
          </Panel>

          <Panel title="مدارک مرتبط تجهیز" icon="file">
            {docs.length === 0 ? <p className="text-xs text-mut">مدرکی موجود نیست.</p> : (
              <div className="grid sm:grid-cols-2 gap-2">
                {docs.map(d => (
                  <div key={d.id} className="flex items-center gap-2 p-2.5 rounded-lg border border-line text-xs">
                    <span className="text-[9px] font-bold text-mut">{d.fileType.toUpperCase()}</span>
                    <span className="flex-1 truncate">{d.name}</span>
                    <span className="text-[10px] text-mut">{d.category}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="تیم اجرا" icon="users">
            {wo.techIds.length === 0 ? <p className="text-xs text-mut">نفری تخصیص نیافته است.</p> : (
              <div className="space-y-2">
                {wo.techIds.map(id => (
                  <div key={id} className="flex items-center gap-2.5 p-2.5 rounded-lg border border-line">
                    <span className="w-8 h-8 rounded-full bg-acc/15 text-acc border border-acc/30 flex items-center justify-center font-disp">{userById(db, id)?.name.slice(0, 1)}</span>
                    <span className="text-xs flex-1 truncate">{userById(db, id)?.name}</span>
                    <Badge tone="mut">{userById(db, id)?.role === "engineer" ? "کارشناس" : "تکنسین"}</Badge>
                  </div>
                ))}
              </div>
            )}
            <Btn size="sm" kind="ghost" className="mt-2" onClick={() => nav("planning")}><Icon name="users" size={14} />تخته برنامه‌ریزی</Btn>
          </Panel>

          <Panel title="ابزار موردنیاز" icon="wrench">
            <div className="flex flex-wrap gap-1.5">
              {wo.tools.map(t => <Badge key={t} tone="mut">{t}</Badge>)}
            </div>
          </Panel>

          <Panel title="تفکیک هزینه" icon="database">
            <StackBar parts={[
              { label: "نیروی انسانی", value: Math.round(wo.laborCost / 1000000), color: "var(--acc)" },
              { label: "قطعات", value: Math.round(wo.partsCost / 1000000), color: "var(--info)" },
            ]} />
          </Panel>

          <Panel title="تاریخچه رخدادها" icon="history">
            <Timeline events={wo.timeline.map(t => ({ time: t.time, label: t.label, sub: userById(db, t.userId)?.name, tone: t.tone }))} />
          </Panel>
        </div>
      </div>

      <Confirm open={closing} onClose={() => setClosing(false)} danger
        title="بستن دستورکار" yesLabel="بله، دستورکار بسته شود"
        text="پس از بستن، هیچ تغییری در قطعات، نفرساعت و هزینه‌ها امکان‌پذیر نیست و رکورد در تاریخچه تجهیز قفل می‌شود."
        onYes={() => {
          mutateEam(d => { const w = d.wos.find(x => x.id === wo.id); if (w) { w.stage = "closed"; w.closedKey = todayKey(); } });
          push("بستن دستورکار", "mut"); toast("دستورکار بسته شد", "ok"); setClosing(false);
        }} />
    </div>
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

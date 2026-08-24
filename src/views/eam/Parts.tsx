/* ── انبار قطعات و موجودی (بند ۳۸ سند طراحی) ─────────────────────── */
import { useState } from "react";
import { Icon } from "../../components/icons";
import { Badge, Btn, Select } from "../../components/ui";
import { DataTable, Drawer, HBars, KpiCard, PageHeader, Panel, StackBar, Toolbar, type Column } from "../../components/ds";
import { useDB, eqById, toast } from "../../lib/store";
import { useEam, mutateEam, money, reservePart } from "../../lib/eam-store";
import { PART_CATEGORIES, type Part } from "../../lib/eam-types";
import { fa } from "../../lib/jalali";
import type { NavFn } from "./nav";

export default function Parts({ nav }: { nav: NavFn }) {
  const db = useDB();
  const eam = useEam();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [only, setOnly] = useState("");
  const [open, setOpen] = useState<string>("");
  const [qty, setQty] = useState("1");

  const rows = eam.parts.filter(p => {
    const avail = p.stock - p.reserved;
    return (!q || `${p.name} ${p.code} ${p.location}`.toLowerCase().includes(q.toLowerCase()))
      && (!cat || p.category === cat)
      && (only !== "short" || avail < p.min)
      && (only !== "zero" || avail <= 0);
  });

  const totalValue = eam.parts.reduce((a, p) => a + p.stock * p.unitPrice, 0);
  const shortage = eam.parts.filter(p => p.stock - p.reserved < p.min);
  const reservedValue = eam.parts.reduce((a, p) => a + p.reserved * p.unitPrice, 0);

  const cols: Column<Part>[] = [
    { key: "name", label: "قطعه", sortValue: r => r.name, render: r => (
      <span className="min-w-0">
        <span className="block font-bold text-[13px] truncate">{r.name}</span>
        <span className="block text-[10.5px] text-mut tabnums" dir="ltr">{r.code}</span>
      </span>
    ) },
    { key: "cat", label: "دسته", sortValue: r => r.category, render: r => <Badge tone="mut">{r.category}</Badge> },
    { key: "stock", label: "موجودی", sortValue: r => r.stock, render: r => <span className="tabnums text-xs">{fa(r.stock)} {r.unit}</span> },
    { key: "res", label: "رزرو", sortValue: r => r.reserved, render: r => <span className="tabnums text-xs text-warn">{fa(r.reserved)}</span> },
    { key: "avail", label: "قابل استفاده", sortValue: r => r.stock - r.reserved, render: r => {
      const a = r.stock - r.reserved;
      return <span className={`tabnums text-xs font-bold ${a < r.min ? "text-nok" : "text-ok"}`}>{fa(a)}</span>;
    } },
    { key: "min", label: "حد سفارش", sortValue: r => r.min, render: r => <span className="tabnums text-xs text-mut">{fa(r.min)}</span>, hideMobile: true },
    { key: "loc", label: "محل", sortValue: r => r.location, render: r => <span className="text-xs text-mut">{r.location}</span>, hideMobile: true },
    { key: "val", label: "ارزش", sortValue: r => r.stock * r.unitPrice, render: r => <span className="tabnums text-xs">{money(r.stock * r.unitPrice)}</span> },
  ];

  const part = eam.parts.find(p => p.id === open);
  const usage = part ? eam.wos.filter(w => w.parts.some(x => x.partId === part.id)) : [];

  return (
    <div>
      <PageHeader title="انبار قطعات" icon="box"
        breadcrumb={["سامانه نت", "انبار"]}
        subtitle="موجودی، رزرو، موجودی قابل استفاده و کمبودها"
        actions={<Btn kind="primary" onClick={() => toast("ثبت رسید انبار در نسخه سرور فعال می‌شود", "info")}><Icon name="plus" size={16} />رسید انبار</Btn>} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <KpiCard dense title="اقلام انبار" value={fa(eam.parts.length)} icon="box" tone="acc" onClick={() => setOnly("")} />
        <KpiCard dense title="اقلام زیر حد سفارش" value={fa(shortage.length)} icon="alert" tone="nok" onClick={() => setOnly("short")} />
        <KpiCard dense title="ارزش موجودی" value={money(totalValue)} icon="database" tone="ok" />
        <KpiCard dense title="ارزش رزروشده" value={money(reservedValue)} icon="lock" tone="warn" />
      </div>

      <Toolbar search={q} onSearch={setQ} placeholder="جست‌وجوی نام، کد یا محل نگهداری…">
        <Select value={cat} onChange={setCat} placeholder="همه دسته‌ها" className="!w-40"
          options={PART_CATEGORIES.map(c => ({ value: c, label: c }))} />
        <Select value={only} onChange={setOnly} placeholder="همه اقلام" className="!w-44"
          options={[{ value: "short", label: "زیر حد سفارش" }, { value: "zero", label: "موجودی صفر" }]} />
      </Toolbar>

      <div className="grid lg:grid-cols-[1fr_320px] gap-4">
        <Panel pad={false} className="p-3">
          <DataTable columns={cols} rows={rows} pageSize={12} onRow={r => setOpen(r.id)}
            emptyTitle="قطعه‌ای با این فیلترها یافت نشد" />
        </Panel>

        <div className="space-y-4">
          <Panel title="ترکیب موجودی" icon="chart">
            <StackBar parts={[
              { label: "قابل استفاده", value: eam.parts.reduce((a, p) => a + (p.stock - p.reserved), 0), color: "var(--ok)" },
              { label: "رزروشده", value: eam.parts.reduce((a, p) => a + p.reserved, 0), color: "var(--warn)" },
            ]} />
          </Panel>
          <Panel title="بیشترین ارزش انبار" icon="database">
            <HBars unit="م.ریال"
              data={[...eam.parts].sort((a, b) => b.stock * b.unitPrice - a.stock * a.unitPrice).slice(0, 6)
                .map(p => ({ label: p.name, value: Math.round(p.stock * p.unitPrice / 1000000), sub: `${fa(p.stock)} ${p.unit} در ${p.location}` }))}
              onPick={() => undefined} />
          </Panel>
          <Panel title="کمبود بحرانی" icon="alert">
            {shortage.length === 0 ? <p className="text-xs text-mut">کمبودی وجود ندارد.</p> : (
              <div className="space-y-2">
                {shortage.slice(0, 6).map(p => (
                  <button key={p.id} onClick={() => setOpen(p.id)} className="w-full flex items-center gap-2 p-2 rounded-lg border border-nok/35 bg-nok/6 text-right">
                    <Icon name="alert" size={13} className="text-nok" />
                    <span className="text-xs flex-1 truncate">{p.name}</span>
                    <span className="tabnums text-[11px] text-nok">{fa(p.stock - p.reserved)}/{fa(p.min)}</span>
                  </button>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Drawer open={!!part} onClose={() => setOpen("")} title={part?.name || ""} subtitle={part?.code}
        footer={part ? <>
          <div className="w-24"><input className="inp tabnums" type="number" min={1} value={qty} onChange={e => setQty(e.target.value)} /></div>
          <Btn kind="primary" onClick={() => {
            const n = Math.max(1, Number(qty) || 1);
            if (part.stock - part.reserved < n) { toast("موجودی قابل استفاده کافی نیست", "err"); return; }
            reservePart(part.id, n); toast(`${fa(n)} ${part.unit} رزرو شد`, "ok");
          }}><Icon name="lock" size={15} />رزرو</Btn>
          <Btn kind="soft" onClick={() => {
            const n = Math.max(1, Number(qty) || 1);
            mutateEam(d => { const p = d.parts.find(x => x.id === part.id); if (p) p.stock += n; },
              { action: "UPDATE", entity: "Part", detail: `رسید ${n} ${part.unit} ${part.name}` });
            toast("رسید انبار ثبت شد", "ok");
          }}><Icon name="download" size={15} />رسید</Btn>
        </> : undefined}>
        {part && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <Info k="موجودی" v={`${fa(part.stock)} ${part.unit}`} />
              <Info k="رزروشده" v={`${fa(part.reserved)} ${part.unit}`} />
              <Info k="قابل استفاده" v={`${fa(part.stock - part.reserved)} ${part.unit}`} />
              <Info k="حد سفارش" v={`${fa(part.min)} ${part.unit}`} />
              <Info k="قیمت واحد" v={money(part.unitPrice)} />
              <Info k="محل نگهداری" v={part.location} />
            </div>
            <Panel title="مصرف در دستورکارها" icon="list">
              {usage.length === 0 ? <p className="text-xs text-mut">مصرفی ثبت نشده است.</p> : (
                <div className="space-y-2">
                  {usage.slice(0, 8).map(w => (
                    <button key={w.id} onClick={() => nav("wo", { id: w.id })} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-line text-right hover:bg-panel2">
                      <span className="text-xs flex-1 truncate">{w.title}</span>
                      <span className="text-[11px] text-mut">{eqById(db, w.eqId)?.name}</span>
                      <span className="tabnums text-[11px]">{fa(w.parts.find(x => x.partId === part.id)?.qty || 0)} {part.unit}</span>
                    </button>
                  ))}
                </div>
              )}
            </Panel>
            <p className="text-[11px] text-mut leading-6">
              موجودی قابل استفاده = موجودی انبار − مقدار رزروشده برای دستورکارهای باز.
              در صورت رسیدن موجودی قابل استفاده به حد سفارش ({fa(part.min)} {part.unit})، اعلان کمبود برای سرپرست نت ارسال می‌شود.
            </p>
          </div>
        )}
      </Drawer>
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

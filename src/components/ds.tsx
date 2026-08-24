/* ── NIPCO Design System — کامپوننت‌های مشترک تمام صفحات ─────────────
   قانون: هیچ صفحه‌ای Style مستقل نمی‌سازد؛ همه از این ماژول استفاده می‌کنند. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { Badge, Btn, SearchInput, Select } from "./ui";
import { fa, fmtNum } from "../lib/jalali";
import {
  CRITICALITY_FA, DOC_STATUS_FA, EM_STAGE_FA, PM_STATUS_FA, PRIORITY_FA, WO_STAGE_FA,
  type Criticality, type DocStatus, type EmStage, type PmStatus, type Priority, type WoStage,
} from "../lib/eam-types";
import { CRIT_TONE, EM_TONE, PM_TONE, PRIORITY_TONE } from "../lib/eam-store";

/** جعبه آیکن بر پایه رنگ معنایی — کلاس‌ها ثابت هستند تا Tailwind آن‌ها را تولید کند */
export const TONE_BOX: Record<string, string> = {
  acc: "bg-acc/12 text-acc border-acc/25",
  ok: "bg-ok/12 text-ok border-ok/25",
  nok: "bg-nok/12 text-nok border-nok/25",
  warn: "bg-warn/12 text-warn border-warn/25",
  info: "bg-info/12 text-info border-info/25",
  mut: "bg-panel2 text-mut border-line",
};

/* ── سرصفحه صفحه (Page Header) ── */
export function PageHeader({ title, subtitle, icon, breadcrumb, actions, tone = "acc" }: {
  title: string; subtitle?: string; icon?: string; breadcrumb?: string[]; actions?: ReactNode; tone?: string;
}) {
  return (
    <div className="flex flex-wrap items-start gap-4 justify-between mb-5">
      <div className="flex items-start gap-3 min-w-0">
        {icon && (
          <span className={`shrink-0 w-11 h-11 rounded-xl border flex items-center justify-center ${TONE_BOX[tone] || TONE_BOX.acc}`}>
            <Icon name={icon} size={22} />
          </span>
        )}
        <div className="min-w-0">
          {breadcrumb && breadcrumb.length > 0 && (
            <nav className="flex items-center gap-1.5 text-[11px] text-mut mb-1 flex-wrap">
              {breadcrumb.map((b, i) => (
                <span key={i} className="flex items-center gap-1.5">
                  {i > 0 && <Icon name="back" size={11} />}
                  <span>{b}</span>
                </span>
              ))}
            </nav>
          )}
          <h1 className="t-h1 font-disp truncate">{title}</h1>
          {subtitle && <p className="text-xs text-mut mt-1 leading-6">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

/* ── کارت KPI (بند ۹ سند طراحی) ── */
export function KpiCard({ title, value, unit, trend, icon, period, tone = "acc", onClick, dense }: {
  title: string; value: ReactNode; unit?: string; trend?: number; icon?: string;
  period?: string; tone?: string; onClick?: () => void; dense?: boolean;
}) {
  const up = (trend ?? 0) > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`card card-h w-full text-right ${dense ? "p-3.5" : "p-4"} flex flex-col gap-2 ${onClick ? "cursor-pointer" : "cursor-default"}`}
    >
      <div className="flex items-center gap-2">
        {icon && (
          <span className={`w-8 h-8 rounded-lg border flex items-center justify-center ${TONE_BOX[tone] || TONE_BOX.acc}`}>
            <Icon name={icon} size={16} />
          </span>
        )}
        <span className="t-label text-mut truncate">{title}</span>
      </div>
      <div className="flex items-end gap-1.5">
        <span className={`font-disp tabnums ${dense ? "text-2xl" : "text-[2rem] leading-9"}`}>{value}</span>
        {unit && <span className="text-xs text-mut mb-1">{unit}</span>}
      </div>
      <div className="flex items-center justify-between gap-2 mt-auto">
        {trend != null ? (
          <span className={`flex items-center gap-1 text-[11px] font-bold ${up ? "text-ok" : "text-nok"}`}>
            <Icon name={up ? "expand" : "expand"} size={12} style={{ transform: up ? "rotate(-90deg)" : "rotate(90deg)" }} />
            {fa(Math.abs(trend))}%
          </span>
        ) : <span />}
        {period && <span className="text-[10px] text-mut">{period}</span>}
      </div>
    </button>
  );
}

/* ── نشان‌ها: همیشه رنگ + آیکن + متن (بند ۴ و ۵۴) ── */
export function CritBadge({ value, small }: { value: Criticality; small?: boolean }) {
  const icons: Record<Criticality, string> = {
    critical: "flame", high: "alert", medium: "zap", low: "info", noncritical: "minus",
  };
  return (
    <Badge tone={CRIT_TONE[value]} className={small ? "!text-[10px] !px-2" : ""}>
      <Icon name={icons[value]} size={11} />{CRITICALITY_FA[value]}
    </Badge>
  );
}

export function PriorityBadge({ value }: { value: Priority }) {
  const icons: Record<Priority, string> = {
    critical: "flame", urgent: "alert", high: "zap", normal: "info", low: "minus",
  };
  return <Badge tone={PRIORITY_TONE[value]}><Icon name={icons[value]} size={11} />{PRIORITY_FA[value]}</Badge>;
}

export function PmBadge({ value }: { value: PmStatus }) {
  return <Badge tone={PM_TONE[value]}>
    <span className={`w-1.5 h-1.5 rounded-full bg-current ${value === "inprogress" ? "dot-live" : ""}`} />
    {PM_STATUS_FA[value]}
  </Badge>;
}

export function EmBadge({ value }: { value: EmStage }) {
  return <Badge tone={EM_TONE[value]}>
    <span className={`w-1.5 h-1.5 rounded-full bg-current ${value === "inprogress" ? "dot-live" : ""}`} />
    {EM_STAGE_FA[value]}
  </Badge>;
}

export function WoBadge({ value }: { value: WoStage }) {
  const tone: Record<WoStage, string> = { open: "info", inprogress: "warn", waiting: "nok", test: "acc", done: "ok", closed: "mut" };
  return <Badge tone={tone[value]}>{WO_STAGE_FA[value]}</Badge>;
}

export function DocBadge({ value }: { value: DocStatus }) {
  const tone: Record<DocStatus, string> = { valid: "ok", expiring: "warn", expired: "nok", draft: "mut" };
  return <Badge tone={tone[value]}>{DOC_STATUS_FA[value]}</Badge>;
}

/* ── Drawer (بند ۵۹) ── */
export function Drawer({ open, onClose, title, subtitle, children, footer, width = "md" }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode;
  children: ReactNode; footer?: ReactNode; width?: "sm" | "md" | "lg";
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  const w = width === "sm" ? "max-w-sm" : width === "lg" ? "max-w-3xl" : "max-w-xl";
  return (
    <div className="fixed inset-0 z-[85] flex">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] a-fadein" onClick={onClose} />
      <aside className={`relative mr-auto h-full w-full ${w} bg-panel border-l border-line shadow-2xl flex flex-col a-drawer`}>
        <header className="flex items-start gap-3 justify-between px-5 py-4 border-b border-line">
          <div className="min-w-0">
            <h3 className="t-h3 font-disp truncate">{title}</h3>
            {subtitle && <div className="text-xs text-mut mt-1">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="text-mut hover:text-ink pressable p-1"><Icon name="x" /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="px-5 py-3.5 border-t border-line flex gap-2 flex-wrap">{footer}</footer>}
      </aside>
    </div>
  );
}

/* ── Skeleton (بند ۴۹) ── */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`sk rounded-lg ${className}`} />;
}

export function SkeletonCards({ count = 4, height = "h-28" }: { count?: number; height?: string }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {Array.from({ length: count }).map((_, i) => <Skeleton key={i} className={height} />)}
    </div>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      <Skeleton className="h-9" />
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-11" />)}
    </div>
  );
}

/** نمایش Skeleton برای مدت کوتاه هنگام تغییر فیلتر/صفحه */
export function useBriefLoading(deps: unknown[], ms = 260) {
  const [loading, setLoading] = useState(false);
  const key = JSON.stringify(deps);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
  }, [key, ms]);
  return loading;
}

/* ── Gauge (بند ۴۵) ── */
export function Gauge({ value, label, max = 100, tone = "var(--ok)", size = 172 }: {
  value: number; label?: string; max?: number; tone?: string; size?: number;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const R = 62, C = Math.PI * R;
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 160 96" width={size} height={size * 0.6}>
        <path d={`M 18 86 A ${R} ${R} 0 0 1 142 86`} fill="none" stroke="var(--panel2)" strokeWidth="14" strokeLinecap="round" />
        <path
          d={`M 18 86 A ${R} ${R} 0 0 1 142 86`} fill="none" stroke={tone} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={`${pct * C} ${C}`} style={{ transition: "stroke-dasharray .8s cubic-bezier(.2,.7,.3,1)" }}
        />
        <text x="80" y="74" textAnchor="middle" className="font-disp tabnums" fontSize="26" fill="var(--ink)">{fa(fmtNum(value))}%</text>
      </svg>
      {label && <span className="t-label text-mut -mt-1">{label}</span>}
    </div>
  );
}

/* ── نوار ظرفیت (بند ۳۰) ── */
export function CapacityBar({ pct, over, label, hint }: { pct: number; over?: boolean; label?: string; hint?: string }) {
  const clamped = Math.min(100, pct);
  const tone = over ? "bg-nok" : pct > 85 ? "bg-warn" : "bg-ok";
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1.5">
        <span className="font-bold truncate">{label}</span>
        <span className={`tabnums font-bold ${over ? "text-nok" : "text-mut"}`}>{fa(pct)}%</span>
      </div>
      <div className="h-2.5 rounded-full bg-panel2 border border-line overflow-hidden">
        <div className={`h-full ${tone} transition-all`} style={{ width: `${clamped}%`, transitionDuration: ".7s" }} />
      </div>
      <div className="flex items-center justify-between mt-1">
        {hint && <span className="text-[10px] text-mut">{hint}</span>}
        {over && <span className="text-[10px] font-bold text-nok flex items-center gap-1"><Icon name="alert" size={11} />بارگذاری بیش از ظرفیت</span>}
      </div>
    </div>
  );
}

/* ── جدول حرفه‌ای (بند ۵۸) ── */
export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  width?: string;
  hideMobile?: boolean;
}

export function DataTable<T extends { id: string }>({
  columns, rows, pageSize = 10, onRow, rowActions, emptyTitle = "رکوردی برای نمایش وجود ندارد", emptyAction, dense,
}: {
  columns: Column<T>[]; rows: T[]; pageSize?: number;
  onRow?: (row: T) => void; rowActions?: (row: T) => ReactNode;
  emptyTitle?: string; emptyAction?: ReactNode; dense?: boolean;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [colMenu, setColMenu] = useState(false);

  const visible = columns.filter(c => !hidden.includes(c.key));
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find(c => c.key === sort.key);
    if (!col?.sortValue) return rows;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a), bv = col.sortValue!(b);
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * sort.dir;
      return String(av).localeCompare(String(bv), "fa") * sort.dir;
    });
  }, [rows, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const clampedPage = Math.min(page, pages - 1);
  const slice = sorted.slice(clampedPage * pageSize, clampedPage * pageSize + pageSize);

  if (!rows.length) {
    return (
      <div className="flex flex-col items-center justify-center py-14 text-center">
        <div className="w-16 h-16 rounded-2xl bg-panel2 border border-line flex items-center justify-center text-mut mb-4"><Icon name="box" size={28} /></div>
        <p className="t-h3 font-disp">{emptyTitle}</p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] text-mut">{fa(sorted.length)} رکورد</span>
        <div className="relative">
          <Btn size="sm" kind="ghost" onClick={() => setColMenu(o => !o)}><Icon name="grid" size={14} />ستون‌ها</Btn>
          {colMenu && (
            <div className="absolute left-0 mt-1 card p-2 z-40 a-pop w-56 max-h-72 overflow-y-auto">
              {columns.map(c => (
                <button key={c.key}
                  onClick={() => setHidden(h => h.includes(c.key) ? h.filter(x => x !== c.key) : [...h, c.key])}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-md hover:bg-panel2 text-right text-xs">
                  <Icon name={hidden.includes(c.key) ? "x" : "check"} size={13} className={hidden.includes(c.key) ? "text-mut" : "text-ok"} />
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* دسکتاپ: جدول */}
      <div className="hidden md:block overflow-x-auto rounded-lg border border-line">
        <table className="tbl">
          <thead>
            <tr>
              {visible.map(c => (
                <th key={c.key} style={{ width: c.width }}>
                  {c.sortValue ? (
                    <button className="flex items-center gap-1 hover:text-ink"
                      onClick={() => setSort(s => s && s.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })}>
                      {c.label}
                      <Icon name="chevd" size={12} className={sort?.key === c.key ? "text-acc" : "opacity-40"}
                        style={{ transform: sort?.key === c.key && sort.dir === -1 ? "rotate(180deg)" : undefined }} />
                    </button>
                  ) : c.label}
                </th>
              ))}
              {rowActions && <th style={{ width: 90 }}>عملیات</th>}
            </tr>
          </thead>
          <tbody>
            {slice.map(row => (
              <tr key={row.id} className={onRow ? "cursor-pointer" : ""} onClick={() => onRow?.(row)}>
                {visible.map(c => <td key={c.key} className={dense ? "!py-2" : ""}>{c.render(row)}</td>)}
                {rowActions && <td onClick={e => e.stopPropagation()}>{rowActions(row)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* موبایل: کارت (بند ۵۸) */}
      <div className="md:hidden space-y-2">
        {slice.map(row => (
          <div key={row.id} className="card p-3.5" onClick={() => onRow?.(row)}>
            {visible.filter(c => !c.hideMobile).map((c, i) => (
              <div key={c.key} className={`flex items-start justify-between gap-3 ${i === 0 ? "mb-2 pb-2 border-b border-line" : "py-1"}`}>
                {i === 0 ? <div className="font-bold text-sm">{c.render(row)}</div> : (
                  <>
                    <span className="text-[11px] text-mut shrink-0">{c.label}</span>
                    <span className="text-xs text-left">{c.render(row)}</span>
                  </>
                )}
              </div>
            ))}
            {rowActions && <div className="mt-2 pt-2 border-t border-line" onClick={e => e.stopPropagation()}>{rowActions(row)}</div>}
          </div>
        ))}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between gap-2 mt-3">
          <span className="text-[11px] text-mut">صفحه {fa(clampedPage + 1)} از {fa(pages)}</span>
          <div className="flex items-center gap-1.5">
            <Btn size="sm" kind="soft" disabled={clampedPage === 0} onClick={() => setPage(clampedPage - 1)}>
              <Icon name="back" size={14} style={{ transform: "scaleX(-1)" }} />قبلی
            </Btn>
            <Btn size="sm" kind="soft" disabled={clampedPage >= pages - 1} onClick={() => setPage(clampedPage + 1)}>
              بعدی<Icon name="back" size={14} />
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── پنل فیلتر به‌شکل Drawer (بند ۳۹) ── */
export interface FilterDef { key: string; label: string; options: { value: string; label: string }[] }

export function FilterDrawer({ open, onClose, defs, value, onChange, onReset, extra }: {
  open: boolean; onClose: () => void; defs: FilterDef[];
  value: Record<string, string>; onChange: (v: Record<string, string>) => void;
  onReset: () => void; extra?: ReactNode;
}) {
  return (
    <Drawer open={open} onClose={onClose} title="فیلترهای پیشرفته" subtitle="فیلترها بلافاصله روی گزارش اعمال می‌شوند"
      footer={<>
        <Btn kind="primary" onClick={onClose}><Icon name="check" size={15} />اعمال و بستن</Btn>
        <Btn kind="ghost" onClick={onReset}><Icon name="x" size={15} />حذف همه فیلترها</Btn>
      </>}>
      {extra}
      <div className="grid sm:grid-cols-2 gap-3 mt-3">
        {defs.map(d => (
          <div key={d.key}>
            <label className="lbl">{d.label}</label>
            <Select value={value[d.key] || ""} onChange={v => onChange({ ...value, [d.key]: v })}
              placeholder="همه" options={d.options} />
          </div>
        ))}
      </div>
    </Drawer>
  );
}

/* ── پیش‌تنظیم‌های تاریخ (بند ۴۰) ── */
export const DATE_PRESETS = [
  { id: "today", label: "امروز", days: 0 },
  { id: "yesterday", label: "دیروز", days: 1 },
  { id: "week", label: "هفته جاری", days: 7 },
  { id: "month", label: "ماه جاری", days: 30 },
  { id: "prevmonth", label: "ماه قبل", days: 60 },
  { id: "q", label: "سه ماه اخیر", days: 90 },
  { id: "h", label: "شش ماه اخیر", days: 180 },
  { id: "year", label: "سال جاری", days: 365 },
  { id: "custom", label: "بازه دلخواه", days: -1 },
];

export function DatePresetBar({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
      {DATE_PRESETS.map(p => (
        <button key={p.id} onClick={() => onChange(p.id)}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border transition-colors ${value === p.id ? "bg-acc text-accink border-transparent" : "border-line text-mut hover:text-ink hover:border-line2"}`}>
          {p.label}
        </button>
      ))}
    </div>
  );
}

/* ── درخت دارایی (بند ۱۹) ── */
export interface TreeItem { id: string; label: ReactNode; badge?: ReactNode; icon?: string; children?: TreeItem[] }

export function TreeView({ items, onSelect, selectedId, defaultOpen = [] }: {
  items: TreeItem[]; onSelect?: (id: string) => void; selectedId?: string; defaultOpen?: string[];
}) {
  const [open, setOpen] = useState<string[]>(defaultOpen);
  const toggle = (id: string) => setOpen(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id]);
  const render = (nodes: TreeItem[], depth: number): ReactNode => nodes.map(n => {
    const isOpen = open.includes(n.id);
    const hasKids = !!n.children?.length;
    return (
      <div key={n.id}>
        <div
          className={`flex items-center gap-2 rounded-lg py-2 pl-2 cursor-pointer transition-colors ${selectedId === n.id ? "bg-acc/12 text-acc" : "hover:bg-panel2"}`}
          style={{ paddingRight: 8 + depth * 18 }}
          onClick={() => { if (hasKids) toggle(n.id); onSelect?.(n.id); }}
        >
          {hasKids
            ? <Icon name="chevd" size={13} className="text-mut shrink-0" style={{ transform: isOpen ? undefined : "rotate(90deg)" }} />
            : <span className="w-[13px] shrink-0 text-mut text-center">─</span>}
          {n.icon && <Icon name={n.icon} size={15} className="shrink-0 text-mut" />}
          <span className="text-sm truncate flex-1">{n.label}</span>
          {n.badge}
        </div>
        {hasKids && isOpen && <div>{render(n.children!, depth + 1)}</div>}
      </div>
    );
  });
  return <div className="select-none">{render(items, 0)}</div>;
}

/* ── Timeline (بند ۳۵) ── */
export function Timeline({ events }: { events: { time: string; label: string; sub?: string; tone: string }[] }) {
  const dot: Record<string, string> = { ok: "bg-ok", nok: "bg-nok", warn: "bg-warn", info: "bg-info", mut: "bg-mut" };
  return (
    <ol className="relative pr-4">
      <span className="absolute right-[5px] top-2 bottom-2 w-px bg-line" />
      {events.map((e, i) => (
        <li key={i} className="relative pb-4 last:pb-0">
          <span className={`absolute right-[-11px] top-1.5 w-2.5 h-2.5 rounded-full ${dot[e.tone] || "bg-mut"} ring-4 ring-panel`} />
          <div className="flex items-baseline gap-2">
            <span className="tabnums text-xs text-mut shrink-0" dir="ltr">{e.time}</span>
            <span className="text-sm font-semibold">{e.label}</span>
          </div>
          {e.sub && <p className="text-[11px] text-mut mt-0.5">{e.sub}</p>}
        </li>
      ))}
    </ol>
  );
}

/* ── کارت بخش با عنوان (Section) ── */
export function Panel({ title, icon, actions, children, className = "", pad = true }: {
  title?: ReactNode; icon?: string; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-line">
          <h3 className="t-h3 font-disp flex items-center gap-2">
            {icon && <Icon name={icon} size={16} className="text-acc" />}{title}
          </h3>
          {actions}
        </header>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

/* ── Empty State با CTA (بند ۴۸) ── */
export function Empty({ title, sub, action, icon = "box" }: { title: string; sub?: string; action?: ReactNode; icon?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="w-14 h-14 rounded-2xl bg-panel2 border border-line flex items-center justify-center text-mut mb-3"><Icon name={icon} size={26} /></div>
      <p className="t-h3 font-disp">{title}</p>
      {sub && <p className="text-xs text-mut mt-1 max-w-sm leading-6">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ── Wizard (بند ۶۳) ── */
export function Steps({ steps, current, onGo }: { steps: string[]; current: number; onGo?: (i: number) => void }) {
  return (
    <ol className="flex items-center gap-1.5 overflow-x-auto pb-1">
      {steps.map((s, i) => {
        const state = i < current ? "done" : i === current ? "active" : "todo";
        return (
          <li key={s} className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => onGo?.(i)} disabled={!onGo}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${state === "active" ? "bg-acc text-accink border-transparent" : state === "done" ? "border-ok/40 text-ok bg-ok/8" : "border-line text-mut"
                }`}>
              <span className="tabnums">{fa(i + 1)}</span>{s}
            </button>
            {i < steps.length - 1 && <Icon name="back" size={12} className="text-mut" />}
          </li>
        );
      })}
    </ol>
  );
}

/* ── نوار ابزار جست‌وجو/فیلتر مشترک ── */
export function Toolbar({ search, onSearch, placeholder, children, onFilters, filterCount }: {
  search?: string; onSearch?: (v: string) => void; placeholder?: string;
  children?: ReactNode; onFilters?: () => void; filterCount?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      {onSearch && <div className="min-w-[210px] flex-1 max-w-sm"><SearchInput value={search || ""} onChange={onSearch} placeholder={placeholder} /></div>}
      {children}
      {onFilters && (
        <Btn kind="soft" onClick={onFilters}>
          <Icon name="filter" size={15} />فیلترها
          {!!filterCount && <span className="bg-acc text-accink rounded-full px-1.5 text-[10px] font-bold tabnums">{fa(filterCount)}</span>}
        </Btn>
      )}
    </div>
  );
}

/* ── نوار افقی مقایسه‌ای (برای MTTR/MTBF/Failure by Equipment) ── */
export function HBars({ data, unit, onPick, tone = "var(--acc)" }: {
  data: { label: string; value: number; sub?: string }[]; unit?: string; onPick?: (label: string) => void; tone?: string;
}) {
  const max = Math.max(1, ...data.map(d => d.value));
  return (
    <div className="space-y-2.5">
      {data.map(d => (
        <button key={d.label} onClick={() => onPick?.(d.label)} disabled={!onPick}
          className={`w-full text-right group ${onPick ? "cursor-pointer" : "cursor-default"}`}>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="truncate group-hover:text-acc transition-colors">{d.label}</span>
            <span className="tabnums text-mut shrink-0">{fa(fmtNum(d.value))} {unit}</span>
          </div>
          <div className="h-2 rounded-full bg-panel2 border border-line overflow-hidden">
            <div className="h-full transition-all" style={{ width: `${(d.value / max) * 100}%`, background: tone, transitionDuration: ".7s" }} />
          </div>
          {d.sub && <div className="text-[10px] text-mut mt-0.5">{d.sub}</div>}
        </button>
      ))}
    </div>
  );
}

/* ── نوار وضعیت تجمعی (Stacked) ── */
export function StackBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0));
  return (
    <div>
      <div className="flex h-3 rounded-full overflow-hidden border border-line bg-panel2">
        {parts.filter(p => p.value > 0).map(p => (
          <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />
        ))}
      </div>
      <div className="flex flex-wrap gap-3 mt-2">
        {parts.map(p => (
          <span key={p.label} className="flex items-center gap-1.5 text-[11px] text-mut">
            <i className="w-2.5 h-2.5 rounded-sm" style={{ background: p.color }} />{p.label}
            <b className="tabnums text-ink">{fa(p.value)}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

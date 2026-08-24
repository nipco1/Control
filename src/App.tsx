/* ── NIPCO CMMS/EAM — پوسته اصلی (Industrial Enterprise Shell) ── */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, Logo } from "./components/icons";
import { Badge, Btn, useNow } from "./components/ui";
import { SkeletonCards } from "./components/ds";
import Login from "./views/Login";
import Dashboard from "./views/Dashboard";
import Control from "./views/Control";
import ControlForm, { PrintSheet } from "./views/ControlForm";
import { useDB, getSessionUser, logout, can, flushSync, printBus, toastBus, eqById, mutate, type PrintPayload } from "./lib/store";
import { useEam, computeKpis, slaPct } from "./lib/eam-store";
import type { User } from "./lib/types";
import { dateTitle, todayKey, nowHMS, fa } from "./lib/jalali";

const Reports = lazy(() => import("./views/Reports"));
const Manage = lazy(() => import("./views/Manage"));
const Settings = lazy(() => import("./views/Settings"));
const EamDash = lazy(() => import("./views/eam/Dash"));
const Assets = lazy(() => import("./views/eam/Assets").then(m => ({ default: m.Assets })));
const AssetDetail = lazy(() => import("./views/eam/Assets").then(m => ({ default: m.AssetDetail })));
const Pm = lazy(() => import("./views/eam/Pm"));
const Em = lazy(() => import("./views/eam/Em"));
const Wo = lazy(() => import("./views/eam/Wo"));
const Planning = lazy(() => import("./views/eam/Planning"));
const Parts = lazy(() => import("./views/eam/Parts"));
const Analytics = lazy(() => import("./views/eam/Analytics"));
const Admin = lazy(() => import("./views/eam/Admin"));

type Params = Record<string, string | number | undefined>;
type Route = { name: string; params: Params; n: number };

interface NavItem { id: string; label: string; icon: string; perm: string; hidden?: boolean; badge?: "pm" | "em" | "wo" }
interface NavGroup { title: string; items: NavItem[] }

const NAV_GROUPS: NavGroup[] = [
  {
    title: "نمای کلی", items: [
      { id: "eam", label: "داشبورد نت", icon: "gauge", perm: "dashboard:view" },
      { id: "dashboard", label: "داشبورد کنترل روزانه", icon: "dashboard", perm: "dashboard:view" },
    ],
  },
  {
    title: "عملیات نگهداری", items: [
      { id: "assets", label: "تجهیزات و دارایی", icon: "factory", perm: "equipment:view" },
      { id: "asset", label: "پرونده تجهیز", icon: "factory", perm: "equipment:view", hidden: true },
      { id: "pm", label: "نگهداری پیشگیرانه", icon: "calendar", perm: "control:view", badge: "pm" },
      { id: "em", label: "تعمیرات اضطراری", icon: "wrench", perm: "control:view", badge: "em" },
      { id: "wo", label: "دستورکار", icon: "list", perm: "control:view", hidden: true },
      { id: "planning", label: "برنامه‌ریزی و تخصیص", icon: "users", perm: "control:view" },
      { id: "parts", label: "انبار قطعات", icon: "box", perm: "control:view" },
    ],
  },
  {
    title: "کنترل روزانه", items: [
      { id: "control", label: "کنترل روزانه", icon: "clipboard", perm: "control:view" },
      { id: "form", label: "فرم کنترل", icon: "edit", perm: "control:view", hidden: true },
    ],
  },
  {
    title: "تحلیل و گزارش", items: [
      { id: "analytics", label: "تحلیل و شاخص‌ها", icon: "chart", perm: "reports:view" },
      { id: "reports", label: "گزارشات کنترل", icon: "file", perm: "reports:view" },
    ],
  },
  {
    title: "مدیریت", items: [
      { id: "manage", label: "تجهیزات و گروه‌ها", icon: "layers", perm: "equipment:view" },
      { id: "admin", label: "مدیریت سامانه", icon: "shield", perm: "settings:view" },
      { id: "settings", label: "تنظیمات", icon: "cog", perm: "settings:view" },
    ],
  },
];

const ALL_NAV = NAV_GROUPS.flatMap(g => g.items);
const ROLE_FA: Record<string, string> = { admin: "مدیر سیستم", supervisor: "سرپرست نت", engineer: "کارشناس نت", technician: "تکنسین", viewer: "ممیز" };

export default function App() {
  const db = useDB();
  const eam = useEam();
  const [user, setUser] = useState<User | null>(getSessionUser());
  const [route, setRoute] = useState<Route>({ name: "eam", params: {}, n: 0 });
  const [online, setOnline] = useState(navigator.onLine);
  const [toasts, setToasts] = useState<{ id: string; text: string; kind: string }[]>([]);
  const [print, setPrint] = useState<PrintPayload | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(localStorage.getItem("nipco.side") === "1");
  const [navQ, setNavQ] = useState("");
  const [bellOpen, setBellOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = db.theme || "industrial";
    if (db.branding.primary) root.style.setProperty("--acc", db.branding.primary);
    if (db.branding.radius != null) root.style.setProperty("--radius", `${db.branding.radius}px`);
  }, [db.theme, db.branding.primary, db.branding.radius]);

  useEffect(() => {
    const on = () => { setOnline(true); setTimeout(flushSync, 700); };
    const off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => toastBus.on(t => {
    setToasts(p => [...p, t]);
    setTimeout(() => setToasts(p => p.filter(x => x.id !== t.id)), 3800);
  }), []);

  useEffect(() => {
    const un = printBus.on(p => { setPrint(p); setTimeout(() => window.print(), 320); });
    const after = () => setPrint(null);
    window.addEventListener("afterprint", after);
    return () => { un(); window.removeEventListener("afterprint", after); };
  }, []);

  /* میان‌بر جست‌وجوی سراسری */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(p => !p); }
      if (e.key === "Escape") { setPalette(false); setBellOpen(false); setUserMenu(false); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const nav = (name: string, params: Params = {}) => {
    setRoute(r => ({ name, params, n: r.n + 1 }));
    setSideOpen(false); setBellOpen(false); setUserMenu(false); setPalette(false);
  };

  if (!user) {
    return (
      <>
        <Login onLogin={u => { setUser(u); nav("eam"); }} />
        <ToastHost toasts={toasts} />
      </>
    );
  }

  const k = computeKpis(eam);
  const pendingSync = db.sync.filter(s => s.status !== "synced").length;
  const today = todayKey();

  const badgeOf = (b?: NavItem["badge"]) =>
    b === "pm" ? k.pmDue + k.pmOverdue : b === "em" ? k.emOpen : b === "wo" ? k.woOpen : 0;

  const notifs = useMemo(() => {
    const out: { id: string; icon: string; tone: string; text: string; sub: string; go: () => void }[] = [];
    eam.pms.filter(p => p.status === "overdue").slice(0, 3).forEach(p => out.push({
      id: `pm-${p.id}`, icon: "calendar", tone: "text-nok", text: `PM عقب‌افتاده: ${p.title}`,
      sub: `${eqById(db, p.eqId)?.name} — سررسید ${fa(p.dueKey)}`, go: () => nav("pm", { open: p.id }),
    }));
    eam.ems.filter(e => e.priority === "critical" && !["done", "closed"].includes(e.stage)).slice(0, 3).forEach(e => out.push({
      id: `em-${e.id}`, icon: "flame", tone: "text-nok", text: `خرابی بحرانی: ${e.title}`,
      sub: `${eqById(db, e.eqId)?.name} — مصرف SLA ${fa(slaPct(e))}%`, go: () => nav("em", { open: e.id }),
    }));
    eam.parts.filter(p => p.stock - p.reserved < p.min).slice(0, 2).forEach(p => out.push({
      id: `pt-${p.id}`, icon: "box", tone: "text-warn", text: `کمبود قطعه: ${p.name}`,
      sub: `موجودی قابل استفاده ${fa(p.stock - p.reserved)} از حد ${fa(p.min)}`, go: () => nav("parts"),
    }));
    db.controls.filter(c => c.dateKey === today && c.status === "nok").slice(0, 3).forEach(c => out.push({
      id: c.id, icon: "alert", tone: "text-nok", text: `انحراف کنترل روزانه: ${eqById(db, c.equipmentId)?.name || "تجهیز"}`,
      sub: "ثبت‌شده در فرم کنترل امروز", go: () => nav("form", { equipmentId: c.equipmentId, controlId: c.id }),
    }));
    if (pendingSync) out.push({
      id: "sync", icon: "sync", tone: "text-warn", text: `${fa(pendingSync)} رکورد در صف همگام‌سازی`,
      sub: "با اتصال به شبکه به‌صورت خودکار ارسال می‌شود", go: () => nav("settings"),
    });
    return out;
  }, [db, eam, today, pendingSync]);

  const groups = NAV_GROUPS.map(g => ({
    title: g.title,
    items: g.items.filter(n => !n.hidden && can(n.perm) && (!navQ || n.label.includes(navQ))),
  })).filter(g => g.items.length > 0);

  const current = ALL_NAV.find(n => n.id === route.name);

  return (
    <div id="app-shell" className="min-h-screen flex">
      {/* ── Sidebar ── */}
      <aside className={`fixed lg:static inset-y-0 right-0 z-50 bg-panel border-l border-line flex flex-col transition-all duration-200 ${collapsed ? "lg:w-[68px]" : "lg:w-64"} w-64 ${sideOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"}`}>
        <div className="flex items-center gap-3 px-4 h-16 border-b border-line shrink-0">
          <Logo size={34} />
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-disp text-lg leading-none truncate" style={{ color: "var(--acc)" }}>{db.branding.logoText}</div>
              <div className="text-[9.5px] text-mut mt-0.5 font-semibold">سامانه نگهداری و تعمیرات</div>
            </div>
          )}
          <button className="mr-auto p-1.5 rounded-lg text-mut hover:text-ink hover:bg-panel2 hidden lg:block"
            title={collapsed ? "باز کردن منو" : "جمع کردن منو"}
            onClick={() => { setCollapsed(c => { localStorage.setItem("nipco.side", c ? "0" : "1"); return !c; }); }}>
            <Icon name={collapsed ? "chevr" : "back"} size={16} />
          </button>
          <button className="lg:hidden p-1.5 text-mut" onClick={() => setSideOpen(false)}><Icon name="x" size={18} /></button>
        </div>

        {!collapsed && (
          <div className="px-3 pt-3">
            <div className="relative">
              <Icon name="search" size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-mut" />
              <input className="inp !py-2 !pr-8 !text-xs" placeholder="جست‌وجوی منو…" value={navQ} onChange={e => setNavQ(e.target.value)} />
            </div>
          </div>
        )}

        <nav className="flex-1 py-3 px-2.5 space-y-3 overflow-y-auto">
          {groups.map(g => (
            <div key={g.title}>
              {!collapsed && <div className="t-label text-mut px-2 pb-1.5">{g.title}</div>}
              <div className="space-y-1">
                {g.items.map(n => {
                  const active = route.name === n.id || (n.id === "assets" && route.name === "asset");
                  const count = badgeOf(n.badge);
                  return (
                    <button key={n.id} onClick={() => nav(n.id)} title={collapsed ? n.label : undefined}
                      className={`relative w-full flex items-center gap-3 ${collapsed ? "justify-center px-2" : "px-3"} py-2.5 rounded-lg text-[13px] font-bold transition-all ${active ? "bg-acc/12 text-acc" : "text-mut hover:text-ink hover:bg-panel2"}`}>
                      {active && <span className="absolute right-0 top-2 bottom-2 w-[3px] rounded-full bg-acc" />}
                      <Icon name={n.icon} size={18} />
                      {!collapsed && <span className="truncate">{n.label}</span>}
                      {!collapsed && count > 0 && (
                        <span className="mr-auto tabnums text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-nok/15 text-nok border border-nok/25">{fa(count)}</span>
                      )}
                      {collapsed && count > 0 && <span className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-nok" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {groups.length === 0 && <p className="text-[11px] text-mut text-center py-6">موردی یافت نشد</p>}
        </nav>

        <div className="p-3 border-t border-line shrink-0">
          {!collapsed && (
            <div className="flex items-center gap-2 text-[11px] text-mut mb-2.5">
              <Icon name={online ? "wifi" : "wifioff"} size={14} className={online ? "text-ok" : "text-nok"} />
              {online ? "آنلاین — Sync فعال" : "آفلاین — ذخیره محلی"}
              <span className="mr-auto tabnums" dir="ltr">v{db.branding.version}</span>
            </div>
          )}
          <button onClick={() => { logout(); setUser(null); }} title="خروج از سامانه"
            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-line text-sm font-bold text-mut hover:text-nok hover:border-nok/40 transition-colors pressable`}>
            <Icon name="logout" size={17} />{!collapsed && "خروج از سامانه"}
          </button>
        </div>
      </aside>
      {sideOpen && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSideOpen(false)} />}

      {/* ── Main ── */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-panel/90 backdrop-blur-md border-b border-line">
          <div className="h-[3px] hz" />
          <div className="flex items-center gap-2 px-3 lg:px-6 h-16">
            <button className="lg:hidden p-2 text-mut hover:text-ink" onClick={() => setSideOpen(true)}><Icon name="list" size={20} /></button>
            <div className="hidden md:flex items-center gap-2 text-sm shrink-0">
              <Icon name={current?.icon || "dashboard"} size={17} className="text-acc" />
              <span className="font-bold">{current?.label || "سامانه"}</span>
            </div>

            <button onClick={() => setPalette(true)}
              className="flex-1 max-w-md mx-2 flex items-center gap-2 px-3 py-2 rounded-lg border border-line bg-panel2/60 text-mut hover:border-line2 text-xs">
              <Icon name="search" size={15} />
              <span className="truncate">جست‌وجوی سراسری: تجهیز، PM، درخواست، قطعه…</span>
              <span className="mr-auto hidden sm:flex items-center gap-1 text-[10px] tabnums border border-line rounded px-1.5 py-0.5" dir="ltr">Ctrl K</span>
            </button>

            <Clock />
            <div className={`hidden xl:flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-[11px] font-bold ${online ? "border-ok/40 text-ok bg-ok/8" : "border-nok/40 text-nok bg-nok/8"}`}>
              <Icon name={online ? "wifi" : "wifioff"} size={13} />{online ? "ONLINE" : "OFFLINE"}
            </div>
            {pendingSync > 0 && (
              <div className="hidden xl:flex items-center gap-1.5 border border-warn/40 text-warn bg-warn/8 rounded-full px-3 py-1.5 text-[11px] font-bold">
                <Icon name="sync" size={13} className="animate-spin" style={{ animationDuration: "2.5s" }} />{fa(pendingSync)} SYNC
              </div>
            )}

            {/* تم */}
            <button className="p-2 rounded-lg text-mut hover:text-ink hover:bg-panel2" title="تغییر تم"
              onClick={() => {
                const order = ["industrial", "light", "contrast"];
                const next = order[(order.indexOf(db.theme || "industrial") + 1) % order.length];
                mutate(d => { d.theme = next; });
              }}>
              <Icon name={db.theme === "light" ? "sun" : db.theme === "contrast" ? "contrast" : "moon"} size={18} />
            </button>

            {/* اعلان‌ها */}
            <div className="relative">
              <button className="relative p-2 rounded-lg text-mut hover:text-ink hover:bg-panel2 transition-colors" onClick={e => { e.stopPropagation(); setBellOpen(o => !o); setUserMenu(false); }}>
                <Icon name="bell" size={19} />
                {notifs.length > 0 && <span className="absolute top-1 left-1 w-2.5 h-2.5 rounded-full bg-nok border-2 border-panel dot-live" />}
              </button>
              {bellOpen && (
                <div className="absolute left-0 mt-2 w-[22rem] card a-pop p-2 z-50" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center gap-2 px-3 py-2 border-b border-line mb-1">
                    <span className="text-xs font-bold">مرکز اعلان‌ها</span>
                    <Badge tone="nok" className="mr-auto">{fa(notifs.length)} مورد</Badge>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {notifs.length === 0 ? (
                      <p className="text-xs text-mut text-center py-8">اعلان جدیدی وجود ندارد</p>
                    ) : notifs.map(n => (
                      <button key={n.id} onClick={n.go} className="w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg hover:bg-panel2 text-right transition-colors">
                        <Icon name={n.icon} size={16} className={`${n.tone} mt-0.5`} />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold truncate">{n.text}</span>
                          <span className="block text-[10.5px] text-mut mt-0.5 truncate">{n.sub}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* کاربر */}
            <div className="relative">
              <button className="flex items-center gap-2.5 pl-2 pr-1 py-1 rounded-lg hover:bg-panel2 transition-colors" onClick={e => { e.stopPropagation(); setUserMenu(o => !o); setBellOpen(false); }}>
                <span className="w-8 h-8 rounded-full bg-acc/15 text-acc border border-acc/30 flex items-center justify-center font-disp">{user.name.slice(0, 1)}</span>
                <span className="hidden sm:block text-right">
                  <span className="block text-xs font-bold leading-4">{user.name}</span>
                  <span className="block text-[10px] text-mut">{ROLE_FA[user.role]}</span>
                </span>
                <Icon name="chevd" size={14} className="text-mut hidden sm:block" />
              </button>
              {userMenu && (
                <div className="absolute left-0 mt-2 w-56 card a-pop p-2 z-50" onClick={e => e.stopPropagation()}>
                  <div className="px-3 py-2 border-b border-line mb-1">
                    <div className="text-xs font-bold">{user.name}</div>
                    <div className="text-[10.5px] text-mut">{ROLE_FA[user.role]}</div>
                  </div>
                  <button onClick={() => nav("admin")} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-panel2 text-right text-sm"><Icon name="shield" size={16} className="text-mut" />مدیریت سامانه</button>
                  <button onClick={() => nav("settings")} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-panel2 text-right text-sm"><Icon name="cog" size={16} className="text-mut" />تنظیمات</button>
                  <button onClick={() => { logout(); setUser(null); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-nok/10 text-right text-sm text-nok"><Icon name="logout" size={16} />خروج</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6" onClick={() => { setBellOpen(false); setUserMenu(false); }}>
          <Suspense fallback={<SkeletonCards count={6} />}>
            {route.name === "eam" && <EamDash key={route.n} user={user} nav={nav} />}
            {route.name === "dashboard" && <Dashboard key={route.n} user={user} nav={nav} />}
            {route.name === "assets" && <Assets key={route.n} nav={nav} params={route.params} />}
            {route.name === "asset" && <AssetDetail key={route.n} nav={nav} params={route.params} />}
            {route.name === "pm" && <Pm key={route.n} nav={nav} params={route.params} />}
            {route.name === "em" && <Em key={route.n} nav={nav} params={route.params} />}
            {route.name === "wo" && <Wo key={route.n} nav={nav} params={route.params} />}
            {route.name === "planning" && <Planning key={route.n} nav={nav} />}
            {route.name === "parts" && <Parts key={route.n} nav={nav} />}
            {route.name === "analytics" && <Analytics key={route.n} nav={nav} params={route.params} />}
            {route.name === "admin" && <Admin key={route.n} nav={nav} params={route.params} />}
            {route.name === "control" && <Control key={route.n} user={user} nav={nav} />}
            {route.name === "form" && <ControlForm key={route.n} user={user} nav={nav} params={route.params} />}
            {route.name === "reports" && <Reports key={route.n} user={user} nav={nav} params={route.params} />}
            {route.name === "manage" && <Manage key={route.n} user={user} params={route.params} />}
            {route.name === "settings" && <Settings user={user} />}
          </Suspense>
          <footer className="mt-10 pt-4 border-t border-line flex flex-wrap items-center gap-2 text-[11px] text-mut">
            <Logo size={18} />
            <span>{db.branding.footer}</span>
            <span className="mr-auto tabnums" dir="ltr">NIPCO CMMS/EAM v{db.branding.version} — طراحی و تحلیل: محمد روشندل</span>
          </footer>
        </main>
      </div>

      {palette && <Palette onClose={() => setPalette(false)} nav={nav} />}
      <ToastHost toasts={toasts} />

      {print && createPortal(
        print.kind === "control" && print.controlId ? <PrintSheet controlId={print.controlId} /> :
          <div className="print-sheet">
            <div style={{ fontWeight: 900, fontSize: 15, marginBottom: 6 }}>شرکت NIPCO — {print.title}</div>
            <table>
              <thead><tr>{print.headers?.map(h => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{print.rows?.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
            <div style={{ fontSize: 10, color: "#666", marginTop: 8 }} dir="ltr">Generated {todayKey()} - {nowHMS()} — NIPCO CMMS</div>
          </div>,
        document.getElementById("print-root")!
      )}
    </div>
  );
}

/* ── جست‌وجوی سراسری (Command Palette) ── */
function Palette({ onClose, nav }: { onClose: () => void; nav: (n: string, p?: Params) => void }) {
  const db = useDB();
  const eam = useEam();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);

  const results = useMemo(() => {
    const out: { id: string; icon: string; kind: string; label: string; sub: string; go: () => void }[] = [];
    const s = q.trim().toLowerCase();
    ALL_NAV.filter(n => !n.hidden && can(n.perm) && (!s || n.label.toLowerCase().includes(s)))
      .forEach(n => out.push({ id: `nav-${n.id}`, icon: n.icon, kind: "صفحه", label: n.label, sub: "رفتن به صفحه", go: () => nav(n.id) }));
    if (s) {
      db.equipments.filter(e => `${e.name} ${e.code} ${e.serial}`.toLowerCase().includes(s)).slice(0, 6)
        .forEach(e => out.push({ id: `eq-${e.id}`, icon: "factory", kind: "تجهیز", label: e.name, sub: `${e.code} — ${e.hall}`, go: () => nav("asset", { id: e.id }) }));
      eam.pms.filter(p => p.title.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)).slice(0, 5)
        .forEach(p => out.push({ id: `pm-${p.id}`, icon: "calendar", kind: "PM", label: p.title, sub: `${p.code} — سررسید ${fa(p.dueKey)}`, go: () => nav("pm", { open: p.id }) }));
      eam.ems.filter(e => e.title.toLowerCase().includes(s) || e.code.toLowerCase().includes(s)).slice(0, 5)
        .forEach(e => out.push({ id: `em-${e.id}`, icon: "wrench", kind: "EM", label: e.title, sub: `${e.code} — ${eqById(db, e.eqId)?.name}`, go: () => nav("em", { open: e.id }) }));
      eam.wos.filter(w => w.title.toLowerCase().includes(s) || w.code.toLowerCase().includes(s)).slice(0, 5)
        .forEach(w => out.push({ id: `wo-${w.id}`, icon: "list", kind: "دستورکار", label: w.title, sub: w.code, go: () => nav("wo", { id: w.id }) }));
      eam.parts.filter(p => `${p.name} ${p.code}`.toLowerCase().includes(s)).slice(0, 5)
        .forEach(p => out.push({ id: `pt-${p.id}`, icon: "box", kind: "قطعه", label: p.name, sub: `${p.code} — موجودی ${fa(p.stock)}`, go: () => nav("parts") }));
    }
    return out.slice(0, 24);
  }, [q, db, eam, nav]);

  useEffect(() => setIdx(0), [q]);

  return createPortal(
    <div className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4" onClick={onClose}>
      <div className="card w-full max-w-2xl a-pop overflow-hidden" onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === "ArrowDown") { e.preventDefault(); setIdx(i => Math.min(results.length - 1, i + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setIdx(i => Math.max(0, i - 1)); }
          if (e.key === "Enter") { results[idx]?.go(); }
        }}>
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-line">
          <Icon name="search" size={18} className="text-acc" />
          <input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder="نام تجهیز، کد PM، درخواست تعمیر، قطعه یا صفحه…"
            className="flex-1 bg-transparent outline-none text-sm" />
          <span className="text-[10px] text-mut border border-line rounded px-1.5 py-0.5" dir="ltr">ESC</span>
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="text-xs text-mut text-center py-10">نتیجه‌ای یافت نشد</p>
          ) : results.map((r, i) => (
            <button key={r.id} onClick={r.go} onMouseEnter={() => setIdx(i)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-right transition-colors ${i === idx ? "bg-acc/10" : "hover:bg-panel2"}`}>
              <Icon name={r.icon} size={17} className="text-acc shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold truncate">{r.label}</span>
                <span className="block text-[10.5px] text-mut truncate">{r.sub}</span>
              </span>
              <Badge tone="mut">{r.kind}</Badge>
            </button>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-line flex items-center gap-3 text-[10px] text-mut">
          <span>↑ ↓ حرکت</span><span>Enter انتخاب</span><span>Ctrl+K باز و بسته</span>
        </div>
      </div>
    </div>,
    document.body
  );
}

function Clock() {
  useNow(1000);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  useEffect(() => {
    setDate(dateTitle(todayKey()));
    const i = setInterval(() => { setDate(dateTitle(todayKey())); setTime(nowHMS()); }, 1000);
    setTime(nowHMS());
    return () => clearInterval(i);
  }, []);
  return (
    <div className="hidden 2xl:flex items-center gap-2.5 border border-line rounded-lg px-3.5 py-1.5 bg-panel2/50">
      <Icon name="clock" size={15} className="text-acc" />
      <div className="leading-4">
        <div className="text-[11px] font-bold tabnums">{fa(date)}</div>
        <div className="text-[10px] text-mut tabnums" dir="ltr">{time}</div>
      </div>
    </div>
  );
}

function ToastHost({ toasts }: { toasts: { id: string; text: string; kind: string }[] }) {
  return (
    <div className="fixed bottom-5 left-5 z-[100] space-y-2 max-w-sm">
      {toasts.map(t => (
        <div key={t.id} className={`a-side card px-4 py-3 flex items-center gap-2.5 text-sm border-r-4 ${t.kind === "ok" ? "!border-r-ok" : t.kind === "err" ? "!border-r-nok" : "!border-r-info"}`}>
          <Icon name={t.kind === "ok" ? "check" : t.kind === "err" ? "alert" : "info"} size={17}
            className={t.kind === "ok" ? "text-ok" : t.kind === "err" ? "text-nok" : "text-info"} />
          {t.text}
        </div>
      ))}
    </div>
  );
}

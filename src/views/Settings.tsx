/* ── تنظیمات سامانه (بندهای ۱۳، ۱۶، ۱۷، ۲۰، ۲۱، ۲۲ سند) ── */
import { Fragment, useRef, useState } from "react";
import { Icon, Logo } from "../components/icons";
import { Badge, Btn, Confirm, EmptyState, Field, Modal, Reveal, Select, Tabs, Toggle, download } from "../components/ui";
import { useDB, mutate, toast, can, exportBackup, importBackup, resetAll, lastOpHours, saveUser, uid } from "../lib/store";
import { csvFile } from "../lib/csv";
import { ROLE_NAMES, type RoleId, type User } from "../lib/types";
import { fa, todayKey, nowHM, todayJ } from "../lib/jalali";
import { COVER_IMG } from "./Login";

const MODULES: [string, string][] = [["dashboard", "داشبورد"], ["control", "کنترل روزانه"], ["reports", "گزارشات"], ["equipment", "تجهیزات و گروه‌ها"], ["settings", "تنظیمات"]];
const ACTIONS: [string, string][] = [["view", "مشاهده"], ["create", "ایجاد"], ["edit", "ویرایش"], ["delete", "حذف"], ["submit", "ثبت نهایی"], ["export", "خروجی"], ["print", "چاپ"], ["approve", "تایید / ابطال"]];
const ROLES = Object.keys(ROLE_NAMES) as RoleId[];
const THEMES = [
  { id: "industrial", name: "Industrial Dark", desc: "تاریک صنعتی — پیش‌فرض خطوط تولید", colors: ["#0d1117", "#151b23", "#f5a623"] },
  { id: "light", name: "Corporate Light", desc: "روشن سازمانی — اتاق‌های اداری", colors: ["#eef1f5", "#ffffff", "#c07f10"] },
  { id: "contrast", name: "High Contrast", desc: "کنتراست بالا — محیط‌های پرنور سوله", colors: ["#000000", "#141414", "#ffd60a"] },
];

export default function Settings({ user }: { user: User }) {
  const db = useDB();
  const isAdmin = user.role === "admin";
  const canEdit = can("settings:edit");
  const [uModal, setUModal] = useState<User | "new" | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /* هر تب فقط برای دارندگان دسترسی متناظر رندر می‌شود */
  const tabs = [
    { id: "branding", label: "برندینگ و صفحه ورود", icon: "palette", show: canEdit },
    { id: "themes", label: "تم‌ها", icon: "moon", show: true },
    { id: "users", label: "کاربران", icon: "users", show: isAdmin },
    { id: "perms", label: "ماتریس دسترسی", icon: "shield", show: isAdmin },
    { id: "plc", label: "ارتباطات صنعتی PLC", icon: "plug", show: canEdit },
    { id: "backup", label: "پشتیبان‌گیری", icon: "database", show: isAdmin },
    { id: "logs", label: "لاگ فعالیت‌ها", icon: "history", show: isAdmin || user.role === "supervisor" },
    { id: "years", label: "سال شمسی و آرشیو", icon: "calendar", show: isAdmin },
  ].filter(t => t.show);
  const [tab, setTab] = useState(tabs[0]?.id ?? "themes");
  const active = tabs.some(t => t.id === tab) ? tab : (tabs[0]?.id ?? "themes");

  return (
    <div className="space-y-4">
      <Reveal><div>
        <h1 className="font-disp text-2xl">تنظیمات سامانه</h1>
        <p className="text-xs text-mut mt-1">پیکربندی زنده بدون دست‌کاری سورس‌کد — همه تغییرات در Audit Log ثبت می‌شود</p>
      </div></Reveal>
      <Reveal delay={50}><Tabs tabs={tabs} value={active} onChange={setTab} /></Reveal>

      {active === "branding" && <BrandingTab />}
      {active === "themes" && <ThemesTab />}
      {active === "users" && (
        <div className="space-y-3">
          {isAdmin && <Btn kind="primary" onClick={() => setUModal("new")}><Icon name="plus" size={16} />کاربر جدید</Btn>}
          <div className="card overflow-hidden">
            <table className="tbl">
              <thead><tr><th>نام</th><th>نام کاربری</th><th>نقش</th><th>دسترسی گروه‌ها</th><th>وضعیت</th>{isAdmin && <th>عملیات</th>}</tr></thead>
              <tbody>
                {db.users.map(u => (
                  <tr key={u.id}>
                    <td className="font-semibold flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-acc/12 text-acc border border-acc/25 flex items-center justify-center font-disp">{u.name.slice(0, 1)}</span>{u.name}
                    </td>
                    <td className="tabnums text-mut" dir="ltr">{u.username}</td>
                    <td><Badge tone={u.role === "admin" ? "acc" : u.role === "technician" ? "info" : "mut"}>{ROLE_NAMES[u.role]}</Badge></td>
                    <td className="text-xs text-mut">{u.groupIds === "all" ? "همه گروه‌ها" : (u.groupIds as string[]).map(id => db.groups.find(g => g.id === id)?.name).filter(Boolean).join("، ")}</td>
                    <td><Badge tone={u.active ? "ok" : "nok"}>{u.active ? "فعال" : "غیرفعال"}</Badge></td>
                    {isAdmin && <td>
                      <div className="flex gap-0.5">
                        <button className="p-1.5 rounded-md hover:bg-panel2 text-mut hover:text-acc" onClick={() => setUModal(u)}><Icon name="edit" size={15} /></button>
                        {u.id !== user.id && (
                          <button className="p-1.5 rounded-md hover:bg-panel2 text-mut hover:text-warn" title="فعال/غیرفعال"
                            onClick={() => mutate(d => { const x = d.users.find(y => y.id === u.id)!; x.active = !x.active; }, { action: "UPDATE", entity: "Users", detail: `${u.active ? "غیرفعال" : "فعال"}‌سازی کاربر «${u.name}»` })}>
                            <Icon name={u.active ? "eye" : "check"} size={15} />
                          </button>
                        )}
                      </div>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {uModal && <UserModal init={uModal === "new" ? null : uModal} onClose={() => setUModal(null)} />}
        </div>
      )}

      {active === "perms" && (
        <div className="card overflow-hidden">
          <div className="overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="min-w-44">ماژول / دسترسی</th>
                  {ROLES.map(r => <th key={r} className="text-center !text-[11px]">{ROLE_NAMES[r].split(" ")[0]}</th>)}
                </tr>
              </thead>
              <tbody>
                {MODULES.map(([m, mName]) => (
                  <Fragment key={m}>
                    <tr className="bg-panel2/60"><td colSpan={ROLES.length + 1} className="font-disp !py-2">{mName}</td></tr>
                    {ACTIONS.map(([a, aName]) => (
                      <tr key={m + a}>
                        <td className="text-mut text-xs">{aName} <span className="tabnums text-[10px]" dir="ltr">({m}:{a})</span></td>
                        {ROLES.map(r => (
                          <td key={r} className="text-center">
                            <input type="checkbox" className="accent-[var(--acc)] w-4 h-4 cursor-pointer" disabled={!isAdmin}
                              checked={db.perms[r]?.[`${m}:${a}`] ?? false}
                              onChange={e => mutate(d => { d.perms[r] = { ...d.perms[r], [`${m}:${a}`]: e.target.checked }; }, { action: "UPDATE", entity: "RolePermissions", detail: `تغییر دسترسی ${mName}/${aName} برای نقش ${ROLE_NAMES[r]}` })} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-mut px-4 py-3 border-t border-line">تفکیک سطح دسترسی بر اساس ماژول، عملیات و نقش — تغییرات بلافاصله در منوها و دکمه‌ها اعمال می‌شود.</p>
        </div>
      )}

      {active === "plc" && (
        <div className="grid md:grid-cols-2 gap-3.5">
          {Object.values(db.plc).map((p, i) => {
            const eq = db.equipments.find(e => e.id === p.equipmentId);
            const last = lastOpHours(db, p.equipmentId);
            return (
              <Reveal key={p.equipmentId} delay={i * 40}>
                <div className="card p-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-10 h-10 rounded-lg bg-info/10 text-info border border-info/25 flex items-center justify-center"><Icon name="server" size={19} /></span>
                      <div><div className="font-bold text-sm">{eq?.name}</div><div className="text-[11px] text-mut tabnums" dir="ltr">{eq?.code}</div></div>
                    </div>
                    <Badge tone={p.status === "connected" ? "ok" : p.status === "timeout" ? "warn" : "nok"}>
                      <span className={`w-1.5 h-1.5 rounded-full ${p.status === "connected" ? "bg-ok dot-live" : "bg-nok"}`} />
                      {{ connected: "Connected", disconnected: "Disconnected", timeout: "Timeout", error: "Error" }[p.status]}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3.5 text-center">
                    {[["پروتکل", p.protocol], ["آدرس", `${p.ip}:${p.port}`], ["Slave / Node", p.protocol === "MODBUS-TCP" ? `ID ${p.slaveId}` : p.register], ["رجیستر", p.register], ["Polling", `${p.polling}ms`], ["آخرین دیتا", p.lastRead || "—"]].map(([k, v]) => (
                      <div key={k as string} className="bg-panel2/70 border border-line rounded-lg py-1.5 px-1">
                        <div className="text-[10px] text-mut">{k}</div><div className="text-[11px] font-bold tabnums truncate" dir="ltr">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-3.5">
                    <Btn size="sm" kind="soft" onClick={() => {
                      mutate(d => { const x = d.plc[p.equipmentId]; x.status = x.status === "connected" ? "disconnected" : "connected"; },
                        { action: "UPDATE", entity: "IndustrialSettings", detail: `تست اتصال ${eq?.code} → ${p.status === "connected" ? "قطع" : "وصل"}` });
                    }}><Icon name="sync" size={14} />تست اتصال</Btn>
                    <Btn size="sm" kind="outline" disabled={p.status !== "connected"} onClick={() => {
                      const base = last?.hours ?? 1000;
                      const val = Number((base + 5 + Math.random() * 4).toFixed(1));
                      mutate(d => {
                        d.opHours.unshift({ id: uid(), equipmentId: p.equipmentId, hours: val, diff: last ? Number((val - last.hours).toFixed(1)) : null, source: "AUTO", techId: user.id, dateKey: todayKey(), time: nowHM(), note: "قرائت خودکار از Modbus Gateway" });
                        d.plc[p.equipmentId].lastRead = `${todayKey()} - ${nowHM()}`;
                      }, { action: "SYNC", entity: "OperatingHours", detail: `قرائت AUTO از PLC برای ${eq?.code}: ${val} ساعت` });
                      toast(`مقدار ${val} ساعت از PLC خوانده و ثبت شد (AUTO)`, "info");
                    }}><Icon name="download" size={14} />خواندن مقدار (AUTO)</Btn>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      )}

      {active === "backup" && (
        <div className="grid md:grid-cols-3 gap-4">
          <div className="card p-5">
            <span className="w-11 h-11 rounded-xl bg-ok/12 text-ok border border-ok/25 flex items-center justify-center mb-3"><Icon name="download" size={22} /></span>
            <h3 className="font-disp text-lg">پشتیبان‌گیری فوری</h3>
            <p className="text-xs text-mut leading-6 mt-1">دانلود کامل پایگاه‌داده شامل تجهیزات، گروه‌ها، چک‌لیست‌ها، فرم‌ها، ساعت کارکرد و تنظیمات برندینگ (JSON).</p>
            <Btn kind="ok" className="mt-4 w-full" onClick={() => { exportBackup(); toast("فایل پشتیبان دانلود شد", "ok"); }}><Icon name="database" size={16} />Backup اکنون</Btn>
          </div>
          <div className="card p-5">
            <span className="w-11 h-11 rounded-xl bg-info/12 text-info border border-info/25 flex items-center justify-center mb-3"><Icon name="upload" size={22} /></span>
            <h3 className="font-disp text-lg">بازیابی (Restore)</h3>
            <p className="text-xs text-mut leading-6 mt-1">بازیابی امن از فایل پشتیبان — کل داده فعلی جایگزین می‌شود و در لاگ امنیتی ثبت خواهد شد.</p>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={e => {
              const f = e.target.files?.[0]; if (!f) return;
              f.text().then(t => { if (importBackup(t)) toast("پایگاه‌داده با موفقیت بازیابی شد", "ok"); else toast("فایل نامعتبر است", "err"); });
              e.target.value = "";
            }} />
            <Btn kind="soft" className="mt-4 w-full" onClick={() => fileRef.current?.click()}><Icon name="upload" size={16} />انتخاب فایل Restore</Btn>
          </div>
          <div className="card p-5 border-nok/30">
            <span className="w-11 h-11 rounded-xl bg-nok/12 text-nok border border-nok/25 flex items-center justify-center mb-3"><Icon name="alert" size={22} /></span>
            <h3 className="font-disp text-lg">بازنشانی داده نمایشی</h3>
            <p className="text-xs text-mut leading-6 mt-1">حذف همه تغییرات و بازگشت به Seed اولیه سامانه — نیازمند تایید کتبی.</p>
            <Btn kind="danger" className="mt-4 w-full" onClick={() => setResetOpen(true)}><Icon name="trash" size={16} />Reset سامانه</Btn>
          </div>
          <div className="card p-4 md:col-span-3">
            <h3 className="font-disp mb-2 text-base">تاریخچه پشتیبان‌گیری</h3>
            {db.logs.filter(l => l.action === "BACKUP").length ? (
              <div className="space-y-1.5">{db.logs.filter(l => l.action === "BACKUP").slice(0, 5).map(l => (
                <div key={l.id} className="flex items-center gap-3 text-xs bg-panel2/50 border border-line rounded-lg px-3 py-2">
                  <Icon name="database" size={14} className="text-ok" /><span className="flex-1">{l.detail}</span>
                  <span className="text-mut tabnums" dir="ltr">{l.dateKey} - {l.time}</span><span className="text-mut">{l.userName}</span>
                </div>))}
              </div>
            ) : <EmptyState icon="database" title="هنوز پشتیبانی ثبت نشده" />}
          </div>
        </div>
      )}

      {active === "logs" && <LogsTab />}
      {active === "years" && <YearsTab />}

      <Confirm open={resetOpen} onClose={() => setResetOpen(false)} danger title="بازنشانی کامل سامانه" yesLabel="بله، بازنشانی کن"
        text={<>همه داده‌های جاری حذف و داده اولیه (Seed) بارگذاری می‌شود. برای تایید نهایی پس از کلیک، پیام موفقیت نمایش داده خواهد شد.</>}
        onYes={() => { resetAll(); toast("سامانه به داده اولیه بازنشانی شد", "info"); }} />
    </div>
  );
}

function BrandingTab() {
  const db = useDB();
  const [b, setB] = useState({ ...db.branding });
  const dirty = JSON.stringify(b) !== JSON.stringify(db.branding);
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="card p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="متن لوگو"><input className="inp" dir="ltr" value={b.logoText} onChange={e => setB({ ...b, logoText: e.target.value })} /></Field>
          <Field label="نسخه سیستم"><input className="inp" dir="ltr" value={b.version} onChange={e => setB({ ...b, version: e.target.value })} /></Field>
        </div>
        <Field label="عنوان سیستم"><input className="inp" value={b.title} onChange={e => setB({ ...b, title: e.target.value })} /></Field>
        <Field label="زیرعنوان (انگلیسی)"><input className="inp" dir="ltr" value={b.subtitle} onChange={e => setB({ ...b, subtitle: e.target.value })} /></Field>
        <Field label="متن خوش‌آمدگویی"><textarea className="inp min-h-20" value={b.welcome} onChange={e => setB({ ...b, welcome: e.target.value })} /></Field>
        <Field label="پاورقی / کپی‌رایت"><input className="inp" value={b.footer} onChange={e => setB({ ...b, footer: e.target.value })} /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="رنگ اصلی برند (Primary)">
            <div className="flex items-center gap-2">
              <input type="color" value={b.primary} onChange={e => setB({ ...b, primary: e.target.value })} className="w-11 h-10 rounded-lg border border-line bg-panel2 cursor-pointer" />
              <input className="inp tabnums" dir="ltr" value={b.primary} onChange={e => setB({ ...b, primary: e.target.value })} />
            </div>
          </Field>
          <Field label={`گردی گوشه‌ها: ${b.radius}px`}>
            <input type="range" min={0} max={22} value={b.radius} onChange={e => setB({ ...b, radius: +e.target.value })} className="w-full accent-[var(--acc)] mt-3" />
          </Field>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Btn kind="primary" disabled={!dirty} onClick={() => {
            mutate(d => { d.branding = b; }, { action: "UPDATE", entity: "BrandingSettings", detail: "بروزرسانی تنظیمات برندینگ صفحه ورود" });
            toast("برندینگ منتشر شد (Publish) و در لاگ ثبت شد", "ok");
          }}><Icon name="check" size={16} />انتشار تغییرات (Publish)</Btn>
          <Btn kind="ghost" disabled={!dirty} onClick={() => setB({ ...db.branding })}>بازگردانی</Btn>
          <Badge tone="mut"><Icon name="camera" size={11} />تصویر کاور: از پنل فایل سرور</Badge>
        </div>
      </div>
      <div className="card p-5">
        <h3 className="font-disp mb-3 flex items-center gap-2"><Icon name="eye" size={17} className="text-acc" />پیش‌نمایش زنده صفحه ورود</h3>
        <div className="rounded-xl overflow-hidden border border-line bg-bg2 grid grid-cols-[1fr_130px]" style={{ ["--acc" as any]: b.primary, ["--radius" as any]: `${b.radius}px` }}>
          <div className="p-5 bg-panel">
            <div className="flex items-center gap-2"><Logo size={30} /><span className="font-disp text-xl" style={{ color: "var(--acc)" }}>{b.logoText}</span></div>
            <div className="font-disp text-lg mt-4">{b.title}</div>
            <div className="text-[11px] text-mut mt-1 leading-5">{b.welcome}</div>
            <div className="mt-4 space-y-2">
              <div className="h-8 rounded-lg bg-panel2 border border-line" style={{ borderRadius: b.radius }} />
              <div className="h-8 rounded-lg bg-panel2 border border-line" style={{ borderRadius: b.radius }} />
              <div className="h-8 rounded-lg font-bold text-[11px] flex items-center justify-center text-white" style={{ background: b.primary, borderRadius: b.radius }}>ورود به سامانه</div>
            </div>
            <div className="text-[9px] text-mut mt-3">{b.footer} — v{b.version}</div>
          </div>
          <div className="relative hidden sm:block"><img src={COVER_IMG} className="absolute inset-0 w-full h-full object-cover" alt="" /></div>
        </div>
      </div>
    </div>
  );
}

function ThemesTab() {
  const db = useDB();
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-3.5">
        {THEMES.map((t, i) => (
          <Reveal key={t.id} delay={i * 60}>
            <button onClick={() => { mutate(d => { d.theme = t.id; }, { action: "UPDATE", entity: "UserSettings", detail: `تغییر تم به «${t.name}»` }); toast(`تم «${t.name}» اعمال شد`, "ok"); }}
              className={`card card-h w-full p-4 text-right ${db.theme === t.id ? "!border-acc" : ""}`}>
              <div className="flex items-center justify-between">
                <div className="flex gap-1.5">{t.colors.map(c => <span key={c} className="w-6 h-6 rounded-md border border-line" style={{ background: c }} />)}</div>
                {db.theme === t.id && <Badge tone="acc"><Icon name="check" size={11} />فعال</Badge>}
              </div>
              <div className="font-disp text-lg mt-3">{t.name}</div>
              <div className="text-xs text-mut mt-0.5">{t.desc}</div>
            </button>
          </Reveal>
        ))}
      </div>
      <div className="card p-4">
        <h3 className="font-disp text-base mb-2">Custom Theme Builder</h3>
        <p className="text-xs text-mut leading-6">رنگ تأکیدی و گردی گوشه‌ها از تب «برندینگ» قابل تنظیم است و روی همه تم‌ها اعمال می‌شود — تم اختصاصی شما با حساب کاربری ذخیره می‌گردد.</p>
      </div>
    </div>
  );
}

function UserModal({ init, onClose }: { init: User | null; onClose: () => void }) {
  const db = useDB();
  const [u, setU] = useState<User>(init ? { ...init, groupIds: init.groupIds === "all" ? "all" : [...(init.groupIds as string[])] } :
    { id: uid(), username: "", name: "", role: "technician", groupIds: [], active: true, passHash: "", salt: "" });
  /* رمز فقط نوشتنی است؛ مقدار فعلی هرگز نمایش داده نمی‌شود */
  const [newPass, setNewPass] = useState("");
  const [busy, setBusy] = useState(false);
  const allGroups = u.groupIds === "all";
  const passTooShort = newPass.length > 0 && newPass.length < 8;
  const missingPass = !init && !newPass;
  return (
    <Modal open onClose={onClose} title={init ? "ویرایش کاربر" : "کاربر جدید"} wide footer={
      <>
        <Btn kind="primary" disabled={busy || !u.name.trim() || !u.username.trim() || passTooShort || missingPass} onClick={() => {
          setBusy(true);
          saveUser({ ...u, username: u.username.trim(), name: u.name.trim() }, newPass || undefined)
            .then(() => { toast("کاربر ذخیره شد", "ok"); onClose(); })
            .catch((e: unknown) => toast(e instanceof Error ? e.message : "ذخیره کاربر ناموفق بود", "err"))
            .finally(() => setBusy(false));
        }}><Icon name="save" size={16} />ذخیره کاربر</Btn>
        <Btn kind="ghost" onClick={onClose}>انصراف</Btn>
      </>
    }>
      <div className="grid sm:grid-cols-3 gap-4">
        <Field label="نام و نام خانوادگی" req><input className="inp" value={u.name} onChange={e => setU({ ...u, name: e.target.value })} /></Field>
        <Field label="نام کاربری" req><input className="inp" dir="ltr" value={u.username} onChange={e => setU({ ...u, username: e.target.value })} /></Field>
        <Field label={init ? "رمز عبور جدید (خالی = بدون تغییر)" : "رمز عبور"} req={!init}>
          <input className="inp" dir="ltr" type="password" autoComplete="new-password" placeholder="حداقل ۸ کاراکتر"
            value={newPass} onChange={e => setNewPass(e.target.value)} />
          {passTooShort && <span className="text-[11px] text-nok">رمز عبور باید حداقل ۸ کاراکتر باشد</span>}
        </Field>
        <Field label="نقش سیستم">
          <Select value={u.role} onChange={v => setU({ ...u, role: v as RoleId })} options={ROLES.map(r => ({ value: r, label: ROLE_NAMES[r] }))} />
        </Field>
        <div className="sm:col-span-2">
          <label className="lbl">محدودیت گروه‌های تجهیزات (Group-Level Access)</label>
          <Toggle checked={allGroups} onChange={v => setU({ ...u, groupIds: v ? "all" : [] })} label="دسترسی به همه گروه‌ها" />
          {!allGroups && (
            <div className="flex flex-wrap gap-2 mt-2.5">
              {db.groups.map(g => {
                const sel = (u.groupIds as string[]).includes(g.id);
                return (
                  <button key={g.id} onClick={() => setU({ ...u, groupIds: sel ? (u.groupIds as string[]).filter(x => x !== g.id) : [...(u.groupIds as string[]), g.id] })}
                    className={`pressable text-xs font-bold border rounded-full px-3 py-1.5 flex items-center gap-1.5 ${sel ? "bg-acc/15 border-acc/50 text-acc" : "border-line text-mut"}`}>
                    <Icon name={g.icon} size={13} />{g.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

function LogsTab() {
  const db = useDB();
  const [fAction, setFAction] = useState("");
  const [fUser, setFUser] = useState("");
  const logs = db.logs.filter(l => (!fAction || l.action === fAction) && (!fUser || l.userId === fUser));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2.5 items-center">
        <Select className="w-44" value={fAction} onChange={setFAction} placeholder="همه عملیات‌ها"
          options={[...new Set(db.logs.map(l => l.action))].map(a => ({ value: a, label: a }))} />
        <Select className="w-44" value={fUser} onChange={setFUser} placeholder="همه کاربران"
          options={db.users.map(u => ({ value: u.id, label: u.name }))} />
        <span className="text-xs text-mut tabnums">{fa(logs.length)} رویداد</span>
        <span className="flex-1" />
        {can("settings:export") && <Btn kind="outline" size="sm" onClick={() => {
          download("nipco-audit-log.csv", csvFile(
            ["تاریخ", "زمان", "کاربر", "عملیات", "موجودیت", "شرح", "IP"],
            logs.map(l => [l.dateKey, l.time, l.userName, l.action, l.entity, l.detail, l.ip]),
          ));
          mutate(() => { }, { action: "EXPORT", entity: "ActivityLogs", detail: "خروجی Excel لاگ فعالیت‌ها" });
          toast("خروجی لاگ‌ها تولید شد", "ok");
        }}><Icon name="download" size={14} />Excel</Btn>}
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-auto max-h-[520px]">
          <table className="tbl">
            <thead><tr><th>تاریخ / زمان</th><th>کاربر</th><th>عملیات</th><th>موجودیت</th><th>شرح</th><th>IP</th></tr></thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id}>
                  <td className="tabnums whitespace-nowrap" dir="ltr">{l.dateKey} - {l.time}</td>
                  <td className="font-semibold">{l.userName}</td>
                  <td><Badge tone={l.action === "DELETE" || l.action === "CANCEL" ? "nok" : l.action === "EXPORT" ? "info" : l.action === "LOGIN" ? "acc" : "ok"}>{l.action}</Badge></td>
                  <td className="text-mut text-xs">{l.entity}</td>
                  <td className="text-xs">{l.detail}</td>
                  <td className="tabnums text-mut text-xs" dir="ltr">{l.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function YearsTab() {
  const db = useDB();
  const [closeOpen, setCloseOpen] = useState(false);
  const tj = todayJ();
  const years = [...new Set([...Object.keys(db.yearAccess), String(tj.jy), String(tj.jy - 1), String(tj.jy - 2)])].sort((a, b) => b.localeCompare(a));
  return (
    <div className="grid md:grid-cols-2 gap-4 items-start">
      <div className="card p-5">
        <h3 className="font-disp text-lg mb-1">سطح دسترسی سالانه</h3>
        <p className="text-xs text-mut leading-6 mb-4">سال جاری Full Access؛ سال‌های قبل در حالت فقط‌خواندنی یا بدون دسترسی — مطابق سیاست آرشیو.</p>
        <div className="space-y-2.5">
          {years.map(y => (
            <div key={y} className="flex items-center justify-between gap-3 bg-panel2/60 border border-line rounded-lg px-4 py-2.5">
              <span className="font-disp text-lg tabnums">سال {fa(y)}</span>
              {db.archivedYears.includes(y) && <Badge tone="mut"><Icon name="database" size={11} />آرشیوشده</Badge>}
              <Select className="w-40" value={db.yearAccess[y] || "readonly"} onChange={v =>
                mutate(d => { d.yearAccess[y] = v as any; }, { action: "UPDATE", entity: "YearAccess", detail: `تغییر سطح دسترسی سال ${y} به ${v}` })}
                options={[{ value: "full", label: "دسترسی کامل" }, { value: "readonly", label: "فقط خواندنی" }, { value: "none", label: "بدون دسترسی" }]} />
            </div>
          ))}
        </div>
      </div>
      <div className="card p-5 border-warn/30">
        <span className="w-11 h-11 rounded-xl bg-warn/12 text-warn border border-warn/25 flex items-center justify-center mb-3"><Icon name="calendar" size={22} /></span>
        <h3 className="font-disp text-lg">بستن سال شمسی (Close Shamsi Year)</h3>
        <p className="text-xs text-mut leading-7 mt-1">انتقال داده‌های تاریخی به جداول آرشیو برای حفظ سرعت پایگاه‌داده اصلی. پس از بستن، سال قبل به‌صورت پیش‌فرض «فقط خواندنی» می‌شود و در لاگ امنیتی ثبت خواهد شد.</p>
        <Btn kind="primary" className="mt-4" onClick={() => setCloseOpen(true)}><Icon name="lock" size={16} />بستن سال {fa(tj.jy - 1)}</Btn>
      </div>
      <Confirm open={closeOpen} onClose={() => setCloseOpen(false)} title="بستن سال شمسی" yesLabel="بستن سال و آرشیو"
        text={<>سال <b className="tabnums">{fa(tj.jy - 1)}</b> بسته و به آرشیو منتقل می‌شود. داده‌ها قابل مشاهده (Read Only) باقی می‌مانند.</>}
        onYes={() => {
          const y = String(tj.jy - 1);
          mutate(d => { d.archivedYears = [...new Set([...d.archivedYears, y])]; d.yearAccess[y] = "readonly"; },
            { action: "UPDATE", entity: "Backups", detail: `بستن سال شمسی ${y} و انتقال به آرشیو` });
          toast(`سال ${fa(y)} بسته و آرشیو شد`, "ok");
        }} />
    </div>
  );
}

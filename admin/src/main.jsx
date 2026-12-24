import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Rewind,
  Settings,
  MessageSquare,
  Shield,
  Bell,
  Megaphone,
  Award,
  ListOrdered,
  Flag,
  Send,
  CalendarClock,
  Eye,
  Users,
  LayoutDashboard,
  Trophy,
  ShieldCheck,
  History,
  LogOut,
  Moon,
  Sun,
  Download,
  ArrowUpRight,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  Activity,
  UserPlus,
  Search,
  Menu,
  X,
  GitCompareArrows,
  Link2,
  Medal,
  FileDown,
  Plus,
  ChartNoAxesCombined,
  ChevronDown,
  CalendarDays,
  Check,
  Palette,
  ArrowRight,
  CodeXml,
  GitBranch,
  Braces,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import "./style.css";
import PageMaintenanceControls from "./PageMaintenanceControls";
import MentorControls from "./MentorControls";
import SheetControls from "./SheetControls";
import TopPerformers, {istToday} from "./TopPerformers";
import { RankingSelect, PerformanceSummary, PerformanceNote, performanceHeaders, performanceCells, performanceFields, performanceExportKeys, rankKey, metricLabel, metricValue, value as perfValue } from "./Performance";
import {StudentOperations,RestrictionDialog,Integrity,BackupRecovery,AdminAccount} from "./AdminOperations";
import { resumeAdmin, sessionDenied } from "./adminSession";
import { getAdminClient } from "./adminClient";
import { ADMIN_LOGIN_PATH, finishAdminOAuth } from "./adminOAuth";
import { accountRole, roleNotice, clearStaged, moveStudent, sendToLogin, installHistoryGuard, LOGIN_INTENT, messages } from "./loginRouting";
installHistoryGuard();
const env = import.meta.env;
let db = null;
try { if (env.VITE_API_URL) db = getAdminClient(); } catch { /* locked until configured */ }
async function api(op, args = {}) {
  const {data:sessionData,error:sessionError}=await db.auth.getSession();
  if(sessionError)throw sessionError;
  const session=sessionData.session;
  if (!session) throw Object.assign(Error("Session expired. Please sign in again."), {status:401});
  let r;
  try { r = await fetch(env.VITE_API_URL.replace(/\/$/, "") + "/api/admin/" + op, {
    method: "POST",
    signal: AbortSignal.timeout(op==="studentSync"?65000:op==="integrity"?35000:20000),
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  }); } catch (e) {
    throw Error(e.name === "TimeoutError" ? "Request timed out. Please retry shortly." : "Cannot reach CodeSync API. Please retry shortly.");
  }
  const result = await r.json().catch(()=>({}));
  if (!r.ok) throw Object.assign(Error(result.error || "Request failed ("+r.status+")"),{status:r.status});
  if (
    ["students", "overview", "compare", "export"].includes(op) &&
    result.data?.scope !== "auth-v3"
  )
    throw Error("Apply the console_students SQL migration and refresh.");
  if (op === "compare" ||
      (["students","export","leaderboard","talent"].includes(op) && args.metric !== undefined)) {
    if (result.data?.performanceVersion !== 1)
      throw Error("Deploy the V8.3 backend and admin performance SQL migration.");
  }
  if(op==="topPerformers" && result.data?.version!==1) throw Error("Apply the Top Performers V1 migration and backend.");
  return result.data;
}
const brand = (
  <div className="brand">
    <img src="/codesync-logo.png" alt="" />
    <div>
      CodeSync<small>Admin console</small>
    </div>
  </div>
);
function App() {
  const [me, setMe] = useState(null),
    [factor, setFactor] = useState(null),
    [mode, setMode] = useState(db ? "checking" : "configuration"),
    [error, err] = useState(""),
    [busy, setBusy] = useState(false);
  const leaving=React.useRef(false);

  function goToLogin(reason) {
    leaving.current=true;
    sendToLogin(reason,true);
  }
  async function clearSession() {
    leaving.current=true;
    await clearStaged(db).catch(()=>{});
  }
  async function restore() {
    setMode("checking");
    err("");
    try {
      const {data,error}=await db.auth.getSession();
      if(error)throw error;
      if(data.session){
        const role=await accountRole(db);
        const intent=sessionStorage.getItem(LOGIN_INTENT);
        if(role==="student" && intent==="google"){
          leaving.current=true;
          try { const {supabase:studentClient}=await import("../../src/lib/supabase"); await moveStudent(db,studentClient); location.replace("/"); }
          catch { await clearSession(); sendToLogin("unavailable"); }
          return;
        }
        const rejected=roleNotice(role,"admin");
        if(rejected){await clearSession();goToLogin(rejected);return;}
        // A password attempt interrupted before its role check is not approved.
        if(intent && intent!=="google"){
          await clearSession();goToLogin("expired");return;
        }
        sessionStorage.removeItem(LOGIN_INTENT);
      }
      const result=await resumeAdmin(db.auth,api);
      if(leaving.current)return;
      if(result.mode==="password"){goToLogin();return;}
      setFactor(result.factor||null);
      setMe(result.staff||null);
      setMode(result.mode);
    } catch (e) {
      setMe(null);setFactor(null);
      if(sessionDenied(e)){
        await clearSession();
        goToLogin(e.status===403?"denied":"expired");
      }else{
        setMode("retry");
        err(e.message||"Unable to verify admin session.");
      }
    }
  }
  useEffect(()=>{
    if(!db)return;
    const {data:{subscription}}=db.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"&&!leaving.current){
        setMe(null);setFactor(null);goToLogin("expired");
      }
    });
    async function initialize(){
      try {
        if(await finishAdminOAuth(db.auth,location.href,path=>history.replaceState(history.state,"",path)))sessionStorage.setItem(LOGIN_INTENT,"google");
      }catch{
        await clearSession();sendToLogin("oauth");return;
      }
      await restore();
    }
    initialize();
    return ()=>subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!me)return;
    let live=true,running=false;
    async function verify(){
      if(!live||running||document.hidden||leaving.current)return;
      running=true;
      try {
        if(await api("check")!==true)throw Object.assign(Error("Access denied"),{status:403});
      } catch(e) {
        if(!live||leaving.current)return;
        setMe(null);setFactor(null);
        if(sessionDenied(e)){await clearSession();goToLogin("expired");}
        else {setMode("retry");err("Session verification unavailable. Please retry.");}
      } finally {running=false;}
    }
    const timer=setInterval(verify,60000);
    document.addEventListener("visibilitychange",verify);
    return()=>{live=false;clearInterval(timer);document.removeEventListener("visibilitychange",verify);};
  },[me?.id,me?.role]);
  async function enter(e) {
    e.preventDefault();
    const fields = new FormData(e.target);
    setBusy(true);err("");
    try {
      if(mode==="retry"){await restore();return;}
      if(mode==="enroll"){
        if(await api("check")!==true)throw Object.assign(Error("Admin access denied."),{status:403});
        const factors=await db.auth.mfa.listFactors();
        if(factors.error)throw factors.error;
        const verified=factors.data.totp.find(f=>f.status==="verified");
        if(verified){setFactor(verified);setMode("mfa");return;}
        const enrolled=await db.auth.mfa.enroll({
          factorType:"totp",issuer:"CodeSync",friendlyName:"Console "+Date.now(),
        });
        if(enrolled.error)throw enrolled.error;
        setFactor(enrolled.data);setMode("mfa");return;
      }
      if(mode!=="mfa"||!factor)return;
      const {error}=await db.auth.mfa.challengeAndVerify({factorId:factor.id,code:fields.get("code")});
      if(error)throw error;
      await restore();
    }catch(e){err(e.message||"Unable to verify identity.");}
    finally{setBusy(false);}
  }
  async function logout() {
    setMode("checking");setMe(null);setFactor(null);err("");
    await clearSession();
    goToLogin("signed-out");
  }
  if (me) return <Console me={me} logout={logout} onRename={name=>setMe(old=>({...old,name}))} />;
  return (
    <main className="login grid min-h-screen place-items-center p-5">
      <form onSubmit={enter} className="panel grid gap-5 w-full max-w-sm">
        {brand}
        <h1>{mode==="configuration"?"Admin unavailable":mode==="checking"?"Verifying session":mode==="retry"?"Session verification":mode==="enroll"?"Set up MFA":"Verify your identity"}</h1>
        {!db ? (
          <><p>Configure the CodeSync environment first.</p><a href={ADMIN_LOGIN_PATH}>Return to login</a></>
        ) : (
          <>
            {mode==="checking" ? <p role="status">Checking your secure admin session…</p> : mode==="retry" ? <p>Access stays locked until verification succeeds.</p> : mode==="enroll" ? <p>Set up an authenticator to continue. MFA is mandatory.</p> : factor ? (
              <>
                {factor.totp && (
                  <>
                    <p>Scan with your authenticator. Keep this QR code private.</p>
                    <img className="mx-auto" width="192" src={factor.totp.qr_code} alt="Authenticator enrollment QR code" />
                  </>
                )}
                <label>
                  Authenticator code
                  <input required autoComplete="one-time-code" name="code" maxLength={6} inputMode="numeric" pattern="[0-9]{6}" />
                </label>
              </>
            ) : null}
            <button className="primary" disabled={busy||mode==="checking"}>
              {busy||mode==="checking" ? "Checking…" : mode==="retry"?"Retry verification":mode==="enroll"?"Set up authenticator":"Verify"}
              <ArrowUpRight />
            </button>
            {["mfa","enroll","retry"].includes(mode) && (
              <button type="button" disabled={busy} onClick={logout}>Back to login</button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
const metrics = ["active_days", "dev_days", "cp_days", "dsa_days"];
function exportRows(rows, keys, file) {
  const safe = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(
    new Blob(
      [
        [
          keys.join(","),
          ...rows.map((r) => keys.map((k) => safe(r[k])).join(",")),
        ].join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const pages = {
  rewind: ["Rewind", Rewind],
  tickets: ["Reports & feedback", MessageSquare],
  security: ["Security center", Shield],
  settings: ["Platform settings", Settings],
  integrity: ["Data integrity", ShieldCheck],
  backupHistory: ["Backup & recovery", FileDown],
  accountSettings: ["Admin settings", Settings],
  health: ["System monitor", Activity],
  overview: ["Dashboard", LayoutDashboard],
  analytics: ["Analytics", ChartNoAxesCombined],
  students: ["All students", Users],
  compare: ["Compare students", GitCompareArrows],
  talent: ["Talent discovery", Medal],
  topPerformers: ["Top Performers", ChartNoAxesCombined],
  intelligence: ["Student intelligence", Activity],
  inactive: ["Inactive students", Users],
  platforms: ["Connected platforms", Link2],
  sync: ["Sync monitor", RefreshCw],
  reports: ["Export reports", FileDown],
  contests: ["Contest analysis", Trophy],
  leaderboard: ["Leaderboard", ListOrdered],
  badges: ["Achievements", Award],
  notifications: ["Notifications", Bell],
  announcements: ["Announcements", Megaphone],
  staff: ["Staff access", ShieldCheck],
  audit: ["Audit logs", History],
};
const groups = [
  ["Overview", ["overview", "analytics", "rewind"]],
  ["Student insights", ["students", "intelligence", "compare", "inactive", "talent", "topPerformers", "contests"]],
  [
    "Operations",
    ["platforms", "sync", "leaderboard", "badges", "reports", "health"],
  ],
  ["Communication", ["notifications", "announcements", "tickets"]],
  ["Administration", ["staff", "audit", "security", "settings", "integrity", "backupHistory"]],
  ["Account", ["accountSettings"]],
];
const shades = [
  "#6366f1",
  "#3b82f6",
  "#06b6d4",
  "#22c55e",
  "#f97316",
  "#ec4899",
];
const num = (n) => Number(n).toLocaleString("en-IN");
const date = (d) =>
  d
    ? new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : "—";
const label = (r) => r.username || "Unnamed · " + r.id.slice(0, 6);
function Person({ r }) {
  return (
    <div className="person">
      <span>{label(r).slice(0, 2).toUpperCase()}</span>
      <b>{label(r)}</b>
    </div>
  );
}
function Modal({ title, close, children, wide = false }) {
  const ref = React.useRef();
  useEffect(() => {
    const m = ref.current;
    m.showModal();
    return () => m.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide-modal" : undefined}
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel stack">
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Console({ me, logout, onRename=()=>{} }) {
  const [notice, notify] = useState("");
  const [topKind,setTopKind]=useState("week"),[topAnchor,setTopAnchor]=useState(istToday);
  const [provider, platform] = useState("all"),
    [aud, setAud] = useState(null);
  const [tab, go] = useState("overview"),
    [page, to] = useState(1),
    [days, period] = useState(30),
    [search, query] = useState(""),
    [filter, change] = useState("all"),
    [metric, setMetric] = useState("all"),
    [tick, reload] = useState(0),
    [data, set] = useState(null),
    [picked, pick] = useState([]),
    [busy, lock] = useState(false),
    [error, err] = useState(""),
    [small, collapse] = useState(false),
    [open, drawer] = useState(false),
    [modal, show] = useState(""),
    [term, type] = useState(""),
    [dark, theme] = useState(localStorage.csTheme === "dark"),
    [accent, color] = useState(
      shades.includes(localStorage.csColor) ? localStorage.csColor : shades[0],
    );
  const superuser = me.role === "SUPER_ADMIN",
    allowed = [...groups.slice(0, superuser ? 5 : me.role === "ADMIN" ? 4 : 2).map(([name,keys])=>[name,keys.filter(k=>me.role!=="MODERATOR"||k!=="rewind")]),groups[5]],
    directory = tab === "students",
    links = ["sync", "platforms"].includes(tab),
    dashboard = ["overview", "analytics"].includes(tab);
  const rankedTab = ["students","intelligence","leaderboard","talent","reports"].includes(tab);
  const args = tab==="topPerformers"?{period:topKind,anchor:topAnchor}:{
      days,
      page,
      search,
      filter,
      ...(links ? { provider } : {}),
      ...(rankedTab ? { metric } : tab==="inactive" ? { metric:"active_days" } : {}),
    },
    key = JSON.stringify([tab, args, tick, tab === "compare" ? picked : null]);
  const d = data?.key === key ? data.value : null;
  const close = () => show("");
  useEffect(() => {
    function refresh() {
      if (document.visibilityState === "visible" && tab !== "integrity") {
        set(null);
        show("");
        reload((t) => t + 1);
      }
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [tab]);
  function nav(k, s = "", f = "all") {
    set(null);
    window.scrollTo(0, 0);
    platform("all");
    notify("");
    setAud(null);
    go(k);
    to(1);
    query(s);
    change(f);
    setMetric("all");
    drawer(false);
    close();
    err("");
  }
  function find() {
    type("");
    show("search");
  }
  useEffect(() => {
    function hot(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        find();
      }
      if (e.key === "Escape") drawer(false);
    }
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  }, []);
  useEffect(() => {
    let active = true;
    err("");
    const timer = setTimeout(
      async () => {
        try {
          let value;
          if (tab === "overview") {
            const [info, list] = await Promise.all([
              api("overview", args),
              api("students", { ...args, filter: "active" }),
            ]);
            value = { ...info, top: list.rows.slice(0, 5) };
          } else if (["intelligence", "inactive"].includes(tab)) {
            value = await api("students", {...args, filter: tab === "inactive" ? "inactive" : "all"});
          } else if (tab === "compare") {
            const [options, result] = await Promise.all([
              api("students", args),
              picked.length
                ? api("compare", { ids: picked, days })
                : { rows: [] },
            ]);
            value = {
              ...options,
              chosen: picked
                .map((id) => result.rows.find((r) => r.id === id))
                .filter(Boolean),
            };
            if (active && value.chosen.length !== picked.length)
              pick(value.chosen.map((r) => r.id));
          } else if (["integrity","backupHistory","accountSettings"].includes(tab)) {
            value=await api(tab,{});
          } else
            value = await api(
              tab === "settings" ? "siteSettings" : tab === "analytics"
                ? "overview"
                : tab === "reports"
                  ? "students"
                  : tab,
              args,
            );
          if (active) set({ key, value });
        } catch (x) {
          if (active) err(x.message);
        }
      },
      search ? 320 : 30,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key]);
  async function run(fn) {
    lock(true);
    err("");
    try {
      await fn();
    } catch (x) {
      err(x.message);
    } finally {
      lock(false);
    }
  }
  const more =
    ["intelligence", "inactive"].includes(tab) || directory ||
    links ||
    tab === "leaderboard" ||
    tab === "reports" ||
    tab === "compare"
      ? page * 25 < d?.total
      : d?.length === 25;
  const title = pages[tab][0];
  const range = (
    <label className="range">
      <CalendarDays />
      <select
        aria-label="Date range"
        value={days}
        onChange={(e) => {
          period(+e.target.value);

          to(1);
        }}
      >
        {[7, 14, 30, 90].map((n) => (
          <option key={n} value={n}>
            Last {n} days
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  );
  return (
    <div
      style={{ "--brand": accent }}
      className={
        "shell " +
        (dark ? "dark " : "") +
        (small ? "mini " : "") +
        (open ? "opened" : "")
      }
    >
      {open && (
        <button
          aria-label="Close drawer"
          className="backdrop"
          onClick={() => drawer(false)}
        />
      )}
      <aside>
        <div className="brandbox">
          {brand}
          <button
            aria-label="Toggle sidebar"
            className="fold"
            onClick={() => collapse(!small)}
          >
            {small ? <ChevronRight /> : <ChevronLeft />}
          </button>
          <button
            className="mobile"
            onClick={() => drawer(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
        </div>
        <nav>
          {allowed.map(([section, keys]) => (
            <section key={section}>
              <small>{section}</small>
              {keys.map((k) => {
                const [text, I] = pages[k];
                return (
                  <button
                    key={k}
                    title={text}
                    aria-current={tab === k ? "page" : undefined}
                    onClick={() => nav(k)}
                  >
                    <I />
                    <span>{text}</span>
                  </button>
                );
              })}
            </section>
          ))}
        </nav>
        <div className="account">
          <button className="account-profile plain" onClick={()=>nav("accountSettings")} title="Admin settings" aria-label="Admin settings">
            <span className="account-avatar">{me.name.slice(0,2).toUpperCase()}</span>
            <span className="account-meta"><b title={me.name}>{me.name}</b><small>{me.role.replaceAll("_", " ").toLowerCase()}</small></span>
          </button>
          <button className="account-logout" title="Sign out" aria-label="Sign out" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Open menu"
            onClick={() => drawer(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <small>CodeSync　/　<b>{tab==="overview"?"Dashboard":groups.find(g=>g[1].includes(tab))?.[0]}</b></small><h2>{tab==="overview"?"Overview":title}</h2>
          </div>
          {tab === "overview" && me.role!=="MODERATOR" && (
            <button
              className="rewind"
              title="Annual activity"
              onClick={() => nav("rewind")}
            >
              <Rewind />
              <span>
                Rewind{" "}
                {new Intl.DateTimeFormat("en", {
                  timeZone: "Asia/Kolkata",
                  year: "numeric",
                }).format(new Date())}
              </span>
            </button>
          )}
          <button className="search" aria-label="Search" onClick={find}>
            <Search />
            <span>Search anything…</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="header-controls">
            <button
              title="Refresh data"
              hidden={tab==="integrity" && !!d}
              disabled={busy}
              onClick={() => reload((t) => t + 1)}
            >
              <RefreshCw />
            </button>
            <button title="Appearance" onClick={() => show("theme")}>
              <Palette />
            </button>
            <button
              title="Toggle theme"
              onClick={() => {
                theme(!dark);
                localStorage.csTheme = dark ? "light" : "dark";
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
          <button title="Sign out" className="mobile" onClick={logout}>
            <LogOut />
          </button>
        </header>
        <article className={!d && !error ? "admin-page-loading" : undefined} aria-busy={!d && !error}>
          {[
              "overview",
              "intelligence", "inactive",
              "analytics",
              "students",
              "talent",
              "leaderboard",
              "compare",
              "reports",
              "contests",
            ].includes(tab) && !rankedTab && <div className="actions utility">{range}</div>}
          {notice && (
            <div role="status" className="glow row">
              {notice}
              <button aria-label="Dismiss" onClick={() => notify("")}>
                <X />
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {error && !d && <button className="admin-page-retry" onClick={()=>reload(t=>t+1)}><RefreshCw/> {tab==="integrity"?"Retry scan":"Try again"}</button>}
          {d && (
            <ToolsPage
              tab={tab}
              d={d}
              nav={nav}
              busy={busy}
              search={search}
              filter={(x) => nav("tickets", x)}
              save={(op, body) =>
                run(async () => {
                  await api(op, body);
                  notify(
                    op === "saveSite" ? "Settings saved" : "Ticket updated",
                  );
                  reload((t) => t + 1);
                })
              }
            />
          )}
          {(directory || ["intelligence", "inactive"].includes(tab) ||
            links ||
            tab === "leaderboard" ||
            tab === "compare" ||
            tab === "reports") && (
            <div className={rankedTab ? "tools ranked-filters" : "tools"}>
              <label className="field">
                <Search />
                <input
                  aria-label="Search students"
                  placeholder={
                    tab === "leaderboard"
                      ? "Search username"
                      : links
                        ? "Find by student or handle"
                        : tab === "compare"
                          ? "Search for a student to add"
                          : "Find by username or user ID"
                  }
                  maxLength={80}
                  value={search}
                  onChange={(e) => {
                    query(e.target.value);
                    to(1);
                  }}
                />
              </label>
              {links && (
                <select
                  aria-label="Platform"
                  value={provider}
                  onChange={(e) => {
                    platform(e.target.value);
                    to(1);
                  }}
                >
                  <option value="all">All platforms</option>
                  {Object.entries(providers).map(([k, name]) => (
                    <option key={k} value={k}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
              {tab === "leaderboard" && (
                <select
                  aria-label="Review status"
                  value={filter}
                  onChange={(e) => {
                    change(e.target.value);
                    to(1);
                  }}
                >
                  <option value="all">All ranks</option>
                  <option value="flagged">Flagged for review</option>
                </select>
              )}
              {(directory || tab === "reports") && (
                <select
                  aria-label="Activity"
                  value={filter}
                  onChange={(e) => {
                    change(e.target.value);
                    to(1);
                  }}
                >
                  <option value="all">All activity</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="unknown">No history</option>
                </select>
              )}
              {rankedTab && (
                <>
                  {range}
                  <RankingSelect metric={metric} onChange={v=>{setMetric(v);to(1)}}/>
                </>
              )}
              {directory && me.role !== "MODERATOR" && (
                <button onClick={() => nav("reports", search, filter)}>
                  <FileDown />
                  Reports
                </button>
              )}
            </div>
          )}
          {tab === "talent" && (
            <div className="tools ranked-filters talent-filters">
              {range}
              <RankingSelect metric={metric} onChange={v=>{setMetric(v);to(1)}}/>
            </div>
          )}
          {tab==="topPerformers" && <TopPerformers data={d} kind={topKind} anchor={topAnchor} setKind={setTopKind} setAnchor={setTopAnchor} loading={!d&&!error} refresh={()=>reload(t=>t+1)}/> }
          {tab!=="topPerformers" && !d && !error && (
            <div className="admin-page-loader" role="status" aria-live="polite">
              <div className="admin-page-loader-content">
                <span className="admin-page-loader-mark"><img src="/codesync-logo.png" alt="" /></span>
                <strong>Loading {title.toLowerCase()}…</strong>
              </div>
            </div>
          )}
          {d && tab === "overview" && (
            <Overview d={d} nav={nav} detail={show} days={days} />
          )}
          {d && tab === "analytics" && <Insights d={d} />}
          {d && ["intelligence", "inactive"].includes(tab) && <StudentSignals d={d} days={days} inactive={tab === "inactive"} detail={show} metric={metric} onExport={me.role!=="MODERATOR"?()=>run(async()=>exportRows((await api("export",{...args,filter:tab==="inactive"?"inactive":filter})).rows,["username","id","last_day",...performanceExportKeys],"student-performance.csv")):null} />}
          {d && directory && (
            <Roster rows={d.rows} total={d.total} detail={show} days={days} manage={me.role!=="MODERATOR"} refresh={()=>reload(t=>t+1)} onExport={me.role!=="MODERATOR"?()=>run(async()=>exportRows((await api("export",args)).rows,["username","id","created_at","last_day",...performanceExportKeys],"students-page.csv")):null} />
          )}
          {d && tab === "compare" && (
            <Compare d={d} picked={picked} pick={pick} days={days} />
          )}
          {d && tab === "talent" && (
            <Talent
              d={d}
              days={days}
              metric={metric}
              nav={nav}
              compare={(ids) => {
                pick(ids);
                nav("compare");
              }}
            />
          )}
          {d && tab === "leaderboard" && (
            <Ranks
              d={d}
              days={days}
              metric={metric}
              busy={busy}
              update={(fn) =>
                run(async () => {
                  await fn();
                  reload((t) => t + 1);
                })
              }
            />
          )}
          {d && tab === "badges" && (
            <Badges
              refresh={() => {
                notify("Achievement updated");
                reload((t) => t + 1);
              }}
              d={d}
              message={(badge) => {
                nav("notifications");
                setAud(badge);
              }}
            />
          )}
          {["notifications", "announcements"].includes(tab) && (
            <div className="admin-communication-content" hidden={!d}>
            <Communicate
              key={tab}
              d={d}
              banner={tab === "announcements"}
              initial={aud}
              refresh={() => {
                to(1);
                reload((t) => t + 1);
              }}
            />
            </div>
          )}
          {d && links && <Links key={tab} d={d} monitor={tab === "sync"} />}
          {d && tab === "reports" && (
            <Reports d={d} args={args} busy={busy} run={run} />
          )}
          {d && tab === "contests" && (
            <Table
              headers={[
                "Contest",
                "Platform",
                "Date",
                "Participants",
                "Best rank",
                "Avg. rating Δ",
              ]}
              rows={d.map((r) => [
                r.name,
                r.platform,
                new Date(r.start_time).toLocaleDateString(),
                r.participants,
                r.best_rank,
                r.avg_change,
              ])}
            />
          )}
          {d && tab === "integrity" && <Integrity data={d} api={api} Modal={Modal} Table={Table} refresh={()=>reload(t=>t+1)}/>}
          {d && tab === "backupHistory" && <BackupRecovery data={d} api={api} Modal={Modal} Table={Table} refresh={()=>reload(t=>t+1)}/>}
          {d && tab === "accountSettings" && <AdminAccount data={d} api={api} db={db} Modal={Modal} Table={Table} refresh={()=>reload(t=>t+1)} me={me} onRename={onRename} dark={dark} setTheme={v=>{theme(v);localStorage.csTheme=v?"dark":"light"}} accent={accent} colors={shades} setAccent={v=>{color(v);localStorage.csColor=v}}/>}
          {d && tab === "staff" && <StaffControls d={d} me={me} busy={busy} save={(op,body)=>run(async()=>{await api(op,body);notify("Staff access updated");reload(t=>t+1)})}/>}
          {d && tab === "audit" && (
            <Table
              headers={["When", "Action", "Actor", "Target", "Details"]}
              rows={d.map((r) => [
                new Date(r.at_time).toLocaleString(),
                r.action,
                r.actor,
                r.target,
                JSON.stringify(r.details),
              ])}
            />
          )}
          {d &&
            !dashboard &&
            !["staff", "talent", "topPerformers", "badges","integrity","backupHistory","accountSettings"].includes(tab) &&
            (more || page > 1) && (
              <footer className="actions">
                <button disabled={page === 1} onClick={() => to(page - 1)}>
                  <ChevronLeft />
                  Previous
                </button>
                Page {page}
                <button disabled={!more} onClick={() => to(page + 1)}>
                  Next
                  <ChevronRight />
                </button>
              </footer>
            )}
        </article>
      </main>
      {modal === "search" && (
        <Modal title="Search CodeSync" close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              nav("students", term.trim());
            }}
          >
            <input
              autoFocus
              placeholder="Username, ID or page"
              maxLength={80}
              value={term}
              onChange={(e) => type(e.target.value)}
            />
            <button className="primary">
              <Search />
              Search students
            </button>
          </form>
          <div className="quick">
            {allowed
              .flatMap((g) => g[1])
              .filter((k) =>
                pages[k][0].toLowerCase().includes(term.toLowerCase()),
              )
              .map((k) => (
                <button key={k} onClick={() => nav(k)}>
                  {pages[k][0]}
                  <ChevronRight />
                </button>
              ))}
          </div>
        </Modal>
      )}
      {modal === "theme" && (
        <Modal title="Accent color" close={close}>
          <div className="actions">
            {shades.map((s, i) => (
              <button
                key={s}
                aria-label={
                  ["Indigo", "Blue", "Cyan", "Green", "Orange", "Pink"][i]
                }
                style={{ background: s, color: "white", width: 44 }}
                onClick={() => {
                  color(s);
                  localStorage.csColor = s;
                }}
              >
                {s === accent && <Check />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal?.id && (
        <Modal title={label(modal)} close={close}>
          <small>{modal.id}</small>
          <p>Last recorded activity · {modal.last_day || "No history"}</p>
          <h2>
            {modal.active_days} active days out of {days}
          </h2>
          {Object.hasOwn(modal,"questions") && <PerformanceSummary r={modal} days={days} />}
          <Bars r={modal} days={days} />
          {Object.hasOwn(modal,"questions") && <PerformanceNote days={days} />}
          {me.role!=="MODERATOR"&&<StudentOperations superuser={superuser} uid={modal.id} api={api} Modal={Modal} Table={Table} onRefresh={()=>reload(t=>t+1)}/>}
          <p>
            Track days measure activity only: GitHub (Development), Codeforces (CP), and LeetCode/GFG (DSA).
          </p>
          <button
            className="primary"
            onClick={() => {
              pick([...new Set([modal.id, ...picked])].slice(0, 4));
              nav("compare");
            }}
          >
            Add to comparison
            <ArrowRight />
          </button>
        </Modal>
      )}
    </div>
  );
}
const tracks = ["Development", "CP", "DSA"];
function Bars({ r, days }) {
  return metrics.slice(1).map((m, i) => (
    <div className="meter track-meter" key={m}>
      <span className="track-meter-label">{tracks[i]}</span>
      <progress aria-label={tracks[i]+" active days"} style={{ "--c": shades[i] }} value={r[m]} max={days} />
      <span className="track-meter-value">{r[m]}</span>
    </div>
  ));
}
function Table({ headers, rows }) {
  return (
    <div className="tablebox">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="p-6 text-center">
          No matching records for this selection.
        </p>
      )}
    </div>
  );
}
function Roster({ rows, total, detail, nav, days, manage=false, refresh=()=>{}, onExport=null }) {
  const [filterStatus,setFilterStatus]=useState("all"),[selected,setSelected]=useState([]),[bulk,setBulk]=useState(null),[message,setMessage]=useState("");
  const visible=rows.filter(r=>filterStatus==="all"||(filterStatus==="suspended")===!!r.suspended);
  const ids=selected.filter(id=>visible.some(r=>r.id===id));
  useEffect(()=>{setSelected([])},[rows]);
  return (
    <section className="panel roster">
      <div className="row">
        <h2>{nav ? "Most active students" : num(total) + " students"}</h2>
        {onExport && <button onClick={onExport}><Download/> Export page</button>}
        {nav && (
          <button className="link" onClick={() => nav("students")}>
            View all
            <ArrowRight />
          </button>
        )}
      </div>
      {manage&&<div className="v7-roster-tools"><div className="actions"><select aria-label="Account status on this page" value={filterStatus} onChange={e=>{setFilterStatus(e.target.value);setSelected([])}}style={{ padding: "16px 24px" }}><option value="all">All account statuses (page)</option><option value="active">Enabled</option><option value="suspended">Suspended</option></select><button disabled={!visible.length} onClick={()=>setSelected(ids.length===visible.length?[]:visible.map(r=>r.id))}>{ids.length===visible.length&&ids.length?"Clear selection":"Select page"}</button></div><div className="actions"><small>{ids.length} selected</small><button disabled={!ids.length} onClick={()=>setBulk(true)}>Suspend</button><button disabled={!ids.length} onClick={()=>setBulk(false)}>Reactivate</button></div></div>}
      {message&&<p role="status">{message}</p>}
      {bulk!==null&&<RestrictionDialog Modal={Modal} api={api} ids={ids} suspended={bulk} close={()=>setBulk(null)} onDone={n=>{setMessage(n+" student accounts updated");setSelected([]);refresh()}}/>}
      <Table
        headers={[
          ...(manage?["Select","Account"]:[]),
          ...(!nav ? ["Joined"] : []),
          "Student",
          ...(nav ? ["Active days","Dev","CP","DSA"] : performanceHeaders),
          "Main activity",
          "Last recorded",
        ]}
        rows={visible.map((r) => {
          const vals = metrics.slice(1).map((k) => r[k]),
            max = Math.max(...vals),
            focus =
              max === 0
                ? "—"
                : vals.filter((n) => n === max).length > 1
                  ? "Mixed"
                  : tracks[vals.indexOf(max)];
          return [
            ...(manage?[<input type="checkbox" aria-label={"Select "+label(r)} checked={ids.includes(r.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,r.id]:old.filter(x=>x!==r.id))}/>,<span className={"tag "+(r.suspended?"t3":"t2")}>{r.suspended?"Suspended":"Enabled"}</span>]:[]),
            ...(nav ? [] : [r.created_at?.slice(0, 10) || "—"]),
            <button className="plain" onClick={() => detail(r)}>
              <Person r={r} />
            </button>,
            ...(nav ? [<b>{r.active_days} / {days}</b>,...vals] : performanceCells(r,days)),
            <span className={"tag t" + tracks.indexOf(focus)}>{focus}</span>,
            r.last_day || "No history",
          ];
        })}
      />
      {!nav && <PerformanceNote days={days}/>}
    </section>
  );
}
function Chart({ d }) {
  const [mode, select] = useState("active"),
    [idx, hover] = useState(null);
  const points =
      mode === "active" ? d.trend.map((x) => x.count) : d.registrations,
    prior = mode === "active" ? d.prior : null;
  const step = Math.max(
      1,
      Math.ceil(Math.max(...points, ...(prior || [])) / 4),
    ),
    peak = step * 4;
  const x = (i) => (i * 600) / (points.length - 1),
    y = (n) => 180 - (180 * n) / peak,
    line = (a) =>
      a.map((n, i) => (i ? "L" : "M") + x(i) + " " + y(n)).join(" ");
  const ix = idx === null ? null : Math.min(points.length - 1, idx);
  return (
    <section className="panel graph">
      <div className="row">
        <h2>Activity trends</h2>
        {d.registrations && (
          <select
            aria-label="Chart metric"
            value={mode}
            onChange={(e) => select(e.target.value)}
          >
            <option value="active">Active coders</option>
            <option value="new">New users</option>
          </select>
        )}
      </div>
      <div className="legend">
        <i />
        {mode === "active" ? "Daily active coders" : "Registrations"}
        {prior && (
          <>
            <i />
            Previous period
          </>
        )}
      </div>
      <div
        className="plot"
        tabIndex={0}
        aria-label="Daily counts. Use arrow keys to explore."
        onBlur={() => hover(null)}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            hover(
              Math.max(
                0,
                Math.min(
                  points.length - 1,
                  (ix ?? 0) + (e.key === "ArrowLeft" ? -1 : 1),
                ),
              ),
            );
          }
        }}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          hover(
            Math.round(
              Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) *
                (points.length - 1),
            ),
          );
        }}
        onPointerLeave={() => hover(null)}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="gridline" style={{ bottom: i * 25 + "%" }}>
            <small>{i * step}</small>
          </div>
        ))}
        <svg viewBox="0 0 600 180" preserveAspectRatio="none">
          <defs>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--brand)" stopOpacity=".24" />
              <stop offset="1" stopColor="var(--brand)" stopOpacity=".01" />
            </linearGradient>
          </defs>
          {prior && (
            <path
              d={line(prior)}
              fill="none"
              stroke="#a6b1cc"
              strokeDasharray="5 5"
              strokeWidth="2"
            />
          )}
          <path d={line(points) + " L600 180 L0 180Z"} fill="url(#fade)" />
          <path
            d={line(points)}
            fill="none"
            stroke="var(--brand)"
            strokeLinejoin="round"
            strokeWidth="2.7"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {ix !== null && (
          <div className="cursor" style={{ left: x(ix) / 6 + "%" }}>
            <b style={{ top: y(points[ix]) / 1.8 + "%" }} />
            <span style={x(ix) > 300 ? { right: 7 } : { left: 7 }}>
              {date(d.trend[ix].date)} · {points[ix]}
              {prior && (
                <>
                  <br />
                  Previous · {prior[ix]}
                </>
              )}
            </span>
          </div>
        )}
      </div>
      <div className="labels">
        {[0, 1, 2, 3, 4].map((i) => (
          <small key={i}>
            {date(d.trend[Math.round(((points.length - 1) * i) / 4)].date)}
          </small>
        ))}
      </div>
    </section>
  );
}
function Growth({ n, prev, caption }) {
  if (prev == null) return <small>{caption}</small>;
  const diff = n - prev,
    I = diff > 0 ? TrendingUp : diff < 0 ? TrendingDown : Minus;
  return (
    <small className="growth">
      <b className={diff < 0 ? "neg" : diff > 0 ? "pos" : ""}>
        <I />
        {prev ? Math.round((100 * diff) / prev) + "%" : "+" + diff}
      </b>{" "}
      vs prior period
    </small>
  );
}
function Overview({ d, nav, detail, days }) {
  const rate = d.users ? Math.min(100, (100 * d.active) / d.users) : 0;

  return (
    <>
      <div className="stats">
        {[
          [
            "Total users",
            d.users,
            Users,
            null,
            "All registrations",
            () => nav("students"),
          ],
          [
            "Active coders",
            d.active,
            Activity,
            d.previousActive,
            rate.toFixed(1) + "% of users",
            () => nav("students", "", "active"),
          ],
          [
            "New users",
            d.newUsers,
            UserPlus,
            d.previousNew,
            "In the last " + days + " days",
            () => nav("analytics"),
          ],
          [
            "Contests entered",
            d.contests,
            Trophy,
            d.previousContests,
            "With participation",
            () => nav("contests"),
          ],
        ].map(([title, n, I, prev, caption, click], i) => (
          <button key={title} onClick={click} className={"stat panel t" + i}>
            <div>
              <i>
                <I />
              </i>
              {title}
              <ArrowUpRight />
            </div>
            <strong>{num(n)}</strong>
            <Growth n={n} prev={prev} caption={caption} />
          </button>
        ))}
      </div>
      <div className="charts">
        <Chart key={days} d={d} />
        <section className="panel ringbox">
          <h2>Participation</h2>
          <div
            className="ring"
            style={{
              background:
                "conic-gradient(var(--brand) " + rate + "%, var(--soft) 0)",
            }}
          >
            <div>
              <strong>{d.users ? rate.toFixed(1) + "%" : "—"}</strong>
              <small>Active users</small>
            </div>
          </div>
          <div className="legend">
            <i />
            Recorded activity<b>{num(d.active)}</b>
          </div>
          <div className="legend">
            <i style={{ background: "var(--soft)" }} />
            No recorded activity<b>{num(Math.max(0, d.users - d.active))}</b>
          </div>
        </section>
      </div>
      {d.platforms && (
        <section className="stack">
          <div className="row">
            <h2>Platform activity</h2>
            <small>Unique active users per platform</small>
          </div>
          <div className="stats">
            {[
              ["LeetCode", "LEETCODE", CodeXml, "#d68a07"],
              ["Codeforces", "CODEFORCES", Trophy, "#188ee4"],
              ["GitHub", "GITHUB", GitBranch, "#069e88"],
              ["GeeksforGeeks", "GFG", Braces, "#109e58"],
            ].map(([name, k, I, c]) => (
              <div className="panel platform" key={k} style={{ "--c": c }}>
                <b>
                  <i>
                    <I />
                  </i>
                  {name}
                </b>
                <strong>{num(d.platforms[k] || 0)}</strong>
                <progress value={d.platforms[k] || 0} max={d.active || 1} />
              </div>
            ))}
          </div>
        </section>
      )}
      <Roster rows={d.top} nav={nav} detail={detail} days={days} />
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

function Insights({ d }) {
  const [metric, choose] = useState("active");
  const values =
    metric === "active" ? d.trend.map((r) => r.count) : d.registrations;
  const peak = Math.max(...values),
    sum = values.reduce((a, b) => a + b, 0);
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const first = (new Date(d.trend[0].date + "T12:00:00").getDay() + 6) % 7;
  const week = names.map((day, i) => {
    const v = values.filter((_, j) => (j + first) % 7 === i);
    return v.reduce((a, b) => a + b, 0) / v.length;
  });
  return (
    <>
      <section className="panel stack">
        <div className="row">
          <h2>Daily activity calendar</h2>
          <div className="switch">
            {["active", "new"].map((k, i) => (
              <button
                key={k}
                aria-pressed={metric === k}
                onClick={() => choose(k)}
              >
                {i ? "Registrations" : "Active coders"}
              </button>
            ))}
          </div>
        </div>
        <div className="insight">
          <div className="calendar">
            {names.map((n) => (
              <small key={n}>{n}</small>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <span key={i} />
            ))}
            {values.map((n, i) => (
              <div
                key={d.trend[i].date}
                title={date(d.trend[i].date) + " · " + n}
                style={{
                  background:
                    "color-mix(in srgb,var(--brand) " +
                    (n ? 10 + (40 * n) / peak : 0) +
                    "%,var(--bg))",
                }}
              >
                <small>{date(d.trend[i].date)}</small>
                <b>{n}</b>
              </div>
            ))}
          </div>
          <div className="stack">
            <h2>Weekday averages</h2>
            {names.map((n, i) => (
              <div className="meter" key={n}>
                {n}
                <progress max={Math.max(...week, 1)} value={week[i]} />
                <b>{week[i].toFixed(1)}</b>
              </div>
            ))}
            <p>
              Daily average <b>{(sum / values.length).toFixed(1)}</b> · Peak{" "}
              <b>{peak}</b>
            </p>
          </div>
        </div>
      </section>
      <section className="panel stack">
        <h2>Period comparison</h2>
        <p>
          Current {values.length} days including today, compared with the
          preceding {values.length} days. Dates follow India time.
        </p>
        <Table
          headers={["Metric", "Previous", "Current", "Change"]}
          rows={[
            ["Unique active coders", d.previousActive, d.active],
            ["Registrations", d.previousNew, d.newUsers],
            ["Contests entered", d.previousContests, d.contests],
          ].map(([k, a, b]) => [
            k,
            a,
            b,
            <b className={b > a ? "pos" : b < a ? "neg" : ""}>
              {b > a ? "+" : ""}
              {b - a}
            </b>,
          ])}
        />
      </section>
    </>
  );
}
function Compare({ d, pick, picked, days }) {
  const list = d.chosen;
  return (
    <>
      <section className="panel stack">
        <div className="row">
          <h2>Choose students · {list.length}/4</h2>
          <button disabled={!list.length} onClick={() => pick([])}>
            Clear selection
          </button>
        </div>
        <div className="choices">
          {d.rows.map((r) => {
            const on = picked.includes(r.id);
            return (
              <button
                key={r.id}
                aria-pressed={on}
                disabled={!on && list.length >= 4}
                onClick={() =>
                  pick(
                    on ? picked.filter((i) => i !== r.id) : [...picked, r.id],
                  )
                }
              >
                <Person r={r} />
                {on ? <Check /> : <Plus />}
              </button>
            );
          })}
          {!d.rows.length && <p>No matches</p>}
        </div>
      </section>
      {list.length > 0 && (
        <div className="compare">
          {list.map((r, i) => (
            <div key={r.id} className="panel stack">
              <div className="row">
                <Person r={r} />
                <button
                  title="Remove"
                  onClick={() => pick(picked.filter((id) => id !== r.id))}
                >
                  <X />
                </button>
              </div>
              <PerformanceSummary r={r} days={days} />
              <Bars r={r} days={days} />
              <p>Last activity · {r.last_day || "No history"}</p>
            </div>
          ))}
        </div>
      )}
      {list.length >= 2 ? (
        <section className="panel stack">
          <h2>Side by side</h2>
          <Table
            headers={["Metric", ...list.map(label)]}
            rows={performanceFields.map(([m,title]) => {
              const known = list.filter(r=>r[m]!=null).map(r=>Number(r[m]));
              const best = known.length ? (m==="rank"?Math.min(...known):Math.max(...known)) : null;
              return [title,...list.map(r=><b className={r[m]!=null && best===Number(r[m]) && new Set(known).size>1 ? "leader":""}>{perfValue(r[m])}</b>)];
            })}
          />
          <PerformanceNote days={days}/>
          <p>Highlights show the best available value for each metric (lower is better for global rank).</p>
        </section>
      ) : (
        <div className="empty">
          <GitCompareArrows />
          <h2>
            Select {list.length ? "one more student" : "at least two students"}
          </h2>
          <p>
            Compare platform performance and activity over the same {days} days.
          </p>
        </div>
      )}
    </>
  );
}
function Links({ d, monitor }) {
  const [status, setStatus] = useState("all");
  const rows = d.rows.filter(r => status === "all" || (monitor ? (status === "never" ? !r.last_synced_at : status === "late" ? !!r.last_synced_at && r.freshness !== "Within " + d.hours + "h" : r.freshness === "Within " + d.hours + "h") : r.status === status));
  const controls = <div className="actions"><select aria-label="Filter current page by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses (this page)</option>{(monitor ? [["fresh","Within threshold"],["late","Delayed"],["never","Never synced"]] : [...new Set(d.rows.map(r=>r.status))].filter(Boolean).map(v=>[v,v])).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select><button onClick={()=>exportRows(rows,monitor?["username","provider","handle","last_synced_at","freshness"]:["username","provider","handle","status"],monitor?"sync-page.csv":"connections-page.csv")}><Download/> Export filtered page</button><small>{rows.length} of {d.rows.length} on this page</small></div>;

  if (!monitor)
    return (
      <section className="panel stack">
        <div className="row">
          <h2>{d.total} linked accounts</h2>
          <span className="tag t2">{d.verified} verified</span>
        </div>
        {controls}
        <Table
          headers={["Student", "Platform", "Handle", "Verification"]}
          rows={rows.map((r) => [
            r.username || "Unnamed",
            <span className="provider">
              {providers[r.provider] || r.provider}
            </span>,
            r.handle,
            <span className={"tag " + (r.status === "VERIFIED" ? "t2" : "t3")}>
              {r.status}
            </span>,
          ])}
        />
      </section>
    );
  return (
    <>
      <div className="boards">
        {[
          ["Within " + d.hours + "h", d.total - d.late - d.never],
          ["Over " + d.hours + "h", d.late],
          ["Never synced", d.never],
        ].map(([k, n]) => (
          <section className="panel" key={k}>
            <p>{k}</p>
            <div className="score">{n}</div>
          </section>
        ))}
      </div>
      <div className="panel stack">
        <h2>Last recorded sync</h2>
        <p>
          Based on account timestamps. A delayed sync does not confirm a failed
          job.
        </p>
        {controls}
        {rows.map((r) => (
          <div key={r.id} className="row syncrow">
            <div>
              <b>{r.handle}</b>
              <p>
                {r.provider} · {r.username || "Unnamed"}
              </p>
            </div>
            <small>
              {r.last_synced_at
                ? new Date(r.last_synced_at).toLocaleString()
                : "No timestamp"}
            </small>
            <span
              className={
                "tag " +
                (r.freshness === "Within " + d.hours + "h" ? "t2" : "t3")
              }
            >
              {r.freshness}
            </span>
          </div>
        ))}
        {!rows.length && <p>No matching connections on this page.</p>}
      </div>
    </>
  );
}
function Reports({ d, args, busy, run }) {
  const options = ["username", "id", "created_at", "last_day", ...performanceExportKeys];
  const [keys, fields] = useState(options.filter((k) => k !== "id"));
  return (
    <>
      <div className="insight">
        <section className="panel stack">
          <h2>Report columns</h2>
          {options.map((k) => (
            <label key={k} className="actions">
              <input
                type="checkbox"
                checked={keys.includes(k)}
                onChange={() =>
                  fields(
                    keys.includes(k)
                      ? keys.filter((a) => a !== k)
                      : [...keys, k],
                  )
                }
              />
              {k.replaceAll("_", " ")}
            </label>
          ))}
        </section>
        <div className="stack">
          <section className="panel stack">
            <h2>Student performance report</h2>
            <div className="score">
              {num(d.total)} <small>matching students</small>
            </div>
            <p>
              Page {args.page} of {Math.max(1, Math.ceil(d.total / 25))} ·{" "}
              {d.rows.length} rows · Last {args.days} days
            </p>
            <button
              className="primary"
              disabled={!keys.length || busy || !d.rows.length}
              onClick={() =>
                run(async () =>
                  exportRows(
                    (await api("export", args)).rows,
                    keys,
                    "CodeSync-" +
                      args.filter +
                      "-" +
                      args.days +
                      "d-page" +
                      args.page +
                      ".csv",
                  ),
                )
              }
            >
              <Download />
              Download current page
            </button>
            <small>Each export is logged. Up to 25 students per file.</small><PerformanceNote days={args.days}/>
          </section>
        </div>
      </div>
      {!!keys.length && (
        <section className="panel stack">
          <h2>Preview · first five rows</h2>
          <Table
            headers={keys}
            rows={d.rows.slice(0, 5).map((r) => keys.map((k) => r[k]))}
          />
        </section>
      )}
    </>
  );
}

const providers = {
  LEETCODE: "LeetCode",
  CODEFORCES: "Codeforces",
  GFG: "GeeksforGeeks",
  GITHUB: "GitHub",
};
function Talent({ d, days, metric, nav, compare }) {
  const [focus,setFocus]=useState(null);
  const list=d.rows || [];
  const best=list.find(r=>r.id===focus)||list[0];
  const sort=rankKey(metric);
  const today = new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Kolkata"}));
  const calendar=Array.from({length:days},(_,i)=>new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()+i-days+1)).toISOString().slice(0,10));
  return <>
    <div className="perf-highlight panel">
      <div><h2>Talent discovery</h2><p>Top performers across verified platform statistics and coding activity.</p><small>Ranked by {metricLabel(metric).toLowerCase()} · up to 10 students with recorded values</small></div>
      <div className="perf-highlight-number"><Trophy/><strong>{best ? metricValue(list[0],sort,days):"—"}</strong><small>{metricLabel(metric)}</small></div>
    </div>
    {best ? <div className="spot perf-talent">
      <section className="panel stack">
        <div className="row"><h2>Top performers</h2><small>{d.total} eligible students</small></div>
        {list.map(r=><button key={r.id} className="perf-talent-row" aria-pressed={best.id===r.id} onClick={()=>setFocus(r.id)}>
          <span className="perf-position">#{r.position}</span><Person r={r}/><div className="perf-talent-value"><b>{metricValue(r,sort,days)}</b><small>{metricLabel(metric)}</small></div><ChevronRight/>
          {metric==="all" && <div className="perf-talent-facts">
            <span>LC / CF / GFG <b>{perfValue(r.lc_solved)} / {perfValue(r.cf_solved)} / {perfValue(r.gfg_solved)}</b></span>
            <span>Solved <b>{perfValue(r.questions)}</b></span><span>GitHub <b>{perfValue(r.github_contributions)}</b></span>
            <span>LC / CF rating <b>{perfValue(r.lc_rating)} / {perfValue(r.cf_rating)}</b></span>
            <span>Score <b>{perfValue(r.score)}</b></span><span>Active <b>{metricValue(r,"active_days",days)}</b></span>
          </div>}
        </button>)}
        {list.length>1 && <button onClick={()=>compare([...new Set([best.id,...list.map(r=>r.id)])].slice(0,4))}><GitCompareArrows/> Compare with top students</button>}
      </section>
      <section className="panel stack profile4">
        <div className="row"><Person r={best}/><span className="tag t0">#{best.position} · {metricLabel(metric)}</span></div>
        <PerformanceSummary r={best} days={days}/>
        <h3>Track activity · last {days} days</h3><Bars r={best} days={days}/>
        <div className="row"><b>Activity calendar</b><small>{best.active_days-best.prev>0?"+":""}{best.active_days-best.prev} days vs prior period</small></div>
        <div className="daystrip">{calendar.map(date=><span key={date} title={date+((best.dates||[]).includes(date)?" · Active":" · No activity")} className={(best.dates||[]).includes(date)?"filled":""}/>)}</div>
        <small>Last recorded {best.last_day||"No activity history"}</small>
        <button className="primary" onClick={()=>nav("students",best.id)}>View student <ArrowUpRight/></button>
      </section>
    </div> : <div className="empty"><Activity/><h2>No recorded values</h2><p>Choose another metric or wait for platform sync.</p></div>}
    <PerformanceNote days={days}/>
  </>;
}
function Ranks({ d, update, busy, days, metric }) {
  const [item, show] = useState(null);
  return (
    <>
      <section className="panel stack">
        <div className="row">
          <h2>Performance rankings</h2>
          <small>{d.total} matching students · Sorted by {metricLabel(metric).toLowerCase()}</small>
        </div>
        <Table
          headers={["Position", "Student", ...performanceHeaders, "Review"]}
          rows={d.rows.map((r) => [
            <b>#{r.position}</b>,
            <Person r={r} />,
            ...performanceCells(r,days),
            <button
              onClick={() => show(r)}
              className={r.flagged ? "flagged" : ""}
            >
              <Flag />
              {r.flagged ? "Flagged" : "Review"}
            </button>,
          ])}
        />
        <PerformanceNote days={days}/>
        <small>Position reflects the selected admin ranking; global CodeSync ranks and scores are unchanged.</small>
      </section>
      {item && (
        <Modal
          title={"Review · " + label(item)}
          close={() => show(null)}
        >
          <p>Review flags are private and do not change the public score.</p>
          {item.reason && <p>Last note · {item.reason}</p>}
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const reason = e.target.reason.value.trim();
              if (reason)
                update(async () => {
                  await api("review", {
                    uid: item.id,
                    reason,
                    flagged: !item.flagged,
                  });
                  show(null);
                });
            }}
          >
            <input
              required
              maxLength={180}
              name="reason"
              placeholder="Reason for review or resolution"
            />
            <button disabled={busy} className="primary">
              {item.flagged ? "Resolve review" : "Flag for review"}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
const emblems = {
  medal: Medal,
  trophy: Trophy,
  branch: GitBranch,
  code: CodeXml,
};
function Emblem({ b }) {
  const Icon = emblems[b.icon] || Award;
  const hue =
    {
      Rare: "#3288e6",
      Epic: "#9964df",
      Legendary: "#d98a08",
      Mythic: "#ee5479",
      Exclusive: "#059f81",
    }[b.rarity] || "var(--ac)";
  return (
    <span className="seal" style={{ "--hue": hue }}>
      <Icon />
    </span>
  );
}
function Badges({ d, message, refresh }) {
  const [q, search] = useState(""),
    [group, filter] = useState("All"),
    [badge, open] = useState(null),
    [creating, create] = useState(false),
    [busy, lock] = useState(false),
    [error, err] = useState(""),
    [uid, choose] = useState(""),
    [target, revoke] = useState(null),
    [holders, set] = useState(null),
    [page, to] = useState(1),
    [draft, edit] = useState({
      name: "",
      description: "",
      rarity: "Epic",
      icon: "medal",
    });
  const count = (b) => d.counts.find((c) => c.badge === b.id)?.holders || 0;
  useEffect(() => {
    if (!badge) return;
    let active = true;
    set(null);
    api("holders", { key: badge.id, page })
      .then((v) => active && set(v))
      .catch((e) => active && err(e.message));
    return () => {
      active = false;
    };
  }, [badge, page]);
  async function submit(e) {
    e.preventDefault();
    lock(true);
    err("");
    const reason = new FormData(e.currentTarget).get("reason");
    try {
      await api(
        creating ? "createbadge" : target ? "revoke" : "grant",
        creating ? draft : { uid: target?.id || uid, key: badge.id, reason },
      );
      refresh();
    } catch (x) {
      err(x.message);
    } finally {
      lock(false);
    }
  }
  function close() {
    if (!busy) {
      create(false);
      open(null);
      err("");
      choose("");
      revoke(null);
      to(1);
    }
  }
  const list = d.catalog.filter(
    (b) =>
      (group === "All" || group === b.group) &&
      [b.name, b.description, b.group]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="tools">
        <label className="field">
          <Search />
          <input
            placeholder="Search achievements"
            aria-label="Search achievements"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Category"
          value={group}
          onChange={(e) => filter(e.target.value)}
        >
          {["All", ...new Set(d.catalog.map((b) => b.group))].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <button
          className="primary"
          disabled={!d.awards}
          onClick={() => create(true)}
        >
          <Plus />
          Add achievement
        </button>
      </div>
      <div className="row">
        <b>{list.length} achievements</b>
        <small>
          {d.awards
            ? "Special badges are awarded manually. Automatic awards update on student sync or collection."
            : "Manual awards are paused in settings."}
        </small>
      </div>
      <div className="badgegrid">
        {list.map((b) => (
          <button
            key={b.id}
            className="panel badgecard"
            onClick={() => open(b)}
          >
            <div className="row">
              <Emblem b={b} />
              <small>
                {b.rarity} · {b.group}
              </small>
            </div>
            <h2>{b.name}</h2>
            <p>{b.description}</p>
            <div className="row">
              <b>{count(b)} recipients</b>
              <ChevronRight />
            </div>
          </button>
        ))}
      </div>
      {!list.length && <p>No matching achievements.</p>}
      {creating && (
        <Modal title="Add achievement" close={close}>
          <form className="stack" onSubmit={submit}>
            <div className="glow row">
              <Emblem b={draft} />
              <b>{draft.name || "Special recognition"}</b>
              <small>{draft.rarity}</small>
            </div>
            <input
              required
              aria-label="Badge name"
              placeholder="Badge name"
              minLength={3}
              maxLength={60}
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
            <textarea
              required
              aria-label="Criteria"
              minLength={5}
              maxLength={240}
              placeholder="What should a student do to earn this?"
              value={draft.description}
              onChange={(e) => edit({ ...draft, description: e.target.value })}
            />
            <div className="row">
              {["rarity", "icon"].map((k) => (
                <label key={k}>
                  {k === "rarity" ? "Rarity " : "Icon "}
                  <select
                    value={draft[k]}
                    onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                  >
                    {(k === "icon"
                      ? Object.keys(emblems)
                      : ["Rare", "Epic", "Legendary", "Exclusive"]
                    ).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <small>
              Only recipients see this badge. Open it after creation to award
              it.
            </small>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              Create badge
            </button>
          </form>
        </Modal>
      )}
      {badge && (
        <Modal title={badge.name} close={close}>
          <p>{badge.description}</p>
          {badge.custom && (target || d.awards) && (
            <form
              key={target?.id || "new"}
              className="stack glow"
              onSubmit={submit}
            >
              {target ? (
                <div className="row">
                  <b>Revoke from {label(target)}?</b>
                  <button
                    type="button"
                    onClick={() => {
                      revoke(null);
                      choose("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <b>Award to a student</b>
                  <StudentPicker choose={choose} />
                </>
              )}
              <input
                name="reason"
                required
                minLength={5}
                maxLength={180}
                placeholder="Reason for audit log"
                aria-label="Reason"
              />
              <button className="primary" disabled={busy || (!target && !uid)}>
                {target ? "Confirm revoke" : "Award badge"}
              </button>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <b>{count(badge)} recipients</b>
            <button
              disabled={!count(badge) || busy}
              onClick={() => message(badge)}
            >
              <Bell />
              Message all
            </button>
          </div>
          {!holders
            ? !error && "Loading…"
            : holders.map((r) => (
                <div className="row" key={r.id}>
                  <Person r={r} />
                  <small>{new Date(r.recorded_at).toLocaleDateString()}</small>
                  {badge.custom && (
                    <button disabled={busy} onClick={() => revoke(r)}>
                      Revoke
                    </button>
                  )}
                </div>
              ))}
          {count(badge) > 25 && (
            <div className="row">
              <button disabled={page === 1} onClick={() => to(page - 1)}>
                Previous
              </button>
              {page}
              <button
                disabled={page * 25 >= count(badge)}
                onClick={() => to(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
function AnnualRewind({ d }) {
  const months = Array.from({length:12}, (_,i) => ({m:i+1,n:Number(d.months?.find(r=>Number(r.m)===i+1)?.n || 0)}));
  const max = Math.max(1,...months.map(r=>r.n));
  const best = months.reduce((a,b)=>b.n>a.n?b:a,months[0]);
  const month = m => new Date(Number(d.year),m-1,1).toLocaleString("en",{month:"short"});
  return <>
    <section className="panel rewind-hero">
      <div className="row"><span className="rewind-kicker"><Rewind /> ANNUAL INSIGHTS</span><button onClick={()=>exportRows(months.map(r=>({year:d.year,month:month(r.m),student_days:r.n})),["year","month","student_days"],`codesync-rewind-${d.year}.csv`)}><Download/> Export CSV</button></div>
      <h1>CodeSync Rewind {d.year}</h1><p>A year of coding consistency across your student community.</p>
      <strong>{num(d.sessions)}</strong><p>Active student-days · one count per student per day</p>
    </section>
    <div className="stats rewind-stats">{[[CalendarDays,"Active calendar days",num(d.days)],[Users,"Peak daily students",num(d.peak || 0)],[Trophy,"Most active month",best.n?month(best.m):"—"],[Activity,"Students per active day",Number(d.days)?(Number(d.sessions)/Number(d.days)).toFixed(1):"—"]].map(([I,t,v])=><section className="panel" key={t}><span className="rewind-kicker"><I/>{t}</span><strong>{v}</strong></section>)}</div>
    <section className="panel stack"><div className="row"><div><h2>Monthly coding activity</h2><p>Student-days recorded by month</p></div><small>{d.year}</small></div><div className="rewind-chart">{months.map(r=><div className="rewind-column" key={r.m}><b>{num(r.n)}</b><div className="rewind-track"><div className={r.n===max?"peak":""} style={{height:`${r.n/max*100}%`}} title={`${month(r.m)}: ${num(r.n)} student-days`}/></div><small>{month(r.m)}</small></div>)}</div></section>
    <section className="panel row"><div><h2>Peak activity day</h2><p>{d.best ? `${d.best} · ${num(d.peak)} active students` : "No activity recorded yet."}</p></div><Trophy/></section>
  </>;
}
function ToolsPage({ tab, d, nav, busy, save, search, filter }) {
  if (tab === "rewind") return <AnnualRewind d={d} />;
  if (tab === "security")
    return (
      <>
        <div className="glow row">
          <ShieldCheck />
          <b>Current session · MFA verified</b>
          <button onClick={() => nav("staff")}>Manage access</button>
        </div>
        <Table
          headers={["Role", "Access", "Accounts"]}
          rows={d.roles.map((r) => [
            r.access_level,
            r.enabled ? "Enabled" : "Disabled",
            r.n,
          ])}
        />
        <div className="row">
          <h2>Recent permission and award changes</h2>
          <button onClick={() => nav("audit")}>Audit logs</button>
        </div>
        <Table
          headers={["When", "Action", "Staff ID"]}
          rows={d.changes.map((r) => [
            new Date(r.at_time).toLocaleString(),
            r.action,
            r.actor,
          ])}
        />
      </>
    );
  if (tab === "settings") return <><PageMaintenanceControls api={api}/><MentorControls api={api}/><SheetControls api={api}/><PlatformControls key={d.revision} d={d} busy={busy} save={save}/></>;
  if (tab === "tickets")
    return (
      <>
        <div className="switch">
          {["", "Open", "In progress", "Resolved"].map((x) => (
            <button
              key={x}
              aria-pressed={search === x}
              onClick={() => filter(x)}
            >
              {x || "All reports"}
            </button>
          ))}
        </div>
        {!d.length && <p>No reports here.</p>}
        {d.map((r) => (
          <section className="panel stack" key={r.id}>
            <div className="row">
              <b>
                {r.username} · {r.kind}
              </b>
              <small>{new Date(r.created).toLocaleString()}</small>
            </div>
            <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {r.body}
            </div>
            <div className="row">
              <small>Ticket status</small>
              <select
                aria-label="Ticket status"
                disabled={busy}
                value={r.state}
                onChange={(e) =>
                  save("triage", { id: r.id, state: e.target.value })
                }
              >
                {["Open", "In progress", "Resolved"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
          </section>
        ))}
      </>
    );
  if (tab !== "health") return null;
  return (
    <>
      <div className="glow row">
        <Activity />
        <b>API and database responding</b>
        <small>Checked {new Date(d.dbTime).toLocaleTimeString()}</small>
      </div>
      <div className="stats">
        {[
          ["Database round trip", d.rpcMs + " ms"],
          ["Backend memory", d.rss + " MiB"],
          ["Process uptime", Math.floor(d.uptime / 60) + " min"],
          ["Sync alerts", d.providers.reduce((s, r) => s + r.late, 0)],
        ].map(([k, v]) => (
          <div className="panel stack" key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <div className="row">
        <h2>Verified connections</h2>
        <button onClick={() => nav("sync")}>
          Inspect syncs <ArrowRight />
        </button>
      </div>
      <Table
        headers={[
          "Provider",
          "Connections",
          "Never or over " + d.hours + "h",
          "Latest sync",
        ]}
        rows={d.providers.map((r) => [
          r.provider,
          r.total,
          r.late,
          r.latest ? new Date(r.latest).toLocaleString() : "Never",
        ])}
      />
      <section className="panel stack"><div className="row"><h2>Background sync history</h2><small>{d.autoSync?"Scheduler enabled":"Scheduler paused"}</small></div><p>Next scheduled attempt: {d.autoSync&&d.nextSync?new Date(d.nextSync).toLocaleString():"Paused"}</p>{d.runs?.length?<Table headers={["Start","Status","Successful","Partial","Failed","Skipped"]} rows={d.runs.map(r=>[new Date(r.started).toLocaleString(),r.status,r.successful??"—",r.partial??"—",r.failed??"—",r.skipped??"—"])}/>:<p>No scheduled runs recorded since this update.</p>}</section>
      <div className="tools">
        <button onClick={() => nav("tickets")}>
          {d.open} unresolved reports
        </button>
        <button onClick={() => nav("leaderboard", "", "flagged")}>
          {d.flagged} flagged scores
        </button>
      </div>
    </>
  );
}
function StudentPicker({ choose }) {
  const [q, setQ] = useState(""),
    [list, setList] = useState([]),
    [error, err] = useState("");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () =>
        api("students", { search: q, page: 1, days: 30, filter: "all" })
          .then((d) => active && setList(d.rows))
          .catch((x) => active && err(x.message)),
      250,
    );
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [q]);
  return (
    <>
      <input
        aria-label="Find recipient"
        placeholder="Find recipient by username"
        maxLength={80}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          choose("");
          setList([]);
          err("");
        }}
      />
      {error || (
        <select
          aria-label="Choose student"
          required
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Choose student</option>
          {list.map((r) => (
            <option key={r.id} value={r.id}>
              {label(r)} · {r.id.slice(0, 8)}
            </option>
          ))}
        </select>
      )}
    </>
  );
}
function Communicate({ d, banner, initial, refresh }) {
  const [audience, setA] = useState(initial ? "badge" : "all"),
    [key, choose] = useState(initial?.id || ""),
    [heading, title] = useState(""),
    [body, write] = useState(""),
    [starts, start] = useState(""),
    [ends, end] = useState(""),
    [busy, lock] = useState(false),
    [error, err] = useState(""),
    [result, done] = useState(""),
    [pending, preview] = useState(null);
  const campaign = React.useRef(null);
  async function perform(fn) {
    if (busy) return;
    lock(true);
    err("");
    done("");
    try {
      await fn();
    } catch (e) {
      err(e.message);
    } finally {
      lock(false);
    }
  }
  function check(e) {
    e.preventDefault();
    perform(async () => {
      const payload = {
        audience,
        key,
        title: heading.trim(),
        body: body.trim(),
      };
      if (!payload.title || !payload.body)
        throw Error("Enter a title and message.");
      if (banner) {
        payload.starts = starts ? new Date(starts).toISOString() : null;
        payload.ends = new Date(ends).toISOString();
        if (
          Date.parse(payload.ends) <=
          Math.max(Date.now(), Date.parse(payload.starts) || 0)
        )
          throw Error("Choose an expiry after the start time and now.");
      }
      const { count } = await api("preview", { audience, key });
      if (!count && !banner) throw Error("No matching recipients.");
      const signature = JSON.stringify(payload);
      if (campaign.current?.signature !== signature)
        campaign.current = { signature, id: crypto.randomUUID() };
      preview({ ...payload, id: campaign.current.id, count });
    });
  }
  function submit() {
    perform(async () => {
      const { count, ...args } = pending;
      const response = await api(
        banner ? "publish" : "notify",
        banner ? args : { ...args, expected: count },
      );
      done(
        response.duplicate
          ? "Already submitted. Check history."
          : banner
            ? "Announcement saved."
            : "Sent to " + response.count + " students.",
      );
      preview(null);
      campaign.current = null;
      title("");
      write("");
      start("");
      end("");
      refresh();
    });
  }
  return (
    <>
      <div className="compose">
        <form className="panel stack" onSubmit={check}>
          <h2>{banner ? "Create banner" : "Compose notification"}</h2>
          <label>
            Audience
            <select
              value={audience}
              onChange={(e) => {
                setA(e.target.value);
                choose("");
              }}
            >
              <option value="all">All students</option>
              <option value="student">One student</option>
              <option value="platform">Verified platform users</option>
              {initial && (
                <option value="badge">{initial.name} recipients</option>
              )}
            </select>
          </label>
          {audience === "platform" && (
            <select
              required
              value={key}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose platform</option>
              {Object.entries(providers).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          )}
          {audience === "student" && <StudentPicker choose={choose} />}
          <label>
            Title
            <input
              required
              maxLength={80}
              value={heading}
              onChange={(e) => title(e.target.value)}
              placeholder="Write a short title"
            />
          </label>
          <label>
            Message
            <textarea
              required
              rows={4}
              maxLength={500}
              value={body}
              onChange={(e) => write(e.target.value)}
              placeholder="What should students know?"
            />
          </label>
          {banner && (
            <>
              <label>
                Starts · local time, blank for now
                <input
                  type="datetime-local"
                  value={starts}
                  onChange={(e) => start(e.target.value)}
                />
              </label>
              <label>
                Expires · local time
                <input
                  type="datetime-local"
                  required
                  value={ends}
                  onChange={(e) => end(e.target.value)}
                />
              </label>
            </>
          )}
          <button disabled={busy} className="primary">
            <Eye />
            Review {banner ? "banner" : "notification"}
          </button>
          {error && !pending && <p role="alert">{error}</p>}
          {result && <p role="status">{result}</p>}
        </form>
        <section className="panel stack">
          <h2>{banner ? "Dashboard preview" : "Inbox preview"}</h2>
          <div className="message4">
            {banner ? <Megaphone /> : <Bell />}
            <div>
              <b>{heading || "Title"}</b>
              <p>{body || "Your message will appear here."}</p>
            </div>
          </div>
          <small>
            {banner
              ? "Visible to matching students during the scheduled window."
              : "Delivered to eligible students with Platform Updates enabled after confirmation."}
          </small>
        </section>
      </div>
      <section className="panel stack">
        <h2>{banner ? "Scheduled and past banners" : "Delivery history"}</h2>
        {d?.length ? (
          d.map((r) => (
            <div key={r.id} className="history4">
              <div>
                <b>{r.title}</b>
                <p>{r.body}</p>
                <small>
                  {r.audience} · {r.audience_key} ·{" "}
                  {new Date(r.starts).toLocaleString()}
                  {r.ends ? " → " + new Date(r.ends).toLocaleString() : ""}
                </small>
              </div>
              {banner ? (
                <div className="actions">
                  {r.cancelled ? (
                    "Withdrawn"
                  ) : Date.parse(r.ends) <= Date.now() ? (
                    "Expired"
                  ) : (
                    <>
                      {Date.parse(r.starts) > Date.now() ? "Scheduled" : "Live"}
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (confirm("Withdraw this announcement?"))
                            perform(async () => {
                              await api("withdraw", { id: r.id });
                              refresh();
                            });
                        }}
                      >
                        Withdraw
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <span>
                  {r.reads}/{r.recipient_count} read
                </span>
              )}
            </div>
          ))
        ) : (
          <p>No campaigns on this page.</p>
        )}
      </section>
      {pending && (
        <Modal
          wide
          title={banner ? "Confirm announcement" : "Confirm delivery"}
          close={() => !busy && preview(null)}
        >
          <p>Review the content and audience before {banner ? "publishing" : "sending"}.</p>
          <div className="delivery-preview"><small>STUDENT VIEW · PREVIEW</small><div className="message4">{banner ? <Megaphone/> : <Bell/>}<div><b>{pending.title}</b><p className="text4">{pending.body}</p></div></div></div>
          <div className="delivery-meta"><div><small>Audience</small><b>{pending.audience === "all" ? "All students" : pending.audience === "platform" ? providers[pending.key] || pending.key : pending.audience === "badge" ? initial?.name || "Badge recipients" : "Selected student"}</b></div><div><small>Eligible recipients</small><b>{num(pending.count)}</b></div><div><small>Delivery</small><b>{banner ? "Dashboard banner" : "In-app notification"}</b></div>{banner && <div><small>Schedule</small><b>{pending.starts ? new Date(pending.starts).toLocaleString() : "Now"} → {new Date(pending.ends).toLocaleString()}</b></div>}</div>
          {error && <p role="alert">{error}</p>}
          <div className="delivery-actions"><button disabled={busy} onClick={()=>preview(null)}>Edit message</button><button className="primary" disabled={busy} onClick={submit}>
            <Send />
            {busy ? "Submitting…" : banner ? "Publish schedule" : "Send now"}
          </button></div>
        </Modal>
      )}
    </>
  );
}

function RoadmapSignals({rows}) {
  const ids=rows.map(r=>r.id).filter(Boolean);
  const key=ids.join(",");
  const [state,setState]=useState({key:"",loading:true,rows:[],error:""});
  const [retry,bump]=useState(0);
  useEffect(()=>{
    let live=true;
    if(!key){setState({key,loading:false,rows:[],error:""});return}
    setState({key,loading:true,rows:[],error:""});
    api("roadmapSignals",{ids:key.split(",")}).then(data=>{if(live)setState({key,loading:false,rows:data,error:""});}).catch(e=>{if(live)setState({key,loading:false,rows:[],error:e.message});});
    return()=>{live=false};
  },[key,retry]);
  const current=state.key===key?state.rows:[];
  const enrolled=current.filter(r=>r.plans>0);
  const topics=enrolled.reduce((a,r)=>a+Number(r.topics),0);
  const completed=enrolled.reduce((a,r)=>a+Number(r.completed),0);
  const trackNames={dsa:"DSA",cp:"CP",frontend:"Frontend",backend:"Backend",fullstack:"Full stack",custom:"Custom"};
  const counts=Object.keys(trackNames).map(t=>[t,enrolled.filter(r=>r.tracks.includes(t)).length]).filter(([,n])=>n);
  return <div className="roadmap-admin stack">
    <div className="row"><div><h2>Learning roadmap insights</h2><p>Self-reported progress for students on this page; not a verified skill ranking.</p></div><button disabled={state.loading} onClick={()=>bump(n=>n+1)}><RefreshCw size={15}/> Refresh</button></div>
    {state.loading||state.key!==key?<p role="status">Loading learning progress…</p>:state.error?<p role="alert">Roadmap insights unavailable. {state.error}</p>:<>
      <div className="perf-insight-grid">{[["Using roadmaps",enrolled.length+" / "+rows.length],["Topics completed",completed+" / "+topics],["Topic completion",topics?Math.round(completed/topics*100)+"%":"—"],["No recent completion",enrolled.filter(r=>r.needs_attention).length]].map(([name,value])=><div className="perf-stat" key={name}><span>{name}</span><strong>{value}</strong></div>)}</div>
      {counts.length>0&&<div className="roadmap-admin-tracks">{counts.map(([t,n])=><span className="tag" key={t}>{trackNames[t]} · {n}</span>)}</div>}
      {enrolled.length?<Table headers={["Student","Tracks","Progress","7-day completions","Last completion","Follow-up"]} rows={enrolled.map(r=>[label(rows.find(x=>x.id===r.id)||r),r.tracks.map(t=>trackNames[t]||t).join(", "),<div className="roadmap-admin-progress"><b>{r.completed}/{r.topics}</b><progress value={r.completed} max={Math.max(1,r.topics)}/></div>,r.recent_completions,r.last_completed||"No completion",r.needs_attention?<span className="tag t3">Check in</span>:<span className="muted">—</span>])}/>:<p>No students on this page have created learning roadmaps yet.</p>}
    </>}
  </div>
}
function StudentSignals({d,days,inactive,detail,metric,onExport}) {
  const rows=d.rows||[];
  const top=(key)=>rows.filter(r=>r[key]!=null).reduce((best,r)=>!best||Number(r[key])>Number(best[key])?r:best,null);
  return <section className="panel stack signal-panel">
    <div className="row"><div><h2>{inactive?"Students needing attention":"Student performance intelligence"}</h2><p>{inactive?"Accounts with recorded activity before the selected period.":"Discover development, problem-solving, competitive programming and consistency signals."}</p></div>{onExport&&<button onClick={onExport}><Download/> Export page</button>}</div>
    <div className="perf-insight-grid">
      {[["Matching students",perfValue(d.total),"All matching accounts"],["Top questions · page",perfValue(top("questions")?.questions),top("questions")?label(top("questions")):"No synced data"],["Top GitHub · page",perfValue(top("github_contributions")?.github_contributions),top("github_contributions")?label(top("github_contributions")):"No synced data"],["Top current streak · page",top("current_streak")?metricValue(top("current_streak"),"current_streak",days):"—",top("current_streak")?label(top("current_streak")):"No history"]].map(([t,n,sub])=><div className="perf-stat" key={t}><span>{t}</span><strong>{n}</strong><small>{sub}</small></div>)}
    </div>
    {!inactive&&<small>All matching students ranked by {metricLabel(metric).toLowerCase()}, before pagination.</small>}
    <Table headers={["Student",...performanceHeaders,"Last recorded"]} rows={rows.map(r=>[<button className="plain" onClick={()=>detail(r)}><Person r={r}/></button>,...performanceCells(r,days),r.last_day||"No history"])}/>
    <PerformanceNote days={days}/>
    {!inactive&&<RoadmapSignals rows={rows}/>}
  </section>;
}

function PlatformControls({d,busy,save}){
 const [draft,setDraft]=useState(d),[review,show]=useState(false),[reason,note]=useState("");
 const update=(k,v)=>setDraft(old=>({...old,[k]:v}));
 const sections=[
 ["Availability",ShieldCheck,[["maintenance","Maintenance mode","Pause student website and API operations. Staff console stays reachable."],["registration","New registrations","Allow creation of new Supabase Auth users, including first-time Google sign-in."]]],
 ["Student features",LayoutDashboard,[["smart_revision","Smart Revision","Pause revision, learning roadmap APIs and their reminder jobs."],["achievements","Achievements","Pause student achievement collection and automatic background awards."],["leaderboard","Leaderboard","Pause student rankings API."],["public_profiles","Public profiles","Pause other-user profile endpoints. Own profile remains available."],["notifications","Notifications","Pause inbox API, new admin sends and revision notices."],["rewind","Annual Rewind","Student-side visibility only. Shared historical analytics remain available."]]],
 ["Integrations",Link2,[["leetcode","LeetCode","Pause verification, imports and future platform fetches."],["codeforces","Codeforces","Pause verification and future sync fetches."],["github","GitHub","Pause OAuth connection and future sync fetches."],["gfg","GeeksforGeeks","Pause verification and future sync fetches."]]],
 ["Administrative controls",Settings,[["feedback","Student feedback","Allow new reports. Existing inbox stays available."],["awards","Special achievements","Allow badge creation and manual grants. Revocation stays available."],["auto_sync","Automatic sync","Enable scheduled background platform sync."]]]
 ];
 const numbers=[["sync_hours","Automatic sync interval",[6,8,12,24],"hours"],["manual_daily","Manual starts per student per IST day",[2,4,8,12,24,48],"starts"],["hours","Sync warning threshold",[6,12,24,48],"hours"],["cache_seconds","Leaderboard backend cache",[15,30,60,120],"seconds"],["run_retention","Scheduler history retention",[7,30,90],"days"]];
 const keys=[...sections.flatMap(s=>s[2].map(x=>x[0])),"message",...numbers.map(x=>x[0])];
 const changed=keys.filter(k=>draft[k]!==d[k]);
 const names=Object.fromEntries([...sections.flatMap(s=>s[2].map(([k,t])=>[k,t])),...numbers.map(([k,t])=>[k,t]),["message","Maintenance message"]]);
 const value=v=>typeof v==="boolean"?(v?"On":"Off"):String(v);
 return <>
 <section className="panel controls-summary"><div className="row"><div><span className={"tag "+(d.maintenance?"t3":"t2")}>{d.maintenance?"Maintenance active":"Student services available"}</span><h2>Platform configuration</h2><small>Live settings · requires recent MFA to save</small></div><ShieldCheck/></div><div className="control-overview"><div><small>Automatic sync</small><b>{d.auto_sync?"Every "+d.sync_hours+" hours":"Paused"}</b></div><div><small>Daily manual sync</small><b>{d.manual_daily} starts</b></div><div><small>Next scheduled attempt</small><b>{d.auto_sync&&!d.maintenance&&d.nextSync?new Date(d.nextSync).toLocaleString():"Paused"}</b></div></div></section>
 <div className="control-grid">{sections.map(([heading,Icon,items])=><section className="panel stack control-section" key={heading}><h2><Icon/> {heading}</h2>{items.map(([k,name,desc])=><label className="control-toggle" key={k}><span><b>{name}</b><small>{desc}</small></span><input type="checkbox" role="switch" checked={draft[k]} onChange={e=>update(k,e.target.checked)}/></label>)}{heading==="Availability"&&<label className="control-message"><small>Maintenance message</small><textarea value={draft.message} maxLength={240} onChange={e=>update("message",e.target.value)} rows={3}/></label>}</section>)}</div>
 <section className="panel stack"><h2><Activity/> System limits</h2><p>The existing two-per-hour limit remains active. Running jobs may finish before changed controls apply.</p><div className="control-grid">{numbers.map(([k,t,opts,unit])=><label className="control-select" key={k}><b>{t}</b><select value={draft[k]} onChange={e=>update(k,Number(e.target.value))}>{opts.map(n=><option key={n} value={n}>{n} {unit}</option>)}</select></label>)}</div><small>Retention affects scheduler history only. Administrative audit logs are retained.</small></section>
 <div className="panel row control-save"><div><b>{changed.length?changed.length+" unsaved changes":"All changes saved"}</b><p>Backend refreshes settings within 15 seconds, student UI within 30 seconds.</p></div><div className="actions"><button disabled={!changed.length||busy} onClick={()=>{setDraft(d);note("")}}>Discard</button><button className="primary" disabled={!changed.length||busy||draft.message.trim().length<5} onClick={()=>show(true)}><Eye/> Review changes</button></div></div>
 {review&&<Modal wide title="Confirm platform settings" close={()=>!busy&&show(false)}><p>These changes affect student access and background operations.</p><div className="change-list">{changed.map(k=><div className="row" key={k}><b>{names[k]}</b><small>{value(d[k])} → {value(draft[k])}</small></div>)}</div>{draft.maintenance&&<p role="alert">Maintenance will pause the student API and website. The console remains accessible.</p>}<form className="stack" onSubmit={e=>{e.preventDefault();save("saveSite",{...Object.fromEntries(keys.map(k=>[k,draft[k]])),revision:d.revision,reason});show(false)}}><input aria-label="Reason for settings change" value={reason} onChange={e=>note(e.target.value)} placeholder="Reason for audit log" required minLength={5} maxLength={180}/><button className="primary" disabled={busy||reason.trim().length<5}>Apply changes</button></form></Modal>}
 </>;
}
function StaffControls({d,me,busy,save}){
 const [email,setEmail]=useState(""),[found,find]=useState(null),[lookupBusy,loading]=useState(false),[error,err]=useState(""),[action,choose]=useState(null),[role,setRole]=useState("MODERATOR"),[reason,note]=useState("");
 async function lookup(e){e.preventDefault();loading(true);find(null);err("");try{const list=await api("stafflookup",{email:email.trim()});find(list[0]||false)}catch(x){err(x.message)}finally{loading(false)}}
 function open(r,kind){setRole(r.access_level==="ADMIN"?"ADMIN":"MODERATOR");note("");choose({r,kind})}
 const matrix=[["Dashboard, analytics, student insights",true,true,true],["Platform monitoring, reports, leaderboard review",true,true,false],["Awards and communication",true,true,false],["Student restriction and sync",true,true,false],["Staff access, integrity, recovery and platform settings",true,false,false]];
 return <>
 <div className="panel stack"><div className="row"><div><h2>Staff directory</h2><p>Invite access for an existing, email-verified Supabase account. No password or service key is required.</p></div><ShieldCheck/></div><form className="tools" onSubmit={lookup}><label className="field"><Search/><input type="email" required maxLength={254} placeholder="Exact verified email address" value={email} onChange={e=>{setEmail(e.target.value);find(null)}}/></label><button disabled={lookupBusy}><Search/> {lookupBusy?"Searching…":"Find account"}</button></form>{error&&<p role="alert">{error}</p>}{found===false&&<p>No verified account found.</p>}{found&&<div className="row glow"><div><b>{found.email}</b><p>{found.access_level||"No staff access"}</p></div>{found.access_level!=="SUPER_ADMIN"&&<button className="primary" onClick={()=>open({...found,uid:found.id},"access")}><UserPlus/> Configure access</button>}</div>}</div>
 <section className="panel stack"><div className="row"><h2>Administrators</h2><small>{d.filter(r=>r.enabled).length} enabled of {d.length}</small></div><div className="staff-list">{d.map(r=><div className="staff-entry" key={r.uid}><div className="person"><span>{(r.email||"CS").slice(0,2).toUpperCase()}</span><div><b>{r.email||r.uid}</b><small>{r.access_level.replaceAll("_"," ")} · {r.sessions} active MFA sessions</small></div></div><span className={"tag "+(r.enabled?"t2":"t3")}>{r.enabled?"Enabled":"Disabled"}</span><div className="actions">{r.uid===me.id||r.access_level==="SUPER_ADMIN"?<small>Protected</small>:<><button disabled={busy} onClick={()=>open(r,"access")}>Manage</button><button disabled={busy} onClick={()=>open(r,"revokeSessions")}>Revoke sessions</button></>}</div></div>)}</div></section>
 <section className="panel stack"><h2>Role permissions</h2><Table headers={["Permission","Super Admin","Admin","Moderator"]} rows={matrix.map(([t,...v])=>[t,...v.map((yes,i)=><span key={i} className={yes?"pos":"muted"}>{yes?<Check aria-label="Allowed"/>:<Minus aria-label="Unavailable"/>}</span>)])}/><small>Role changes and revocation require MFA within the previous five minutes. Super Admin access is protected from modification in the console.</small></section>
 {action&&<Modal title={action.kind==="access"?"Manage staff access":"Revoke console sessions"} close={()=>!busy&&choose(null)}><b>{action.r.email||action.r.uid}</b><form className="stack" onSubmit={e=>{e.preventDefault();save(action.kind,{uid:action.r.uid,reason,...(action.kind==="access"?{role}:{})});choose(null);find(null)}}>{action.kind==="access"&&<select value={role} onChange={e=>setRole(e.target.value)}><option value="ADMIN">Admin · operations and communications</option><option value="MODERATOR">Moderator · student insights</option>{action.r.access_level&&<option value="DISABLED">Disable staff access</option>}</select>}<p>Current console sessions are revoked. The staff member must sign in again for future access.</p><input required minLength={5} maxLength={200} placeholder="Reason for audit log" value={reason} onChange={e=>note(e.target.value)}/><button className="primary" disabled={busy||reason.trim().length<5}>Confirm change</button></form></Modal>}
 </>;
}

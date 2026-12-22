import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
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
  UserRoundMinus,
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
const env = import.meta.env;
const db =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY && env.VITE_API_URL
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY, {
        auth: { persistSession: false, detectSessionInUrl: false },
      })
    : null;
async function api(op, args = {}) {
  const session = (await db.auth.getSession()).data.session;
  if (!session) throw Error("Session expired. Please sign in again.");
  const r = await fetch(env.VITE_API_URL + "/api/admin/" + op, {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Request failed");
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
    [error, err] = useState(""),
    [busy, setBusy] = useState(false);
  async function enter(e) {
    e.preventDefault();
    const fields = new FormData(e.target);
    setBusy(true);
    err("");
    try {
      if (!factor) {
        const { error } = await db.auth.signInWithPassword({
          email: fields.get("email").trim(),
          password: fields.get("password"),
        });
        if (error) throw error;
        await api("check");
        const factors = await db.auth.mfa.listFactors();
        if (factors.error) throw factors.error;
        const existing = factors.data.totp[0];
        if (existing) {
          setFactor(existing);
          return;
        }
        const enrolled = await db.auth.mfa.enroll({
          factorType: "totp",
          issuer: "CodeSync",
          friendlyName: "Console " + Date.now(),
        });
        if (enrolled.error) throw enrolled.error;
        setFactor(enrolled.data);
      } else {
        const { error } = await db.auth.mfa.challengeAndVerify({
          factorId: factor.id,
          code: fields.get("code"),
        });
        if (error) throw error;
        const current = (await db.auth.getUser()).data.user;
        setMe({
          ...(await api("me")),
          name: String(
            current?.user_metadata?.full_name ||
              current?.email?.split("@")[0] ||
              "Admin",
          ).slice(0, 45),
        });
      }
    } catch (x) {
      err(x.message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setMe(null);
    setFactor(null);
    err("");
    setBusy(true);
    try {
      await db.auth.signOut({ scope: "local" });
    } finally {
      location.reload();
    }
  }
  if (me) return <Console me={me} logout={logout} />;
  return (
    <main className="login grid min-h-screen place-items-center p-5">
      <form onSubmit={enter} className="panel grid gap-5 w-full max-w-sm">
        {brand}
        <h1>{factor ? "Verify your identity" : "Staff sign in"}</h1>
        {!db ? (
          <p>Configure the admin app environment first.</p>
        ) : (
          <>
            {factor ? (
              <>
                {factor.totp && (
                  <>
                    <p>
                      Scan with your authenticator. Keep this QR code private.
                    </p>
                    <img
                      className="mx-auto"
                      width="192"
                      src={factor.totp.qr_code}
                      alt="Authenticator enrollment QR code"
                    />
                  </>
                )}
                <label>
                  Authenticator code
                  <input
                    required
                    autoComplete="one-time-code"
                    name="code"
                    maxLength={6}
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  Email
                  <input
                    type="email"
                    name="email"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
              </>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Checking…" : factor ? "Verify" : "Continue"}
              <ArrowUpRight />
            </button>
            {factor && (
              <button type="button" onClick={logout}>
                Start over
              </button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
const metrics = ["active_days", "dev_days", "cp_days", "dsa_days"];
function exportRows(rows) {
  const keys = ["username", "id", "last_day", ...metrics];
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
  a.download = "codesync-students.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const pages = {
  overview: ["Dashboard", LayoutDashboard],
  analytics: ["Analytics", ChartNoAxesCombined],
  students: ["All students", Users],
  compare: ["Compare students", GitCompareArrows],
  inactive: ["Inactive students", UserRoundMinus],
  contests: ["Contest analysis", Trophy],
  staff: ["Staff access", ShieldCheck],
  audit: ["Audit logs", History],
};
const groups = [
  ["Overview", ["overview", "analytics"]],
  ["Student insights", ["students", "compare", "inactive", "contests"]],
  ["Administration", ["staff", "audit"]],
];
const shades = ["#625ce9", "#107fcb", "#07886e", "#ac4ec3"];
const num = (n) => Number(n).toLocaleString("en-IN");
const date = (d) =>
  d
    ? new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : "—";
const label = (r) => r.username || r.id.slice(0, 8);
function Person({ r }) {
  return (
    <div className="person">
      <span>{label(r).slice(0, 2).toUpperCase()}</span>
      <b>{label(r)}</b>
    </div>
  );
}
function Modal({ title, close, children }) {
  const ref = React.useRef();
  useEffect(() => {
    const m = ref.current;
    m.showModal();
    return () => m.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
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
function Console({ me, logout }) {
  const [tab, go] = useState("overview"),
    [page, to] = useState(1),
    [days, period] = useState(30),
    [search, query] = useState(""),
    [filter, change] = useState("all"),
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
    allowed = groups.slice(0, superuser ? 3 : 2),
    directory = ["students", "inactive", "compare"].includes(tab),
    dashboard = ["overview", "analytics"].includes(tab);
  const args = {
      days,
      page,
      search,
      filter: tab === "inactive" ? "inactive" : filter,
    },
    key = JSON.stringify([tab, args, tick]);
  const d = data?.key === key ? data.value : null;
  const close = () => show("");
  function nav(k, s = "", f = "all") {
    go(k);
    to(1);
    query(s);
    change(f);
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
          const value = dashboard
            ? await Promise.all([
                api("overview", args),
                api("students", { ...args, filter: "active" }),
              ]).then(([info, list]) => ({
                ...info,
                top: list.rows.slice(0, 5),
              }))
            : await api(directory ? "students" : tab, args);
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
  function access(e) {
    e.preventDefault();
    const form = e.target,
      b = Object.fromEntries(new FormData(form));
    if (confirm("Set " + b.uid + " to " + b.role + "?"))
      run(async () => {
        await api("access", b);
        form.reset();
        reload(tick + 1);
      });
  }
  const more = directory ? page * 25 < d?.total : d?.length === 25;
  const title = pages[tab][0];
  const range = (
    <label className="range">
      <CalendarDays />
      <select
        aria-label="Date range"
        value={days}
        onChange={(e) => {
          period(+e.target.value);
          pick([]);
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
          <Person r={{ username: me.name }} />
          <small>{me.role.replace("_", " ").toLowerCase()}</small>
          <button title="Sign out" onClick={logout}>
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
            <small>
              CodeSync　/　<b>{title}</b>
            </small>
            <h2>{tab === "overview" ? "Overview" : title}</h2>
          </div>
          <button className="search" aria-label="Search" onClick={find}>
            <Search />
            <span>Search students or pages</span>
            <kbd>⌘ K</kbd>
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
          <button title="Sign out" className="mobile" onClick={logout}>
            <LogOut />
          </button>
        </header>
        <article>
          <div className={"intro row " + (tab === "overview" ? "hero" : "")}>
            <div>
              <h1>
                {tab === "overview"
                  ? "Good " +
                    (new Date().getHours() < 12
                      ? "morning"
                      : new Date().getHours() < 17
                        ? "afternoon"
                        : "evening") +
                    ", " +
                    me.name.split(" ")[0] +
                    "."
                  : title}
              </h1>
              <p>
                {
                  {
                    overview: "Here’s how your coding community is doing.",
                    analytics:
                      "Explore participation and daily activity across CodeSync.",
                    students: "Search profiles and compare coding activity.",
                    compare:
                      "Select up to four students. Day counts can overlap across tracks.",
                    inactive:
                      "Students with earlier activity and no recorded activity in this period.",
                    contests:
                      "Only contests with saved participation records appear here.",
                    staff: "Manage access for verified staff accounts.",
                    audit: "Review console activity and access changes.",
                  }[tab]
                }
              </p>
            </div>
            <div className="actions">
              {!["staff", "audit"].includes(tab) && range}
              <button
                title="Refresh data"
                onClick={() => {
                  pick([]);
                  reload(tick + 1);
                }}
              >
                <RefreshCw />
              </button>
            </div>
          </div>
          {directory && (
            <div className="tools">
              <label className="field">
                <Search />
                <input
                  aria-label="Search students"
                  placeholder="Find by username or user ID"
                  maxLength={80}
                  value={search}
                  onChange={(e) => {
                    query(e.target.value);
                    to(1);
                  }}
                />
              </label>
              {tab !== "inactive" && (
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
              {me.role !== "MODERATOR" && (
                <button
                  disabled={!d?.rows.length || busy}
                  onClick={() =>
                    run(async () =>
                      exportRows((await api("export", args)).rows),
                    )
                  }
                >
                  <Download />
                  Export page
                </button>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {!d && !error && (
            <div className="skeleton" role="status">
              Loading {title.toLowerCase()}…
            </div>
          )}
          {d && dashboard && (
            <Overview
              d={d}
              nav={nav}
              detail={show}
              analytics={tab === "analytics"}
              days={days}
            />
          )}
          {directory && picked.length > 0 && (
            <section className="panel stack">
              <div className="row">
                <h2>Comparison · {picked.length}/4</h2>
                <button onClick={() => pick([])}>Clear</button>
              </div>
              <div className="compare">
                {picked.map((r) => (
                  <div key={r.id}>
                    <div className="row">
                      <Person r={r} />
                      <button
                        title="Remove"
                        onClick={() =>
                          pick(picked.filter((x) => x.id !== r.id))
                        }
                      >
                        <X />
                      </button>
                    </div>
                    <Bars r={r} days={days} />
                  </div>
                ))}
              </div>
            </section>
          )}
          {d && directory && (
            <Roster
              rows={d.rows}
              total={d.total}
              detail={show}
              picked={picked}
              pick={pick}
              days={days}
            />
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
          {d && tab === "staff" && (
            <>
              <form onSubmit={access} className="panel stack">
                <h2>Update staff access</h2>
                <p>
                  Use the confirmed Supabase Auth user ID. Sign in with MFA
                  within five minutes of this change.
                </p>
                <input
                  required
                  placeholder="Confirmed user UUID"
                  aria-label="User UUID"
                  name="uid"
                />
                <select name="role" aria-label="Role">
                  <option>MODERATOR</option>
                  <option>ADMIN</option>
                  <option>DISABLED</option>
                </select>
                <input
                  name="reason"
                  placeholder="Reason for change"
                  aria-label="Reason"
                  required
                  minLength={5}
                  maxLength={200}
                />
                <button className="primary" disabled={busy}>
                  Review change
                </button>
              </form>
              <Table
                headers={["User ID", "Role", "Status"]}
                rows={d.map((r) => [
                  r.uid,
                  r.access_level,
                  r.enabled ? "Enabled" : "Disabled",
                ])}
              />
            </>
          )}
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
          {d && !dashboard && tab !== "staff" && (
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
                aria-label={["Indigo", "Blue", "Green", "Purple"][i]}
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
          <Bars r={modal} days={days} />
          <p>
            Development uses GitHub, CP uses Codeforces and DSA uses LeetCode or
            GFG. These are activity signals, not skill ratings.
          </p>
          <button className="primary" onClick={() => nav("compare", modal.id)}>
            Find in comparison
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
    <div className="meter" key={m}>
      {tracks[i]}
      <progress style={{ "--c": shades[i] }} value={r[m]} max={days} />
      {r[m]}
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
function Roster({ rows, total, detail, picked, pick, nav, days }) {
  return (
    <section className="panel roster">
      <div className="row">
        <h2>{nav ? "Most active students" : num(total) + " students"}</h2>
        {nav && (
          <button className="link" onClick={() => nav("students")}>
            View all
            <ArrowRight />
          </button>
        )}
      </div>
      <Table
        headers={[
          ...(!nav ? ["Select"] : []),
          "Student",
          "Active days",
          "Dev",
          "CP",
          "DSA",
          "Main activity",
          "Last recorded",
        ]}
        rows={rows.map((r) => {
          const on = picked?.some((x) => x.id === r.id),
            vals = metrics.slice(1).map((k) => r[k]),
            max = Math.max(...vals),
            focus =
              max === 0
                ? "—"
                : vals.filter((n) => n === max).length > 1
                  ? "Mixed"
                  : tracks[vals.indexOf(max)];
          return [
            ...(nav
              ? []
              : [
                  <input
                    type="checkbox"
                    aria-label={"Compare " + label(r)}
                    checked={on}
                    disabled={!on && picked.length >= 4}
                    onChange={() =>
                      pick(
                        on
                          ? picked.filter((x) => x.id !== r.id)
                          : [...picked, r],
                      )
                    }
                  />,
                ]),
            <button className="plain" onClick={() => detail(r)}>
              <Person r={r} />
            </button>,
            <b>
              {r.active_days} / {days}
            </b>,
            ...vals,
            <span className={"tag t" + tracks.indexOf(focus)}>{focus}</span>,
            r.last_day || "No history",
          ];
        })}
      />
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
function Overview({ d, nav, detail, analytics, days }) {
  const rate = d.users ? Math.min(100, (100 * d.active) / d.users) : 0;
  const trend = d.trend.map((r) => r.count);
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
      {analytics && (
        <div className="panel row">
          <div>
            <p>Peak daily participation</p>
            <h2>{num(Math.max(...trend))} coders</h2>
          </div>
          <div>
            <p>Daily average</p>
            <h2>
              {(trend.reduce((a, b) => a + b, 0) / days).toFixed(1)} coders
            </h2>
          </div>
          <div>
            <p>Days with activity</p>
            <h2>
              {trend.filter(Boolean).length} / {days}
            </h2>
          </div>
        </div>
      )}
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

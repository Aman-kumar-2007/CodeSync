import { toast, confirmAction, promptText, copyText } from "../feedback/store";
import { useEffect, useState, useRef } from "react";
import { Count } from "../motion/Motion";
import {
  Shuffle,
  Copy,
  Plus,
  Layers,
  Check,
  CalendarDays,
  Globe,
  BookOpen,
  CalendarCheck,
  ListChecks,
  Flame,
  Target,
  AlertCircle,
  ArrowRight,
  Clock3,
  Bell,
  CheckCircle2,
  ExternalLink,
  ChartColumn,
  CircleCheck,
  CircleHelp,
  Settings2,
  X,
  Minus,
  Puzzle,
  RefreshCw,
  Brain,
  Download,
  FileText,
} from "lucide-react";
import { Table, Filters, Empty, Link } from "./Library";
import { request } from "./api";
export function Goal({ name, n, max }) {
  return (
    <div className="sr-goal">
      <div>
        {name}
        <b>
          {n} / {max}
        </b>
      </div>
      <progress value={Math.min(n, max)} max={max} />
    </div>
  );
}
const metricIcons = {
  Questions: BookOpen,
  Total: BookOpen,
  "Due today": CalendarCheck,
  Overdue: AlertCircle,
  Mastered: CircleCheck,
  Weak: Target,
  Streak: Flame,
  Imported: BookOpen,
  Reviewed: ListChecks,
  Completion: ChartColumn,
  Success: CheckCircle2,
  "Best streak": Flame,
  Easy: CircleCheck,
  Medium: Target,
  Hard: AlertCircle,
  Unrated: CircleHelp,
};
export function Metrics({ values }) {
  return (
    <div className="sr-metrics">
      {values.map(([label, v, c]) => {
        const Icon = metricIcons[label] || BookOpen;
        return (
          <article key={label} className={c || ""}>
            <div className="sr-metric-label">
              <span className="sr-metric-icon">
                <Icon size={16} />
              </span>
              <small>{label}</small>
            </div>
            <b><Count value={v} /></b>
          </article>
        );
      })}
    </div>
  );
}
function useExtensionStatus(revision = 0) {
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    let live = true, checking = false;
    const check = async () => {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const result = await request("lc-import/status");
        if (live) setStatus(result.connected ? "connected" : "missing");
      } catch {
        if (live) setStatus("error");
      } finally {
        checking = false;
      }
    };
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 15000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [revision]);
  return status;
}

const extensionFeatures = [
  [RefreshCw, "Automatic question tracking", "Capture supported LeetCode submissions automatically."],
  [Brain, "Intelligent revision", "Revise your weak and important questions."],
  [CalendarDays, "Personalized schedule", "Stay consistent with daily revision tasks."],
];

function ExtensionOnboarding({ openExtensionSettings }) {
  const status = useExtensionStatus();
  const [open, setOpen] = useState(true);
  const dialog = useRef(null);
  const dismiss = () => {
    dialog.current?.close();
    setOpen(false);
  };
  const checkConnection = () => {
    dismiss();
    openExtensionSettings();
  };
  useEffect(() => {
    const d = dialog.current;
    if (d && status === "missing" && open && !d.open) d.showModal();
    if (d?.open && (status !== "missing" || !open)) d.close();
    return () => { if (d?.open) d.close(); };
  }, [status, open]);
  if (status === "connected" || status === "loading") return null;
  return (
    <section className="sr-onboard">
      <h2><Globe /> LeetCode extension</h2>
      <p>{status === "error" ? "Connection status unavailable. Check your extension settings." : "Connect your extension to import solved LeetCode questions automatically."}</p>
      <div className="sr-tools">
        {status === "missing" && <button onClick={() => setOpen(true)}>Set up extension</button>}
        <button onClick={checkConnection}>Check connection <ArrowRight /></button>
      </div>
      {status === "missing" && (
        <dialog ref={dialog} onCancel={event => { event.preventDefault(); dismiss(); }} className="sr-onboard-dialog" aria-labelledby="sr-onboard-title" aria-describedby="sr-onboard-description">
          <button className="sr-onboard-close" aria-label="Close setup" onClick={dismiss}><X size={20} /></button>
          <div className="sr-onboard-intro">
            <span className="sr-onboard-mark"><Puzzle /></span>
            <h2 id="sr-onboard-title">Welcome to Smart Revision</h2>
            <p id="sr-onboard-description">Connect the CodeSync browser extension to unlock automatic question tracking and personalized revision.</p>
          </div>
          <div className="sr-onboard-features">
            {extensionFeatures.map(([Icon, title, description]) => (
              <div className="sr-onboard-feature" key={title}>
                <span className="sr-onboard-feature-icon"><Icon /></span>
                <div><h3>{title}</h3><p>{description}</p></div>
              </div>
            ))}
          </div>
          <div className="sr-onboard-actions">
            <a className="sr-onboard-link sr-onboard-main-download" href="/downloads/codesync-extension.zip" download><Download /> Get CodeSync Extension</a>
            <a className="sr-onboard-link sr-onboard-guide" href="/downloads/codesync-extension-guide.pdf" download><FileText /> Installation guide (PDF)</a>
            <button className="sr-onboard-check" onClick={checkConnection}>Check connection <ArrowRight /></button>
            <button className="sr-onboard-skip" onClick={dismiss}>Skip for now — continue with manual revision</button>
          </div>
        </dialog>
      )}
    </section>
  );
}
export function Overview({ ctx }) {
  const { stats: m, all, data, go } = ctx;
  const p = data.prefs,
    percent = Math.min(100, Math.round((all.done * 100) / p.daily));
  const weekday = new Date(data.today + "T00:00:00Z").toLocaleDateString(
    "en-IN",
    { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" },
  );
  return (
    <>
      <ExtensionOnboarding openExtensionSettings={ctx.openExtensionSettings} />
      <div className="sr-overview-top">
        <section className="sr-hero sr-focus">
          <div className="sr-focus-copy">
            <small className="sr-eyebrow">
              <CalendarDays size={14} />
              {weekday}
            </small>
            <h2>Today's revision</h2>
            <p>
              {!all.rows.length
                ? "Add or import questions to start your revision workspace."
                : m.queue.length
                ? m.queue.length + " questions scheduled for today"
                : all.done >= p.daily
                  ? "Daily target reached. Keep it going!"
                  : "You're caught up with today's plan."}
            </p>
            <div className="sr-tools">
              <button className="primary" onClick={() => go(3)}>
                Start revision <ArrowRight />
              </button>
              <button onClick={() => go(4)}>
                <Shuffle /> Random practice
              </button>
            </div>
          </div>
          <div
            className="sr-ring"
            style={{ "--percent": percent + "%" }}
            aria-label={percent + " percent of daily goal completed"}
          >
            <div>
              <strong>
                {all.done}
                <small> / {p.daily}</small>
              </strong>
              <small>Daily goal</small>
            </div>
          </div>
        </section>
        <section className="sr-week">
          <header>
            <h2>
              <Target /> Weekly target
            </h2>
            <small>
              {Math.round(Math.min(1, all.weekly / p.weekly) * 100)}%
            </small>
          </header>
          <Goal
            name="This week · all platforms"
            n={all.weekly}
            max={p.weekly}
          />
          <div className="sr-chart sr-mini-chart">
            {all.days.map((n, i) => (
              <div key={i} title={n + " revisions"}>
                <span
                  style={{
                    height: Math.max(3, (n / Math.max(1, ...all.days)) * 36),
                  }}
                />
                <small>{["M", "T", "W", "T", "F", "S", "S"][i]}</small>
              </div>
            ))}
          </div>
          <button onClick={() => go(6)}>
            View analytics <ArrowRight />
          </button>
        </section>
      </div>
      <Metrics
        values={[
          ["Questions", m.rows.length],
          ["Due today", m.due.length - m.overdue],
          ["Overdue", m.overdue, "sr-Hard"],
          [
            "Mastered",
            m.rows.filter((q) => q.status === "Mastered").length,
            "sr-Easy",
          ],
          [
            "Weak",
            m.rows.filter((q) => q.status === "Weak").length,
            "sr-Medium",
          ],
          ["Streak", m.current + "d"],
        ]}
      />
      <section>
        <header>
          <div>
            <h2>
              <ListChecks /> Up next
            </h2>
            <p>Questions scheduled for today · important and weak first</p>
          </div>
          <button onClick={() => go(3)}>
            View queue <ArrowRight />
          </button>
        </header>
        <Table short ctx={ctx} rows={m.queue.slice(0, 6)} />
        {m.overdue > 0 && (
          <p className="sr-inline-note">
            <AlertCircle size={14} /> {m.overdue} missed questions are in
            Overdue. After one overdue day they move to the next available date.
          </p>
        )}
      </section>
      <div className="sr-overview-bottom">
        <section>
          <header>
            <h2>
              <Target /> Focus topics
            </h2>
            <button onClick={() => go(6)}>Analytics</button>
          </header>
          <Topics ctx={ctx} list={m.topics.filter((t) => t.weak).slice(0, 4)} />
        </section>
        <section className="sr-reminder-summary">
          <header>
            <h2>
              <Bell /> Revision reminders
            </h2>
            <span className={"sr-status " + (data.google ? "sr-on" : "")}>
              {data.google ? "Calendar connected" : "Calendar optional"}
            </span>
          </header>
          <p>
            Daily session at <b>{p.time}</b> · {p.duration} min · {p.zone}
          </p>
          <p>
            {p.due
              ? "CodeSync reminders enabled at " + p.notifyAt
              : "CodeSync daily reminders off"}
          </p>
          <button onClick={() => go(7)}>
            Manage reminders <ArrowRight />
          </button>
        </section>
      </div>
    </>
  );
}
function Topics({ ctx, list }) {
  return list.length ? (
    <div className="sr-topics">
      {list.map((t) => (
        <button key={t.tag} onClick={() => ctx.browse({ tag: t.tag })}>
          <b>{t.tag}</b>
          <progress value={t.score} max={100} />
          <small>
            {t.score}% · {t.fail} forgot / {t.n}
          </small>
        </button>
      ))}
    </div>
  ) : (
    <Empty>More rated attempts will help identify patterns.</Empty>
  );
}
export function Analytics({ ctx }) {
  const { stats: m, all, data } = ctx,
    r = m.report;
  return (
    <>
      <Metrics
        values={[
          ["Imported", m.rows.filter((q) => q.source !== "manual").length],
          ["Reviewed", m.rows.filter((q) => q.attempts).length],
          ["Completion", m.rate + "%"],
          ["Success", m.successRate + "%"],
          ["Streak", m.current + "d"],
          ["Best streak", m.longest + "d"],
        ]}
      />
      <section>
        <h2>Week of {r.start}</h2>
        <p>
          {r.questions} questions · {r.successful} successful · {r.failed}{" "}
          unsuccessful · {r.consistency}/7 active days
        </p>
        <div className="sr-chart">
          {m.days.map((n, i) => (
            <div key={i}>
              <b>{n}</b>
              <span
                style={{
                  height: Math.max(2, (n / Math.max(1, ...m.days)) * 90),
                }}
              />
              <small>
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}
              </small>
            </div>
          ))}
        </div>
        <div className="sr-fields">
          <Goal
            name="Daily · all platforms"
            n={all.done}
            max={data.prefs.daily}
          />
          <Goal
            name="Weekly · all platforms"
            n={all.weekly}
            max={data.prefs.weekly}
          />
        </div>
        <p>
          Improved since last week ·{" "}
          {r.improved.join(", ") || "No comparable gains yet"}
        </p>
        <p>Review again · {r.weak.join(", ") || "No recommendations yet"}</p>
        <small>
          Completion compares distinct due questions solved this week with those
          still due. Success is the share of rated attempts solved this week.
        </small>
      </section>
      <section>
        <h2>Weakness radar</h2>
        <p>Try these again without hints. Lowest mastery appears first.</p>
        <Topics list={m.topics.filter((t) => t.weak)} ctx={ctx} />
      </section>
      <section>
        <h2>Topic mastery</h2>
        <p>
          Based on the last five attempts per question. Each topic counts the
          question once.
        </p>
        <Topics ctx={ctx} list={m.topics} />
      </section>
    </>
  );
}
export function Queue({ ctx }) {
  const { stats: m, data, setPage } = ctx;
  const [tab, set] = useState(0);
  const lists = [
    m.queue,
    m.due.filter((q) => q.due < data.today),
    m.rows
      .filter((q) => q.due > data.today)
      .sort((a, b) => a.due.localeCompare(b.due)),
    m.rows
      .filter((q) => q.attempts && q.rating !== "Forgot")
      .sort((a, b) => b.last.localeCompare(a.last)),
  ];
  return (
    <section>
      <header>
        <div>
          <h2>
            <ListChecks /> Revision queue
          </h2>
          <p>
            {m.queue.length} ready for today · {ctx.all.done}/{data.prefs.daily}{" "}
            daily target
          </p>
        </div>
        <button onClick={() => ctx.go(7)}>
          <Settings2 /> Adjust target
        </button>
      </header>
      <div className="sr-tools sr-queue-tabs">
        {["Today", "Overdue", "Upcoming", "Completed"].map((s, i) => (
          <button
            key={s}
            aria-pressed={i === tab}
            onClick={() => {
              set(i);
              setPage(1);
            }}
          >
            {s} · {lists[i].length}
          </button>
        ))}
      </div>
      <p>
        {
          [
            "Only questions scheduled for today, matching your calendar.",
            "Missed questions stay here for one day, then automatically move to the next available date.",
            "Scheduled after today",
            "Latest attempt solved, including questions scheduled again",
          ][tab]
        }
      </p>
      <Table ctx={ctx} rows={lists[tab]} />
    </section>
  );
}
export function Practice({ ctx }) {
  const { data, stats, run, filtered, busy, open } = ctx;
  const [size, set] = useState(data.prefs.size);
  const items = data.practice?.items || [];
  return (
    <>
      <section>
        <header>
          <h2>
            <Shuffle /> Practice without hints
          </h2>
          <span className="sr-status">Blind practice</span>
        </header>
        <p>
          Open each problem, then return to rate your attempt. Topics and
          difficulty stay hidden.
        </p>
        <Filters ctx={ctx} practice />
        <div className="sr-tools">
          {[3, 4, 5].map((n) => (
            <button key={n} aria-pressed={size === n} onClick={() => set(n)}>
              {n}
            </button>
          ))}
          <button
            className="primary"
            disabled={busy || !filtered.length}
            onClick={() =>
              run("practice", { size, ids: filtered.map((q) => q.id) })
            }
          >
            <Shuffle />
            Generate {Math.min(filtered.length, size)} questions
          </button>
          <small>{filtered.length} eligible</small>
        </div>
      </section>
      {items.length > 0 && (
        <section>
          <header>
            <h2>
              <ListChecks /> Current session
            </h2>
            <small>
              {
                items.filter(({ id }) =>
                  data.history.some(
                    (h) =>
                      h[0] === id &&
                      h[4] &&
                      Date.parse(h[5]) >= Date.parse(data.practice.started),
                  ),
                ).length
              }
              /{items.length} reviewed
            </small>
          </header>
          {items.map(({ id, version }, i) => {
            const q = ctx.all.rows.find((x) => x.id === id);
            if (!q) return null;
            const done = data.history.some(
              (h) =>
                h[0] === id &&
                h[4] &&
                Date.parse(h[5]) >= Date.parse(data.practice.started),
            );
            return (
              <div key={id} className="sr-session">
                <b>{i + 1}</b>
                <Link q={q} />
                {done ? (
                  <small>
                    <Check size={14} /> Reviewed
                  </small>
                ) : (
                  <button onClick={() => open(q, "practice")}>
                    Rate attempt
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
function SheetPicker({ ctx, sheet, present, close }) {
  const ref = useRef(null);
  const [text, setText] = useState("");
  const [platform, setPlatform] = useState("All Platforms");
  const [difficulty, setDifficulty] = useState("All levels");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set());
  const { all, busy, run, error } = ctx;
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const eligible = all.rows.filter(
    (q) => q.sheets.includes(sheet.id) !== present,
  );
  const platforms = [...new Set(eligible.map((q) => q.platform))].sort();
  const term = text.trim().toLowerCase();
  const filtered = eligible.filter(
    (q) =>
      (platform === "All Platforms" || q.platform === platform) &&
      (difficulty === "All levels" || q.difficulty === difficulty) &&
      (!term ||
        [q.title, q.number, q.key, ...q.tags].some((v) =>
          String(v ?? "")
            .toLowerCase()
            .includes(term),
        )),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * 20, current * 20);
  const allVisible =
    visible.length > 0 && visible.every((q) => selected.has(q.id));
  function select(ids, checked) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (checked && next.size < 1000) next.add(id);
        else if (!checked) next.delete(id);
      }
      return next;
    });
  }
  return (
    <dialog
      className="sr-sheet-picker"
      ref={ref}
      aria-labelledby="sr-sheet-picker-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <div>
          <h2 id="sr-sheet-picker-title">
            {present ? "Add questions" : "Remove questions"}
          </h2>
          <p>
            {sheet.name} · {eligible.length} available
          </p>
        </div>
        <button disabled={busy} onClick={close} aria-label="Close">
          <X />
        </button>
      </header>
      <p>
        {present
          ? "Choose existing library questions. Your revision history stays unchanged."
          : "Remove from this sheet only. Questions stay in your library and other sheets."}
      </p>
      <div className="sr-picker-filters">
        <input
          aria-label="Search questions"
          placeholder="Search title, ID or topic"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Platform"
          value={platform}
          onChange={(e) => {
            setPlatform(e.target.value);
            setPage(1);
          }}
        >
          {["All Platforms", ...platforms].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select
          aria-label="Difficulty"
          value={difficulty}
          onChange={(e) => {
            setDifficulty(e.target.value);
            setPage(1);
          }}
        >
          {["All levels", "Easy", "Medium", "Hard", "Unrated"].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <div className="sr-tools sr-picker-select">
        <label>
          <input
            type="checkbox"
            checked={allVisible}
            disabled={!visible.length || busy}
            onChange={(e) =>
              select(
                visible.map((q) => q.id),
                e.target.checked,
              )
            }
          />{" "}
          Select page
        </label>
        <button
          disabled={busy || !filtered.length || selected.size >= 1000}
          onClick={() =>
            select(
              filtered.map((q) => q.id),
              true,
            )
          }
        >
          Select matching
        </button>
        <button
          disabled={busy || !selected.size}
          onClick={() => setSelected(new Set())}
        >
          Clear selection
        </button>
        <small>
          {filtered.length} matches · {selected.size} selected
        </small>
      </div>
      <div className="sr-picker-list">
        {visible.length ? (
          visible.map((q) => (
            <label className="sr-picker-row" key={q.id}>
              <input
                type="checkbox"
                checked={selected.has(q.id)}
                disabled={
                  busy || (selected.size >= 1000 && !selected.has(q.id))
                }
                onChange={(e) => select([q.id], e.target.checked)}
              />
              <span className="sr-picker-title">
                <strong>{q.title}</strong>
                <small>
                  {q.platform} · {q.number || q.key}
                </small>
              </span>
              <small className={"sr-" + q.difficulty}>{q.difficulty}</small>
            </label>
          ))
        ) : (
          <Empty>No matching questions.</Empty>
        )}
      </div>
      <div className="sr-tools">
        <button
          disabled={current === 1 || busy}
          onClick={() => setPage(current - 1)}
        >
          Previous
        </button>
        <small>
          Page {current} of {pages}
        </small>
        <button
          disabled={current === pages || busy}
          onClick={() => setPage(current + 1)}
        >
          Next
        </button>
      </div>
      {selected.size >= 1000 && (
        <small>
          Up to 1,000 questions per batch. Save this selection first.
        </small>
      )}
      {error && <p role="alert">{error}</p>}
      <footer className="sr-picker-footer">
        <button disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={busy || !selected.size}
          onClick={async () => {
            if (
              await run("sheet_members", {
                id: sheet.id,
                ids: [...selected],
                present,
              })
            )
              close();
          }}
        >
          {present ? <Plus /> : <Minus />}{" "}
          {busy
            ? "Saving…"
            : (present ? "Add " : "Remove ") + selected.size + " selected"}
        </button>
      </footer>
    </dialog>
  );
}
export function Sheets({ ctx }) {
  const { data, all, run, browse, busy } = ctx;
  const [name, set] = useState("");
  const [picker, setPicker] = useState(null);
  return (
    <>
      <form
        className="sr-tools"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run("sheet", { name })) set("");
        }}
      >
        <input
          required
          maxLength={80}
          placeholder="New sheet name"
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={busy} className="primary">
          <Plus />
          Create sheet
        </button>
      </form>
      <p>
        Add questions from any connected platform to your sheets. Each question
        can belong to multiple sheets.
      </p>
      <div className="sr-grid">
        {data.sheets.map((s) => {
          const list = all.rows.filter((q) => q.sheets.includes(s.id)),
            n = list.filter((q) => q.correct > 0).length;
          return (
            <section key={s.id}>
              <h2>
                <Layers size={17} /> {s.name}
              </h2>
              <Goal
                name={
                  Math.round((100 * n) / (list.length || 1)) +
                  "% reviewed successfully"
                }
                n={n}
                max={list.length}
              />
              <div className="sr-tools">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => setPicker({ sheet: s, present: true })}
                >
                  <Plus /> Add questions
                </button>
                <button onClick={() => browse({ sheet: s.id })}>Open</button>
                <button
                  disabled={busy || !list.length}
                  onClick={() => setPicker({ sheet: s, present: false })}
                >
                  <Minus /> Remove questions
                </button>
                <button
                  disabled={busy}
                  onClick={async () => {
                    const name = await promptText("Enter a new name for this sheet.", s.name, {title:"Rename sheet",label:"Sheet name"});
                    if (name) run("sheet", { id: s.id, name });
                  }}
                >
                  Rename
                </button>
                <button
                  disabled={busy}
                  onClick={async () =>
                    await confirmAction(
                      "Delete this sheet? Questions will stay in your library.",
                      {title:"Delete sheet",confirmLabel:"Delete",danger:true},
                    ) && run("sheet", { id: s.id, remove: true })
                  }
                >
                  Delete
                </button>
              </div>
            </section>
          );
        })}
      </div>
      {picker && (
        <SheetPicker ctx={ctx} {...picker} close={() => setPicker(null)} />
      )}
    </>
  );
}
export function Settings({ ctx }) {
  const { data, run, busy, notice } = ctx;
  const extensionCard = useRef(null);
  const [statusRevision, setStatusRevision] = useState(0);
  const extensionStatus = useExtensionStatus(statusRevision);
  useEffect(() => {
    if (!ctx.extensionScroll) return;
    const frame = requestAnimationFrame(() => {
      const card = extensionCard.current;
      if (!card) return;
      card.focus({ preventScroll: true });
      card.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "start",
      });
      ctx.ackExtensionScroll();
    });
    return () => cancelAnimationFrame(frame);
  }, [ctx.extensionScroll, ctx.ackExtensionScroll]);
  const [pair, setPair] = useState(null),
    [pending, setPending] = useState(false),
    [calendarBusy, setCalendarBusy] = useState(false),
    [calendarMessage, setCalendarMessage] = useState("");
  const p = data.prefs;
  async function calendarAction(path) {
    setCalendarBusy(true);
    setCalendarMessage("");
    try {
      const { url } = await request(
        "google/" + path,
        path === "connect" ? {} : undefined,
      );
      window.location.assign(url);
    } catch (e) {
      setCalendarMessage(e.message);
      toast.error(e.message);
    } finally {
      setCalendarBusy(false);
    }
  }
  async function connect(method) {
    if (pending) return;
    if (method === "DELETE" && !await confirmAction("Revoke this browser’s extension access?", {title:"Revoke access",confirmLabel:"Revoke",danger:true})) return;
    setPending(true);
    setPair(null);
    try {
      const r = await request("lc-import/code", null, method);
      setStatusRevision(value => value + 1);
      if (method === "POST") {
        setPair(r);
        toast.info("Pairing code generated. Use it within five minutes.");
        setTimeout(() => setPair((old) => (old === r ? null : old)), 300000);
      } else notice("Device access revoked.");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <section>
        <header>
          <div>
            <h2>
              <Settings2 /> Schedule and reminders
            </h2>
            <p>
              Change your targets and session time. New, automatically scheduled
              questions rebalance when the daily target changes. Missed reviews
              reschedule after one overdue day.
            </p>
          </div>
        </header>
        <form
          key={JSON.stringify(p)}
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget),
              out = { ...p };
            for (const k of Object.keys(p))
              out[k] =
                typeof p[k] === "boolean"
                  ? fd.has(k)
                  : typeof p[k] === "number"
                    ? Number(fd.get(k))
                    : k === "intervals"
                      ? fd.get(k).split(",").map(Number)
                      : fd.get(k);
            run("settings", out);
          }}
        >
          <div className="sr-fields">
            {[
              ["daily", "Daily goal", 1, 200],
              ["weekly", "Weekly goal", 1, 1400],
              ["size", "Practice questions", 3, 5],
              ["zone", "Time zone"],
              ["intervals", "Intervals in days, comma separated"],
              ["notifyAt", "Notification time"],
              ["time", "Calendar start"],
              ["duration", "Minutes per session", 5, 240],
              ["reminder", "Reminder minutes before", 0, 1440],
            ].map(([k, label, min, max]) => (
              <label key={k}>
                {label}
                <input
                  required
                  name={k}
                  type={
                    min != null
                      ? "number"
                      : k === "time" || k === "notifyAt"
                        ? "time"
                        : "text"
                  }
                  min={min}
                  max={max}
                  defaultValue={String(p[k])}
                />
              </label>
            ))}
          </div>
          <h3>
            <Bell size={15} /> In-app notifications
          </h3>
          <p>
            Reminders appear in CodeSync while the backend is running. Your main
            platform notification preference also applies.
          </p>
          <fieldset>
            {[
              ["due", "Daily reminder"],
              ["late", "Overdue"],
              ["goal", "Goal reached"],
              ["report", "Weekly report"],
            ].map(([k, name]) => (
              <label key={k}>
                <input type="checkbox" name={k} defaultChecked={p[k]} />
                {name}
              </label>
            ))}
          </fieldset>
          <div className="sr-tools">
            <button disabled={busy} className="primary">
              <Check /> {busy ? "Saving…" : "Save settings"}
            </button>
            <small>
              Revision history is preserved. Manually chosen future dates stay
              fixed until missed.
            </small>
          </div>
        </form>
      </section>
      <div className="sr-overview-bottom">
        <section className="sr-integration">
          <header>
            <h2>
              <CalendarDays /> Google Calendar
            </h2>
            <span className={"sr-status " + (data.google ? "sr-on" : "")}>
              {data.google
                ? "Connected"
                : data.calendarConfigured === false
                  ? "Setup needed"
                  : "Not connected"}
            </span>
          </header>
          <p>
            Automatically sync one event per review day, including problem
            links, for the next 30 days.
          </p>
          <p className="sr-inline-note">Google authorizes access only to the dedicated app-created calendar. Disconnecting stops sync but does not delete existing Calendar events. <a className="underline" href="/privacy-policy?from=revision#calendar" target="_blank" rel="noopener noreferrer">Calendar privacy details</a>.</p>
          {data.issue && (
            <p className="sr-inline-note sr-warning" role="alert">
              {data.issue}
            </p>
          )}
          {data.calendarConfigured === false && (
            <p className="sr-inline-note sr-warning">
              Automatic sync requires the CodeSync administrator to configure
              Google Calendar OAuth. You can still set a daily reminder.
            </p>
          )}
          {calendarMessage && (
            <p role="alert" className="sr-inline-note sr-warning">
              {calendarMessage}
            </p>
          )}
          <div className="sr-tools">
            <button
              className="primary"
              disabled={
                calendarBusy || busy || data.calendarConfigured === false
              }
              onClick={() => calendarAction("connect")}
            >
              <CalendarDays />
              {calendarBusy
                ? "Opening…"
                : data.google
                  ? "Reconnect calendar"
                  : "Connect calendar"}
            </button>
            {data.google && (
              <button
                disabled={busy || calendarBusy}
                onClick={async () => { if (await confirmAction("Stop synchronizing your revision schedule to Google Calendar?", {title:"Disconnect calendar",confirmLabel:"Disconnect",danger:true})) run("google/disconnect", {}); }}
              >
                Disconnect
              </button>
            )}
          </div>
        </section>
        <section className="sr-integration">
          <header>
            <h2>
              <Bell /> Daily calendar reminder
            </h2>
            <span className="sr-status">No OAuth setup</span>
          </header>
          <p>
            Get a phone or desktop calendar reminder even when CodeSync is
            closed. Open Google Calendar, choose daily repeat, add a
            notification and save the event once.
          </p>
          <div className="sr-reminder-time">
            <Clock3 size={18} />
            <b>{p.time}</b>
            <small>
              {p.duration} min · {p.zone}
            </small>
          </div>
          <small>
            Uses saved settings and links to your live revision queue. This
            recurring reminder does not sync individual question names or future
            setting changes.
          </small>
          <div>
            <button
              disabled={calendarBusy || busy}
              onClick={() => calendarAction("reminder")}
            >
              Set daily reminder <ExternalLink />
            </button>
          </div>
        </section>
      </div>
      <section id="sr-extension-connection" className="sr-extension-connection" ref={extensionCard} tabIndex={-1} aria-labelledby="sr-extension-title">
        <header>
          <h2 id="sr-extension-title"><Globe /> LeetCode extension</h2>
          <span className={"sr-extension-status is-" + extensionStatus} role="status">
            {extensionStatus === "connected" ? <CheckCircle2 /> : extensionStatus === "loading" ? <RefreshCw /> : <AlertCircle />}
            {extensionStatus === "connected" ? "Account paired" : extensionStatus === "missing" ? "Not connected" : extensionStatus === "loading" ? "Checking connection…" : "Status unavailable"}
          </span>
        </header>
        <p>
          Use your verified LeetCode account. A new code replaces the current
          browser. Pair within five minutes. Access lasts 30 days.
        </p>
        <div className="sr-tools">
          <button disabled={pending} onClick={() => connect("POST")}>
            Generate code
          </button>
          <button disabled={pending} onClick={() => connect("DELETE")}>
            Revoke access
          </button>
          {pair && (
            <>
              <input
                aria-label="Private pairing code"
                readOnly
                type="password"
                value={pair.code}
                onFocus={(e) => e.target.select()}
              />
              <button
                onClick={() =>
                  copyText(pair.code, "Pairing code copied.")
                }
              >
                <Copy />
                Copy for @{pair.handle}
              </button>
            </>
          )}
        </div>
      </section>
    </>
  );
}

import { confirmAction } from "../feedback/store";
import { useState, useEffect, useRef } from "react";
import {
  Search,
  Star,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Play,
  MoreHorizontal,
  RotateCcw,
  Table2,
  Columns3,
  CalendarDays,
  X,
  Check,
} from "lucide-react";
import { offset, ratings, advance } from "../../backend/src/revision/model.mjs";
import { request } from "./api";
export const platformNames = [
  "LeetCode",
  "Codeforces",
  "GeeksforGeeks",
  "Other",
];
export const levels = ["Easy", "Medium", "Hard", "Unrated"];
export function Select({ label, list, value, onChange }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {list.map((v) => (
        <option key={v.id ?? v} value={v.id ?? v}>
          {v.name ?? v}
        </option>
      ))}
    </select>
  );
}
export function Empty({ children = "No matching questions" }) {
  return <div className="sr-empty">{children}</div>;
}
export function Filters({ ctx, practice = false }) {
  const { filter: f, setFilter, stats, data, setPage } = ctx;
  function set(k, v) {
    setFilter({ ...f, [k]: v });
    setPage(1);
  }
  return (
    <div className="sr-tools">
      {!practice && (
        <label className="sr-search">
          <Search size={15} />
          <input
            placeholder="Search title, ID or topic"
            aria-label="Search all questions"
            value={f.text}
            onChange={(e) => set("text", e.target.value)}
          />
        </label>
      )}
      <Select
        label="Difficulty"
        list={["All levels", ...levels]}
        value={f.level}
        onChange={(v) => set("level", v)}
      />
      <Select
        label="Topic"
        list={[
          "All topics",
          ...[...new Set(stats.rows.flatMap((q) => q.tags))].sort(),
        ]}
        value={f.tag}
        onChange={(v) => set("tag", v)}
      />
      <Select
        label="Sheet"
        list={["All sheets", ...data.sheets]}
        value={f.sheet}
        onChange={(v) => set("sheet", v)}
      />
      <Select
        label="Status"
        list={[
          "All statuses",
          "Important",
          "Bookmarked",
          "Weak",
          "New",
          "Learning",
          "Mastered",
          ...(practice ? [] : ["Deleted"]),
        ]}
        value={f.status}
        onChange={(v) => set("status", v)}
      />
      {!practice && (
        <Select
          label="Sort"
          list={[
            "Next due",
            "Recently added",
            "Title",
            "Difficulty",
            "Most reviewed",
            "Last revised",
          ]}
          value={f.sort}
          onChange={(v) => set("sort", v)}
        />
      )}
      <button
        onClick={() => ctx.reset()}
        title="Clear filters"
        aria-label="Clear filters"
      >
        <RotateCcw />
      </button>
    </div>
  );
}
export function matchRows(rows, f) {
  const text = f.text.toLowerCase().trim();
  return rows
    .filter(
      (q) =>
        (f.level === "All levels" || q.difficulty === f.level) &&
        (f.tag === "All topics" || q.tags.includes(f.tag)) &&
        (f.sheet === "All sheets" || q.sheets.includes(f.sheet)) &&
        (f.status === "All statuses" ||
          f.status === "Deleted" ||
          q.status === f.status ||
          (f.status === "Important" && q.star) ||
          (f.status === "Bookmarked" && q.saved)) &&
        (!text ||
          [q.number, q.title, q.key, ...q.tags]
            .join(" ")
            .toLowerCase()
            .includes(text)),
    )
    .sort((a, b) => {
      switch (f.sort) {
        case "Next due":
          return a.due.localeCompare(b.due) || a.title.localeCompare(b.title);
        case "Title":
          return a.title.localeCompare(b.title);
        case "Difficulty":
          return levels.indexOf(a.difficulty) - levels.indexOf(b.difficulty);
        case "Most reviewed":
          return b.attempts - a.attempts;
        case "Last revised":
          return (b.last || "").localeCompare(a.last || "");
        default:
          return 0;
      }
    });
}
export function Link({ q, children }) {
  return /^https:\/\//i.test(q.url) ? (
    <a
      className="sr-link"
      title={q.title}
      target="_blank"
      rel="noopener noreferrer"
      href={q.url}
    >
      {children || q.title}
      <ExternalLink size={13} />
    </a>
  ) : (
    <span>{q.title}</span>
  );
}
export function Table({ ctx, rows, short = false }) {
  const { page, setPage, open, edit, busy } = ctx;
  const pages = Math.max(1, Math.ceil(rows.length / 20)),
    num = short ? 1 : Math.min(pages, page);
  const start = (num - 1) * 20;
  if (!rows.length)
    return (
      <Empty>
        {ctx.data.rows.length
          ? "No questions here."
          : "Use Sync now, import a file or add a question."}
      </Empty>
    );
  return (
    <>
      <div className="sr-scroll">
        <table>
          <thead>
            <tr>
              {["Question", "Level", "Topic", "Next", "Status", "Actions"].map(
                (t) => (
                  <th key={t}>{t}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 20).map((q) => (
              <tr key={q.id}>
                <td>
                  <div className="sr-title">
                    <small title={q.platform}>
                      {{
                        LeetCode: "LC",
                        Codeforces: "CF",
                        GeeksforGeeks: "GFG",
                      }[q.platform] || "Q"}{" "}
                      {q.number}
                    </small>
                    <Link q={q}>
                      <span>{q.title}</span>
                    </Link>
                  </div>
                </td>
                <td>
                  <span className={"sr-" + q.difficulty}>{q.difficulty}</span>
                </td>
                <td title={q.tags.join(", ")}>
                  <div className="sr-tags">
                    <span>{q.tags[0] || "—"}</span>
                    {q.tags.length > 1 && <small>+{q.tags.length - 1}</small>}
                  </div>
                </td>
                <td className={q.due < ctx.data.today ? "sr-Hard" : ""}>
                  {q.due === ctx.data.today ? "Today" : q.due.slice(5)}
                </td>
                <td>
                  <small className={"sr-" + q.status}>
                    {q.deleted ? "Deleted" : q.status}
                  </small>
                </td>
                <td>
                  <div className="sr-actions">
                    {q.deleted ? (
                      <button
                        disabled={busy}
                        onClick={() => edit(q, { deleted: false })}
                      >
                        Restore
                      </button>
                    ) : (
                      <>
                        {[
                          [Star, "star", "Important"],
                          [Bookmark, "saved", "Bookmark"],
                        ].map(([I, k, t]) => (
                          <button
                            key={k}
                            title={t}
                            aria-label={t}
                            aria-pressed={q[k]}
                            disabled={busy}
                            onClick={() => edit(q, { [k]: !q[k] })}
                          >
                            <I fill={q[k] ? "currentColor" : "none"} />
                          </button>
                        ))}
                        <button
                          title="Review"
                          aria-label="Review"
                          onClick={() => open(q, "review")}
                        >
                          <Play />
                        </button>
                        <button
                          title="Details and notes"
                          aria-label="Details and notes"
                          onClick={() => open(q)}
                        >
                          <MoreHorizontal />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!short && (
        <footer>
          <span>
            {start + 1}–{Math.min(rows.length, start + 20)} of {rows.length}
          </span>
          <button
            disabled={num <= 1}
            aria-label="Previous"
            onClick={() => setPage(num - 1)}
          >
            <ChevronLeft />
          </button>
          {num} / {pages}
          <button
            disabled={num >= pages}
            aria-label="Next"
            onClick={() => setPage(num + 1)}
          >
            <ChevronRight />
          </button>
        </footer>
      )}
    </>
  );
}
export function Library({ ctx }) {
  const { filtered, view, setView, open, edit, busy } = ctx;
  const [menu, setMenu] = useState(null);
  return (
    <section>
      <header>
        <h2>
          Questions <small>{filtered.length}</small>
        </h2>
        <div className="sr-group">
          {[Table2, Columns3, CalendarDays].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={view === i}
              onClick={() => setView(i)}
            >
              <Icon />
              {["Table", "Kanban", "Calendar"][i]}
            </button>
          ))}
        </div>
      </header>
      <Filters ctx={ctx} />
      {view === 0 || ctx.filter.status === "Deleted" ? (
        <Table ctx={ctx} rows={filtered} />
      ) : view === 2 ? (
        <Calendar ctx={ctx} rows={filtered} />
      ) : (
        <div className="sr-board">
          {["New", "Learning", "Weak", "Mastered"].map((s) => {
            const list = filtered.filter((q) => q.status === s);
            return (
              <div key={s}>
                <h3>
                  {s} · {list.length}
                </h3>
                {list.map((q) => (
                  <article className="sr-kanban-card" key={q.id}>
                    <div className="sr-kanban-top">
                      <button
                        className="sr-kanban-title"
                        onClick={() => open(q)}
                      >
                        {q.title}
                      </button>
                      <button
                        className="sr-kanban-more"
                        aria-label={`Options for ${q.title}`}
                        aria-expanded={menu === q.id}
                        onClick={() => setMenu(menu === q.id ? null : q.id)}
                      >
                        <MoreHorizontal />
                      </button>
                    </div>
                    <small>{q.due}</small>
                    {menu === q.id && (
                      <div className="sr-kanban-menu">
                        <button
                          onClick={() => {
                            setMenu(null);
                            open(q);
                          }}
                        >
                          Edit / details
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setMenu(null);
                            edit(q, { star: !q.star });
                          }}
                        >
                          <Star />
                          {q.star ? "Unmark important" : "Mark important"}
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => {
                            setMenu(null);
                            edit(q, { saved: !q.saved });
                          }}
                        >
                          <Bookmark />
                          {q.saved ? "Remove bookmark" : "Bookmark"}
                        </button>
                        <button
                          className="danger"
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await confirmAction(
                                "Remove this question from Smart Revision? You can restore it from Deleted.",
                                {title:"Remove question",confirmLabel:"Remove",danger:true},
                              )
                            ) {
                              setMenu(null);
                              edit(q, { deleted: true });
                            }
                          }}
                        >
                          Remove question
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
export function Calendar({ ctx, rows }) {
  const [date, set] = useState(ctx.data.today);
  const first = date.slice(0, 7) + "-01",
    begin = offset(first, -((new Date(first).getUTCDay() + 6) % 7));
  function move(n) {
    const d = new Date(first);
    d.setUTCMonth(d.getUTCMonth() + n);
    set(d.toISOString().slice(0, 10));
    ctx.setPage(1);
  }
  const counts = {};
  for (const q of rows) counts[q.due] = (counts[q.due] || 0) + 1;
  return (
    <>
      <header>
        <div>
          <h2>
            {new Date(first).toLocaleString("en", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </h2>
          <p>
            Daily target {ctx.data.prefs.daily} · missed reviews reschedule
            after one overdue day
          </p>
        </div>
        <div className="sr-group">
          <button onClick={() => move(-1)} aria-label="Previous month">
            <ChevronLeft />
          </button>
          <button
            onClick={() => {
              set(ctx.data.today);
              ctx.setPage(1);
            }}
          >
            Today
          </button>
          <button onClick={() => move(1)} aria-label="Next month">
            <ChevronRight />
          </button>
        </div>
      </header>
      <div className="sr-month">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x, i) => (
          <small key={i}>{x}</small>
        ))}
        {Array.from({ length: 42 }, (_, i) => offset(begin, i)).map((d) => (
          <button
            key={d}
            aria-label={d}
            title={d + " · " + (counts[d] || 0) + " scheduled"}
            aria-pressed={d === date}
            className={
              d.slice(0, 7) !== date.slice(0, 7)
                ? "outside"
                : d === ctx.data.today
                  ? "today"
                  : ""
            }
            onClick={() => {
              set(d);
              ctx.setPage(1);
            }}
          >
            <span className="sr-date-number">{+d.slice(-2)}</span>
            {counts[d] > 0 && (
              <b
                className={
                  counts[d] > ctx.data.prefs.daily ? "sr-date-over" : ""
                }
              >
                {counts[d]}
                <span> due</span>
              </b>
            )}
          </button>
        ))}
      </div>
      <header>
        <h3>
          Scheduled ·{" "}
          {new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          })}
        </h3>
        <small>{counts[date] || 0} questions</small>
      </header>
      <Table ctx={ctx} rows={rows.filter((q) => q.due === date)} />
    </>
  );
}
function History({ q }) {
  const [page, set] = useState(1),
    [log, show] = useState(null);
  useEffect(() => {
    let live = true;
    show(null);
    request("history/" + q.id + "?page=" + page)
      .then((v) => live && show(v))
      .catch(() => live && show(false));
    return () => {
      live = false;
    };
  }, [q.id, page]);
  return (
    <>
      <h3>History</h3>
      {log === false
        ? "History unavailable"
        : !log
          ? "Loading…"
          : !log.length
            ? "No more entries"
            : log.map((e, i) => (
                <div key={i} className="sr-history">
                  {e.day} · {e.automatic ? "Auto-rescheduled" : e.outcome}{" "}
                  {e.practice ? " · Practice" : ""}
                  <small>
                    {e.automatic && e.previous_due
                      ? "Was " + e.previous_due + " · "
                      : ""}
                    Next {e.next_due}
                  </small>
                </div>
              ))}
      <footer>
        <button disabled={page === 1} onClick={() => set(page - 1)}>
          Previous
        </button>
        <button disabled={log?.length !== 20} onClick={() => set(page + 1)}>
          Next
        </button>
      </footer>
    </>
  );
}
export function Dialog({ ctx, modal: { q, mode } }) {
  const ref = useRef();
  const [step, setStep] = useState(mode),
    [date, setDate] = useState(
      q?.due >= ctx.data.today ? q.due : ctx.data.today,
    );
  const { close, run, edit, busy, data } = ctx;
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const practice = mode === "practice";
  const days = data.prefs.intervals;
  function rate(outcome) {
    run("rate", {
      id: q.id,
      version: q.version,
      request: crypto.randomUUID(),
      outcome,
      practice,
      date,
    });
  }
  function save(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      row = Object.fromEntries(form);
    if (q)
      edit(q, {
        ...(["title", "number", "difficulty", "solved", "tags"].some(
          (k) =>
            row[k] !==
            (k === "tags"
              ? q.tags.join(", ")
              : k === "solved"
                ? q.solved?.slice(0, 10) || ""
                : String(q[k] ?? "")),
        )
          ? { meta: { ...row, url: q.url, platform: q.platform } }
          : {}),
        notes: row.notes,
        sheets: form.getAll("sheets"),
      });
    else run("import", [row]);
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>
          {q
            ? practice
              ? "Random practice"
              : "Question details"
            : "Add question"}
        </h2>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {ctx.error && <p role="alert">{ctx.error}</p>}
      {q && (
        <>
          <h2>
            <Link q={q} />
          </h2>
          {!practice && (
            <>
              <p>
                {q.platform} · {q.difficulty} · {q.tags.join(" · ")}
              </p>
              <p>
                {q.attempts} reviews · Last {q.last || "—"} · Next {q.due}
              </p>
            </>
          )}
        </>
      )}
      {step === "edit" ? (
        <>
          {q && (
            <div className="sr-tools">
              <button className="primary" onClick={() => setStep("review")}>
                Review
              </button>
              <button onClick={() => setStep("schedule")}>Reschedule</button>
              <button
                className="danger"
                disabled={busy}
                onClick={async () =>
                  await confirmAction("Move this question to Deleted?", {title:"Delete question",confirmLabel:"Delete",danger:true}) &&
                  edit(q, { deleted: true })
                }
              >
                Delete
              </button>
            </div>
          )}
          <form onSubmit={save}>
            <label>
              Title
              <input
                required
                maxLength={250}
                name="title"
                defaultValue={q?.title}
              />
            </label>
            <label>
              Problem URL
              <input
                type="url"
                required
                name="url"
                readOnly={!!q}
                defaultValue={q?.url}
                placeholder="https://…"
              />
            </label>
            <div className="sr-fields">
              <label>
                Platform
                <select
                  name="platform"
                  disabled={!!q}
                  defaultValue={q?.platform}
                >
                  {platformNames.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Question ID
                <input name="number" defaultValue={q?.number || ""} />
              </label>
              <label>
                Difficulty
                <select
                  name="difficulty"
                  defaultValue={q?.difficulty || "Unrated"}
                >
                  {levels.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                First solved
                <input
                  type="date"
                  name="solved"
                  max={data.today}
                  defaultValue={q?.solved?.slice(0, 10)}
                />
              </label>
            </div>
            <label>
              Topics
              <input
                name="tags"
                placeholder="Array, Hash Table"
                defaultValue={q?.tags.join(", ")}
              />
            </label>
            <label>
              Approach notes
              <textarea
                name="notes"
                maxLength={10000}
                rows={4}
                defaultValue={q?.notes}
              />
            </label>
            {q && data.sheets.length > 0 && (
              <fieldset>
                <legend>My sheets</legend>
                {data.sheets.map((s) => (
                  <label key={s.id}>
                    <input
                      type="checkbox"
                      name="sheets"
                      value={s.id}
                      defaultChecked={q.sheets.includes(s.id)}
                    />
                    {s.name}
                  </label>
                ))}
              </fieldset>
            )}
            <button className="primary" disabled={busy}>
              Save question
            </button>
          </form>
          {q && <History q={q} />}
        </>
      ) : (
        <>
          {step === "schedule" ? (
            <div className="sr-tools">
              <input
                type="date"
                aria-label="New date"
                min={data.today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <button disabled={busy || !date} onClick={() => rate("Move")}>
                Save date
              </button>
            </div>
          ) : (
            <>
              {!practice && q.notes && (
                <details>
                  <summary>Show approach notes</summary>
                  <p className="whitespace-pre-wrap">{q.notes}</p>
                </details>
              )}
              {step === "solved" ? (
                <>
                  <h3>How did it feel?</h3>
                  <div className="sr-tools">
                    {ratings.slice(1).map((r) => (
                      <button key={r} disabled={busy} onClick={() => rate(r)}>
                        {r} · {days[advance(q.stage, r, days)]}d
                      </button>
                    ))}
                  </div>
                  <p>
                    Hard if you needed help, Good if you solved independently,
                    Easy if recall was immediate.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Open the problem above and return here after your attempt.
                  </p>
                  <div className="sr-tools">
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => setStep("solved")}
                    >
                      <Check />
                      Solved
                    </button>
                    <button disabled={busy} onClick={() => rate("Forgot")}>
                      Couldn’t solve · {days[0]}d
                    </button>
                  </div>
                </>
              )}
              {!practice && (
                <div className="sr-tools">
                  <button disabled={busy} onClick={() => rate("Skip")}>
                    Skip to tomorrow
                  </button>
                  <button onClick={() => setStep("schedule")}>
                    Reschedule
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </dialog>
  );
}

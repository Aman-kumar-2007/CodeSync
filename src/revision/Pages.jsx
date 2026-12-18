import { useState } from "react";
import {
  Shuffle,
  Copy,
  Plus,
  Layers,
  Check,
  CalendarDays,
  Globe,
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
export function Metrics({ values }) {
  return (
    <div className="sr-metrics">
      {values.map(([label, v, c]) => (
        <article key={label}>
          <small>{label}</small>
          <b className={c}>{v}</b>
        </article>
      ))}
    </div>
  );
}
export function Overview({ ctx }) {
  const { stats: m, all, data, go } = ctx;
  return (
    <>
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
      <section className="sr-hero">
        <div>
          <h2>Today’s plan</h2>
          <p>
            {m.queue.length
              ? m.queue.length + " questions ready for review"
              : "Your priority queue is clear"}
          </p>
        </div>
        <Goal
          name="Daily goal · all platforms"
          n={all.done}
          max={data.prefs.daily}
        />
        <button className="primary" onClick={() => go(3)}>
          Open queue
        </button>
      </section>
      <section>
        <header>
          <h2>Up next</h2>
          <button onClick={() => go(4)}>
            <Shuffle />
            Random practice
          </button>
        </header>
        <Table short ctx={ctx} rows={m.queue.slice(0, 6)} />
      </section>
      <section>
        <header>
          <h2>Focus topics</h2>
          <button onClick={() => go(6)}>View analytics</button>
        </header>
        <Topics ctx={ctx} list={m.topics.filter((t) => t.weak).slice(0, 4)} />
      </section>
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
      <div className="sr-tools">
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
            "Overdue, important and frequently forgotten questions first. Limited by your remaining daily goal.",
            "All past due questions",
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
        <h2>Practice without hints</h2>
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
          <h2>Current session</h2>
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
export function Sheets({ ctx }) {
  const { data, stats, run, browse, busy } = ctx;
  const [name, set] = useState("");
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
        Open a question’s details in the library to add or remove it from
        multiple sheets.
      </p>
      <div className="sr-grid">
        {data.sheets.map((s) => {
          const list = stats.rows.filter((q) => q.sheets.includes(s.id)),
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
                <button onClick={() => browse({ sheet: s.id })}>Open</button>
                <button
                  disabled={busy}
                  onClick={() => {
                    const name = prompt("Rename sheet", s.name);
                    if (name) run("sheet", { id: s.id, name });
                  }}
                >
                  Rename
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    confirm(
                      "Delete this sheet? Questions will stay in your library.",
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
    </>
  );
}
export function Settings({ ctx }) {
  const { data, run, busy, notice } = ctx;
  const [pair, setPair] = useState(null),
    [pending, setPending] = useState(false);
  const p = data.prefs;
  async function connect(method) {
    if (pending) return;
    setPending(true);
    setPair(null);
    try {
      const r = await request("lc-import/code", null, method);
      if (method === "POST") {
        setPair(r);
        setTimeout(() => setPair((old) => (old === r ? null : old)), 300000);
      } else notice("Device access revoked.");
    } catch (e) {
      notice(e.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <section>
        <h2>
          <Globe />
          LeetCode extension
        </h2>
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
                  navigator.clipboard
                    .writeText(pair.code)
                    .then(() => notice("Code copied."))
                    .catch(() => notice("Select and copy manually."))
                }
              >
                <Copy />
                Copy for @{pair.handle}
              </button>
            </>
          )}
        </div>
      </section>
      <section>
        <h2>Schedule and reminders</h2>
        <form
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
          <button disabled={busy} className="primary">
            Save settings
          </button>
        </form>
      </section>
      <section>
        <h2>
          <CalendarDays />
          Google Calendar
        </h2>
        <p>
          {data.issue ||
            (data.google
              ? "Connected · One event per scheduled day"
              : "Optional · Sync problem names and links to a separate calendar for the next 30 days.")}
        </p>
        <div className="sr-tools">
          <button
            onClick={async () => {
              try {
                const { url } = await request("google/connect", {});
                location.assign(url);
              } catch (e) {
                notice(e.message);
              }
            }}
          >
            {data.google ? "Reconnect" : "Connect calendar"}
          </button>
          {data.google && (
            <button onClick={() => run("google/disconnect", {})}>
              Disconnect
            </button>
          )}
        </div>
      </section>
    </>
  );
}

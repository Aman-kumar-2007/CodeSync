import CodeSyncLoader from "../components/CodeSyncLoader";
import { toast, confirmAction, getToasts } from "../feedback/store";
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Plus,
  Upload,
  Download,
  RefreshCw,
  Code2,
  Trophy,
  ChartColumn,
  X,
} from "lucide-react";
import { sections } from "./nav";
import { analyze } from "../../backend/src/revision/model.mjs";
import { Library, Calendar, Dialog, matchRows } from "./Library";
import {
  Overview,
  Metrics,
  Sheets,
  Queue,
  Practice,
  Analytics,
  Settings,
} from "./Pages";
import { request } from "./api";
import { feedback } from "../motion/progress";
import "./revision.css";
const empty = {
  text: "",
  level: "All levels",
  tag: "All topics",
  sheet: "All sheets",
  status: "All statuses",
  sort: "Next due",
};
const pages = [
  Overview,
  Library,
  Sheets,
  Queue,
  Practice,
  Calendar,
  Analytics,
  Settings,
];
export default function Revision({ section, go, userId }) {
  const [data, setData] = useState(null),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [modal, openModal] = useState(null);
  const [platform, choose] = useState("All Platforms"),
    [filter, setFilter] = useState(empty),
    [page, setPage] = useState(1),
    [view, setView] = useState(0);
  const [extensionScroll, setExtensionScroll] = useState(false);
  const ackExtensionScroll = useCallback(() => setExtensionScroll(false), []);
  const file = useRef(),
    guard = useRef(false),
    saved = useRef(0);
  const reset = () => {
    setFilter(empty);
    setPage(1);
    setView(0);
  };
  useEffect(() => {
    setPage(1);
    openModal(null);
    if (section !== 1) setFilter(empty);
  }, [section]);
  async function run(op, input, manual = false) {
    if (guard.current) return false;
    guard.current = true;
    lock(true);
    fail("");
    const progress = op === "import" || op === "sync" || manual ? toast.loading(op === "import" ? "Importing questions…" : "Refreshing revision workspace…") : null;
    const report = message => toast.success(message, progress ? {id:progress} : undefined);
    let savedChange = false;
    try {
      if (op) {
        if (op === "import") {
          let n = 0;
          for (let i = 0; i < input.length; i += 100) {
            const part = input.slice(i, i + 100);
            if (JSON.stringify(part).length > 1500000)
              throw Error("Batch too large. Split the file.");
            const r = await request(op, part);
            n += r.added;
            savedChange = true;
          }
          report(n + " added · " + (input.length - n) + " duplicates skipped");
          if (n) reset();
        } else {
          const result = await request(op, input);
          savedChange = true;
          if (op === "sheet_members")
            report(
              result.changed +
                (input.present
                  ? " questions added to sheet."
                  : " questions removed from sheet."),
            );
          if (op === "sync")
            report(
              "Library refreshed. Use Sync now in the extension for new LeetCode questions.",
            );
          if (op === "settings")
            report("Settings saved. Your revision plan is up to date.");
          if (op === "edit") report(
            input.deleted === true ? "Question moved to Deleted." :
            input.deleted === false ? "Question restored." :
            typeof input.star === "boolean" ? (input.star ? "Marked as important." : "Removed importance mark.") :
            typeof input.saved === "boolean" ? (input.saved ? "Question bookmarked." : "Bookmark removed.") :
            "Question updated."
          );
          if (op === "rate") report(input.outcome === "Move" ? "Revision rescheduled." :
            input.outcome === "Skip" ? "Revision skipped." : "Revision result saved.");
          if (op === "sheet") report(input.remove ? "Sheet deleted." : input.id ? "Sheet renamed." : "Sheet created.");
          if (op === "practice") report("Practice questions selected.");
          if (op === "google/disconnect") report("Google Calendar disconnected.");
        }
        if (["edit","rate","sheet_members"].includes(op)) window.dispatchEvent(new Event("codesync:recheck-badges"));
        openModal(null);
      }
      const next = await request();
      setData(next);
      if (manual && !op) report("Revision workspace refreshed.");
      if (op === "rate" && data?.today === next.today && data?.prefs?.daily > 0 && next.prefs.daily === data.prefs.daily) {
        // Celebrations are optional presentation only, so they cannot make a saved revision fail.
        try {
          const before = analyze(data).done;
          const after = analyze(next).done;
          if (before < next.prefs.daily && after >= next.prefs.daily) {
            const key = "codesync_motion_revision_" + userId;
            let show = true;
            try {
              if (userId && localStorage.getItem(key) === next.today) show = false;
              if (userId && show) localStorage.setItem(key, next.today);
            } catch {}
            if (show) feedback("Daily revision target completed!", userId, true);
          }
        } catch {}
      }
      saved.current = Date.now();
      return true;
    } catch (e) {
      fail(e.message);
      if (op || manual) toast.error(savedChange ? "Some changes were saved. Refresh to check the latest results. " + e.message : e.message, progress ? {id:progress} : undefined);
      return false;
    } finally {
      if (progress && getToasts().some(item => item.id === progress && item.type === "loading")) toast.dismiss(progress);
      lock(false);
      guard.current = false;
    }
  }
  useEffect(() => {
    const callback = new URL(window.location.href);
    const status = callback.searchParams.get("calendar");
    run().then((ok) => {
      if (ok && status) {
        if (status === "connected") toast.success("Calendar connected. Your schedule will sync shortly.");
        else toast.warning("Calendar connection was not completed. Please reconnect.");
        callback.searchParams.delete("calendar");
        window.history.replaceState(window.history.state, "", callback);
      }
    });
    const refresh = () => {
      if (
        !document.hidden &&
        Date.now() - saved.current > 60000 &&
        !guard.current &&
        !document.querySelector(".sr dialog[open], .sr form:focus-within")
      )
        run();
    };
    window.addEventListener("focus", refresh);
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        Date.now() - saved.current > 300000 &&
        !document.querySelector(".sr dialog[open], .sr form:focus-within")
      )
        run();
    }, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const all = useMemo(() => data && analyze(data), [data]);
  const stats = useMemo(() => {
    if (!data || platform === "All Platforms") return all;
    return analyze(data, platform);
  }, [all, platform, data]);
  const filtered = useMemo(
    () =>
      !data
        ? []
        : matchRows(
            filter.status === "Deleted" && section === 1
              ? data.rows.filter(
                  (q) =>
                    q.deleted &&
                    (platform === "All Platforms" || q.platform === platform),
                )
              : stats.rows,
            filter,
          ),
    [filter, data, stats, platform, section],
  );
  const ctx = {
    data,
    stats,
    all,
    filtered,
    filter,
    setFilter,
    reset,
    page,
    setPage,
    view,
    setView,
    go,
    extensionScroll,
    ackExtensionScroll,
    openExtensionSettings: () => {
      setExtensionScroll(true);
      go(7);
    },
    busy,
    error,
    notice: toast.success,
    run,
    open: (q, mode = "edit") => {
      fail("");
      openModal({ q, mode });
    },
    close: () => openModal(null),
    edit: (q, delta) => run("edit", { id: q.id, version: q.version, ...delta }),
    browse: (f) => {
      if (f.sheet) choose("All Platforms");
      reset();
      setFilter({ ...empty, ...f });
      go(1);
    },
  };
  const Page = pages[section];
  const upload = async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const { load } = await import("./files");
      const rows = await load(f);
      if (
        await confirmAction(
          "Import " +
            rows.length +
            " questions? Existing questions are skipped.",
          {title:"Import questions",confirmLabel:"Import"},
        )
      )
        await run("import", rows);
    } catch (e) {
      fail(e.message);
      toast.error(e.message);
    }
  };
  return (
    <div className="sr cs-revision">
      <header className="sr-page-header">
        <div className="sr-tools">
          {section === 1 && (
            <>
              <input
                hidden
                type="file"
                ref={file}
                accept=".csv,.xlsx"
                onChange={upload}
              />
              <button disabled={busy} onClick={() => file.current.click()}>
                <Upload />
                Import
              </button>
              {["csv", "xlsx"].map((fmt) => (
                <button
                  key={fmt}
                  disabled={!filtered.length}
                  onClick={() =>
                    import("./files")
                      .then((m) => m.save(filtered, fmt))
                      .then(() => toast.success("Export prepared."))
                      .catch((e) => toast.error(e.message))
                  }
                >
                  <Download />
                  {fmt.toUpperCase()}
                </button>
              ))}
              <button disabled={busy} onClick={() => run("sync", {})}>
                Sync now
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => ctx.open(null)}
              >
                <Plus />
                Add question
              </button>
            </>
          )}
          <button
            onClick={() => run(undefined, undefined, true)}
            disabled={busy}
            aria-label="Refresh"
            title="Refresh"
            className="sr-refresh"
          >
            <RefreshCw className={busy ? "spin" : ""} />
            {busy ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </header>
      {error && (
        <div
          className={"sr-message " + (error ? "sr-message-error" : "")}
          role={error ? "alert" : "status"}
        >
          {error}
          <button
            aria-label="Dismiss"
            onClick={() => {
              fail("");
            }}
          >
            <X />
          </button>
        </div>
      )}
      {!data && !error && (
        <CodeSyncLoader label={`Loading ${sections[section].toLowerCase()}`} />
      )}
      {data && (
        <>
          {section !== 7 && section !== 2 && (
            <div className="sr-tools sr-platform">
              {[
                "All Platforms",
                "LeetCode",
                "Codeforces",
                "GeeksforGeeks",
                "Other",
              ].map((name, i) => {
                if (
                  i > 2 &&
                  name !== platform &&
                  !all.rows.some((q) => q.platform === name)
                )
                  return null;
                const Icon = [Trophy, Code2, ChartColumn][i] || Code2;
                return (
                  <button
                    key={name}
                    aria-pressed={platform === name}
                    onClick={() => {
                      choose(name);
                      reset();
                    }}
                  >
                    <Icon />
                    {name}
                  </button>
                );
              })}
            </div>
          )}
          {section === 1 && (
            <Metrics
              values={[
                ["Total", stats.rows.length],
                ...["Easy", "Medium", "Hard", "Unrated"].map((d) => [
                  d,
                  stats.rows.filter((q) => q.difficulty === d).length,
                  "sr-" + d,
                ]),
              ]}
            />
          )}
          {section === 5 ? (
            <section>
              <Calendar ctx={ctx} rows={stats.rows} />
            </section>
          ) : (
            <Page ctx={ctx} />
          )}
          {modal && <Dialog ctx={ctx} modal={modal} />}
        </>
      )}
    </div>
  );
}

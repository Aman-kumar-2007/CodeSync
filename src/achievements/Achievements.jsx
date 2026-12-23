import CodeSyncLoader from "../components/CodeSyncLoader";
import {useSiteControls} from "../lib/SiteControls";
import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
} from "react";
import { createPortal } from "react-dom";
import {
  Flame,
  CodeXml,
  Gem,
  Trophy,
  ChartNoAxesCombined,
  Medal,
  Crown,
  Repeat2,
  Layers3,
  GitBranch,
  BookOpen,
  Zap,
  Rocket,
  Pin,
  PinOff,
  Lock,
  Check,
  Download,
  Copy,
  Share2,
  X,
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  RefreshCw,
  Award,
  ArrowRight,
  Play,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { toast, copyText } from "../feedback/store";
import { makeCard } from "./card";
import "./achievements.css";

const api =
  (
    import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com"
  ).replace(/\/$/, "") + "/api/achievements/";
const icons = {
  flame: Flame,
  code: CodeXml,
  gem: Gem,
  trophy: Trophy,
  chart: ChartNoAxesCombined,
  medal: Medal,
  crown: Crown,
  repeat: Repeat2,
  layers: Layers3,
  branch: GitBranch,
  book: BookOpen,
  bolt: Zap,
  rocket: Rocket,
};
const palette = {
  Common: "#a7b7d1",
  Rare: "#60b6ff",
  Epic: "#b18aff",
  Legendary: "#ffcc55",
  Mythic: "#ff647e",
  Exclusive: "#35e4bb",
};
const hue = (b) => palette[b.rarity] || palette.Rare;
function accomplishment(b) {
  const n = b.goal.toLocaleString("en-IN");
  return (
    {
      active: n + " distinct active days",
      streak: n + " consecutive days of coding",
      solved: n + " problems solved across verified platforms",
      hard: n + " hard problems solved",
      contests:
        n + (b.goal === 1 ? " contest completed" : " contests completed"),
      cf: n + " Codeforces rating reached",
      lc: n + " LeetCode rating reached",
      git: n + " contributions on my GitHub calendar",
      first: "Ranked #1 on CodeSync",
      top: "Ranked in the top 10 and top 10% of positive scores",
      reviews: n + " different questions successfully revised",
    }[b.metric] || b.name
  );
}
const dateOf = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const Context = createContext(null);
async function request(uid, op, body = {}) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!uid || uid !== session?.user?.id)
    throw Error("Sign in again to view your badges.");
  const res = await fetch(api + op, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw Error(data?.message || "Achievements unavailable. Please retry.");
  return data;
}
function chime() {
  try {
    const ac = new AudioContext();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ac.createOscillator(),
        gain = ac.createGain(),
        t = ac.currentTime + i * 0.105;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.055, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.6);
    });
    setTimeout(() => ac.close().catch(() => {}), 1350);
  } catch {
    /* Sound is optional. */
  }
}
export function AchievementProvider({ children, uid, profile, activePage }) {
  const enabled=useSiteControls().achievements;
  const [state, set] = useState(null),
    [error, fail] = useState(""),
    [saving, save] = useState(false);
  const [dialog, show] = useState(null),
    [retry, bump] = useState(0);
  const [sound, setSound] = useState(() => {
    try {
      return localStorage.getItem("cs-badge-sound-" + uid) === "on";
    } catch {
      return false;
    }
  });
  const soundRef = useRef(sound),
    pending = useRef(false),
    live = useRef(false),
    serial = useRef(0);
  const refresh = useCallback(async () => {
    if (!uid || !enabled) return;
    const current = ++serial.current;
    try {
      const data = await request(uid, "collect");
      if (!live.current || current !== serial.current) return;
      set((prev) =>
        prev && prev.version > data.version
          ? { ...data, featured: prev.featured, version: prev.version }
          : data,
      );
      fail("");
    } catch (e) {
      if (live.current && current === serial.current) fail(e.message);
    }
  }, [uid,enabled]);
  useEffect(() => {
    if(!enabled){set(null);show(null);return;}
    live.current = true;
    let timer,
      latest = 0;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        latest = Date.now();
        refresh();
      }, 300);
    }
    const resume = () => {
      if (!document.hidden && Date.now() - latest > 60000) schedule();
    };
    schedule();
    const poll = setInterval(resume, 300000);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("codesync:recheck-badges", schedule);
    return () => {
      live.current = false;
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("codesync:recheck-badges", schedule);
    };
  }, [refresh]);
  useEffect(() => {
    if (activePage === "Student Profile")
      window.dispatchEvent(new Event("codesync:recheck-badges"));
  }, [activePage]);
  const next = state?.catalog
    .filter((b) => state.pending.includes(b.id))
    .sort(
      (a, b) =>
        Object.keys(palette).indexOf(b.rarity) -
          Object.keys(palette).indexOf(a.rarity) || b.goal - a.goal,
    )[0];
  useEffect(() => {
    if (!enabled || !next || dialog || pending.current) return;
    let timer;
    async function claim() {
      if (
        document.hidden ||
        document.querySelector("dialog[open], [aria-modal=true]") ||
        document.activeElement?.matches("input,textarea,[contenteditable=true]")
      ) {
        timer = setTimeout(claim, 1200);
        return;
      }
      if (pending.current) return;
      pending.current = true;
      try {
        const { claimed } = await request(uid, "claim", { id: next.id });
        if (!live.current) return;
        set((prev) => ({
          ...prev,
          pending: prev.pending.filter((id) => id !== next.id),
        }));
        if (claimed) {
          show({ badge: next, celebrate: true });
          if (soundRef.current) chime();
        }
      } catch {
        if (live.current)
          fail("Could not check for new awards. Refresh to retry.");
      } finally {
        pending.current = false;
      }
    }
    timer = setTimeout(claim, 500);
    return () => clearTimeout(timer);
  }, [next, dialog, uid, retry]);
  async function toggle(badge) {
    if (saving || !state?.earned[badge.id]) return;
    const exists = state.featured.includes(badge.id);
    const ids = exists
      ? state.featured.filter((id) => id !== badge.id)
      : [...state.featured, badge.id];
    if (ids.length > 3) {
      toast.info("Unpin a badge before featuring another.");
      return;
    }
    save(true);
    try {
      const updated = await request(uid, "featured", {
        ids,
        version: state.version,
      });
      if (live.current) {
        set((old) => ({ ...old, ...updated }));
        toast.success(
          exists
            ? "Badge removed from your public profile."
            : "Badge featured on your public profile.",
        );
      }
    } catch (e) {
      toast.error(e.message);
      refresh();
    } finally {
      if (live.current) save(false);
    }
  }
  function changeSound() {
    soundRef.current = !sound;
    setSound(!sound);
    try {
      localStorage.setItem("cs-badge-sound-" + uid, !sound ? "on" : "off");
    } catch {}
    if (!sound) chime();
  }
  return (
    <Context.Provider
      value={{
        state,
        error,
        saving,
        toggle,
        show,
        sound,
        changeSound,
        refresh: () => {
          bump((x) => x + 1);
          refresh();
        },
      }}
    >
      {children}
      {enabled && dialog &&
        state &&
        createPortal(
          <AwardDialog
            key={dialog.badge.id}
            {...dialog}
            date={dateOf(state.earned[dialog.badge.id])}
            name={profile?.name || profile?.username || "CodeSync Student"}
            close={() => show(null)}
            more={state.pending.length}
          />,
          document.body,
        )}
    </Context.Provider>
  );
}

function Emblem({ badge, locked = false }) {
  const Icon = icons[badge.icon] || Award;
  return (
    <span
      aria-hidden="true"
      className={"aw-emblem" + (locked ? " aw-locked" : "")}
      style={{ "--hue": hue(badge) }}
    >
      <span>
        <Icon strokeWidth={1.8} />
      </span>
    </span>
  );
}
export function FeaturedBadges({ badges = [] }) {
  if (!badges?.length) return null;
  return (
    <section className="aw-public aw-panel">
      <h2>
        <Medal size={19} /> Featured achievements
      </h2>
      <div className="aw-pins">
        {badges.slice(0, 3).map((b) => (
          <div
            key={b.id}
            className="aw-public-badge"
            tabIndex={0}
            aria-label={`${b.name}: ${b.description}`}
          >
            <Emblem badge={b} />
            <div>
              <strong>{b.name}</strong>
              <small>
                {b.rarity} ·{" "}
                {b.year
                  ? "Annual"
                  : b.group === "Leaderboard"
                    ? "Live"
                    : b.group}
              </small>
            </div>
            <span className="aw-badge-tooltip" aria-hidden="true">
              {b.description}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
export function Collection() {
  const enabled=useSiteControls().achievements;
  const ctx = useContext(Context);
  const [expanded, expand] = useState(false),
    [status, filter] = useState("All"),
    [rarity, choose] = useState("All rarities"),
    [period, setPeriod] = useState("Current"),
    [group, select] = useState("All categories");
  if (!enabled) return <section className="aw-panel">Achievements are temporarily paused.</section>;
  if (!ctx) return null;
  const { state, error, saving, toggle, show, sound, changeSound, refresh } =
    ctx;
  if (!state)
    return (
      <section className="aw-panel" role="status">
        {error || <CodeSyncLoader label="Loading achievements" />}{" "}
        {error && (
          <button className="aw-btn" onClick={refresh}>
            Retry
          </button>
        )}
      </section>
    );
  const { earned, catalog, featured, metrics } = state;
  const periods = [
    ...new Set(catalog.filter((b) => b.year).map((b) => String(b.year))),
  ]
    .sort()
    .reverse();
  const inPeriod = (b) =>
    period === "Current"
      ? !b.year || b.year === state.year
      : period === "All badges" ||
        (period === "Lifetime & live" ? !b.year : String(b.year) === period);
  const solver = catalog.find((b) => b.metric === "solved");
  const goal = solver && earned[solver.id] ? solver.nextGoal : solver?.goal;
  const count = Math.max(
    metrics.solved || 0,
    solver && earned[solver.id] ? solver.goal : 0,
  );
  const pool = catalog.filter(inPeriod);
  const owned = pool.filter((b) => earned[b.id]);
  const progress = (b) =>
    Math.max(0, Math.min(b.goal, Math.floor(metrics[b.metric] || 0)));
  const filtered = pool.filter(
    (b) =>
      (group === "All categories" || b.group === group) &&
      (rarity === "All rarities" || b.rarity === rarity) &&
      (status === "All" ||
        (status === "Unlocked"
          ? earned[b.id]
          : status === "Featured"
            ? featured.includes(b.id)
            : !earned[b.id])),
  );
  const sorted = [...filtered].sort(
    (a, b) =>
      Number(Boolean(earned[b.id])) - Number(Boolean(earned[a.id])) ||
      (earned[a.id]
        ? Date.parse(earned[b.id]) - Date.parse(earned[a.id])
        : progress(b) / b.goal - progress(a) / a.goal),
  );
  const visible = expanded ? sorted : sorted.slice(0, 6);
  return (
    <section className="aw-panel">
      <div className="aw-head">
        <div>
          <h2>
            <Trophy size={20} /> Achievements{" "}
            <span>
              {owned.length} / {pool.length}
            </span>
          </h2>
          <p>
            Pin up to three badges. Annual goals restart on 1 January (IST).
          </p>
        </div>
        <div className="aw-actions">
          <button
            type="button"
            className="aw-btn"
            aria-pressed={sound}
            onClick={changeSound}
          >
            {sound ? <Volume2 /> : <VolumeX />} Sound {sound ? "on" : "off"}
          </button>
          <button
            type="button"
            className="aw-btn"
            onClick={refresh}
            aria-label="Refresh achievements"
          >
            <RefreshCw />
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {solver &&
        (period === "Current" ||
          period === "Lifetime & live" ||
          period === "All badges") && (
          <div className="aw-trail">
            <Emblem badge={solver} locked={!earned[solver.id]} />
            <div>
              <small>
                PROBLEMS SOLVED ·{" "}
                {earned[solver.id]
                  ? "LEVEL " + solver.level
                  : "FIRST MILESTONE"}
              </small>
              <strong>
                {earned[solver.id] ? solver.name : "Earn " + solver.name}
              </strong>
            </div>
            <div className="aw-progress">
              <small>
                {count.toLocaleString()}{" "}
                {goal
                  ? " / " + goal.toLocaleString() + " solved"
                  : " solved · Highest level"}
              </small>
              <progress
                value={Math.min(count, goal || solver.goal)}
                max={goal || solver.goal}
                aria-label="Solving milestones"
              />
            </div>
            <strong>
              {goal ? (goal - count).toLocaleString() + " to go" : "Complete"}
            </strong>
          </div>
        )}
      <div className="aw-pins">
        {[0, 1, 2].map((i) => {
          const b = catalog.find((x) => x.id === featured[i]);
          return b ? (
            <div key={b.id}>
              <Emblem badge={b} />
              <div>
                <strong>{b.name}</strong>
                <small>{b.rarity}</small>
              </div>
              <button
                className="aw-icon"
                disabled={saving}
                aria-label={"Unpin " + b.name}
                onClick={() => toggle(b)}
              >
                <PinOff size={16} />
              </button>
            </div>
          ) : (
            <div key={i} className="aw-empty">
              <Pin size={16} /> Available slot
            </div>
          );
        })}
      </div>
      <div className="aw-filters">
        {[
          [
            period,
            (value) => {
              setPeriod(value);
              filter("All");
              select("All categories");
              choose("All rarities");
            },
            ["Current", "Lifetime & live", ...periods, "All badges"],
            "Badge period",
          ],
          [
            status,
            (value) => {
              filter(value);
              if (value === "Featured") setPeriod("All badges");
            },
            ["All", "Unlocked", "Locked", "Featured"],
            "Badge status",
          ],
          [
            group,
            select,
            ["All categories", ...new Set(catalog.map((x) => x.group))],
            "Category",
          ],
          [
            rarity,
            choose,
            ["All rarities", ...new Set(catalog.map((b) => b.rarity))],
            "Rarity",
          ],
        ].map(([value, change, choices, label]) => (
          <select
            key={label}
            aria-label={label}
            value={value}
            onChange={(e) => {
              change(e.target.value);
              expand(true);
            }}
          >
            {choices.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ))}
      </div>
      <div className="aw-grid">
        {visible.map((b) => {
          const has = !!earned[b.id],
            isPin = featured.includes(b.id),
            n = progress(b);
          return (
            <article
              key={b.id}
              style={{ "--hue": hue(b) }}
              className={has ? "aw-owned" : ""}
            >
              <div className="aw-line">
                <Emblem badge={b} locked={!has} />
                <div>
                  <small>
                    {b.rarity} ·{" "}
                    {b.year
                      ? "Annual"
                      : b.group === "Leaderboard"
                        ? "Live"
                        : b.group}
                  </small>
                  <h3>{b.name}</h3>
                </div>
              </div>
              <p>{b.description}</p>
              {has ? (
                <>
                  <small>Recorded {dateOf(earned[b.id])}</small>
                  <div className="aw-actions">
                    <button
                      className="aw-btn"
                      onClick={() => show({ badge: b, celebrate: false })}
                    >
                      <Share2 /> Share card
                    </button>
                    <button
                      className="aw-btn"
                      aria-pressed={isPin}
                      disabled={saving}
                      onClick={() => toggle(b)}
                    >
                      {isPin ? <Check /> : <Pin />}
                      {isPin ? "Pinned" : "Pin"}
                    </button>
                    <button
                      className="aw-btn"
                      title="Replay celebration"
                      aria-label={"Replay celebration for " + b.name}
                      onClick={() => show({ badge: b, celebrate: true })}
                    >
                      <Play />
                    </button>
                  </div>
                </>
              ) : (
                <div className="aw-progress">
                  <small>
                    <Lock size={12} />{" "}
                    {b.goal === 1
                      ? "Live ranking"
                      : n.toLocaleString() + " / " + b.goal.toLocaleString()}
                  </small>
                  {b.goal > 1 && (
                    <progress value={n} max={b.goal} aria-label={b.name} />
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {!visible.length && <p>No badges match these filters.</p>}
      {sorted.length > 6 && (
        <button className="aw-btn aw-expand" onClick={() => expand(!expanded)}>
          {expanded ? <ChevronUp /> : <ChevronDown />}
          {expanded ? "Show fewer" : "View all " + sorted.length + " badges"}
        </button>
      )}
    </section>
  );
}
function AwardDialog({ badge, celebrate, date, name, close, more }) {
  const ref = useRef(null),
    [sharing, share] = useState(!celebrate),
    [image, url] = useState(""),
    [error, fail] = useState(false);
  const caption =
    "I unlocked “" +
    badge.name +
    "” on CodeSync! " +
    accomplishment(badge) +
    "." +
    " #CodeSync #DSA";
  useEffect(() => {
    const el = ref.current,
      prev = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!sharing) return;
    let disposed = false,
      src;
    makeCard(
      { ...badge, description: accomplishment(badge) },
      name,
      date,
      hue(badge),
      ref.current.querySelector(".aw-emblem svg"),
    )
      .then((blob) => {
        if (!disposed) {
          src = URL.createObjectURL(blob);
          url(src);
        }
      })
      .catch(() => {
        if (!disposed) fail(true);
      });
    return () => {
      disposed = true;
      if (src) URL.revokeObjectURL(src);
    };
  }, [sharing, badge, name, date]);
  const large = ["Mythic", "Legendary", "Exclusive"].includes(badge.rarity);
  return (
    <dialog
      className={"aw-dialog" + (large ? " aw-grand" : "")}
      ref={ref}
      style={{ "--hue": hue(badge) }}
      aria-labelledby="aw-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <button className="aw-x" aria-label="Close achievement" onClick={close}>
        <X size={19} />
      </button>
      {celebrate && !sharing && (
        <div className="aw-burst" aria-hidden="true">
          {Array.from({ length: large ? 64 : 32 }, (_, i) => (
            <i
              key={i}
              style={{
                "--x": Math.cos(i * 2.4) * (70 + (i % 9) * 28) + "px",
                "--y": Math.sin(i * 2.4) * (115 + (i % 7) * 28) + "px",
                "--delay": (i % 9) * 33 + "ms",
                "--angle": i * 31 + "deg",
              }}
            />
          ))}
        </div>
      )}
      <div className="aw-label">
        {sharing ? "Share achievement" : "Achievement unlocked"}
      </div>
      <div className={"aw-stage" + (sharing ? " aw-small" : "")}>
        <Emblem badge={badge} />
      </div>
      <small>
        {badge.rarity} · {badge.group}
      </small>
      <h2 id="aw-title">{badge.name}</h2>
      {!sharing ? (
        <>
          <p>{accomplishment(badge)}</p>
          <button className="aw-primary" onClick={() => share(true)}>
            <Share2 size={17} /> Share on LinkedIn
          </button>
          <button className="aw-secondary" onClick={close}>
            {more ? "Next achievement" : "Keep coding"}
            <ArrowRight size={16} />
          </button>
        </>
      ) : (
        <>
          {image ? (
            <img
              src={image}
              alt={badge.name + " achievement card for " + name}
            />
          ) : (
            <p role="status">
              {error
                ? "Image export unavailable. You can still copy your caption."
                : "Preparing your card…"}
            </p>
          )}
          <p>Download the PNG, then attach it to a new LinkedIn post.</p>
          {image && (
            <a
              className="aw-primary"
              href={image}
              download={"CodeSync-" + badge.id + ".png"}
            >
              <Download size={16} /> Download card
            </a>
          )}
          <div className="aw-actions">
            <button
              className="aw-secondary"
              onClick={() => copyText(caption, "Caption copied.")}
            >
              <Copy size={15} /> Copy caption
            </button>
            <a
              className="aw-secondary"
              href="https://www.linkedin.com/feed/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Share2 size={15} /> Open LinkedIn
            </a>
          </div>
        </>
      )}
    </dialog>
  );
}

export function useRewindAwards() {
  const context = useContext(Context);
  return { state: context?.state, error: context?.error };
}
export { Emblem as RewindBadge };

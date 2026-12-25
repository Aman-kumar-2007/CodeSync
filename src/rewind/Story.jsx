import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  X,
  Flame,
  Dna,
  RotateCcw,
  Rewind,
  CodeXml,
} from "lucide-react";
import { Count } from "../motion/Motion";
import { summarize } from "./data";
import "./story.css";
import Poster from "./Poster";
import { dna, topBadges } from "./dna";
import { useRewindAwards, RewindBadge } from "../achievements/Achievements";
import { supabase } from "../lib/supabase";

function Bars({ values, labels }) {
  return (
    <div className="rw-bars">
      {values.map((n, i) => (
        <div key={i} title={String(n)}>
          <b
            style={{
              height: Math.max(1, (100 * n) / Math.max(...values)) + "%",
              animationDelay: i * 45 + "ms",
            }}
          />
          {labels[i]}
        </div>
      ))}
    </div>
  );
}
function Heat({ data }) {
  const max = Math.max(...data.days);
  return (
    <div className="rw-heat">
      {data.days.map((n, i) => (
        <i
          key={i}
          style={{ opacity: n ? 0.36 + 0.64 * Math.sqrt(n / max) : 0.095 }}
        />
      ))}
    </div>
  );
}
export default function Story({ profile, year, close }) {
  const d = useMemo(() => summarize(profile, year), [profile, year]);
  const traits = useMemo(() => dna(d), [d]);
  const { state, error } = useRewindAwards();
  const badges = useMemo(() => topBadges(state, year), [state, year]);
  const awardStatus = error
    ? "Badges unavailable"
    : state
      ? `No badges earned in ${year}`
      : "Waiting for badges…";
  const [rank, setRank] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    async function readRank() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token || session.user.id !== profile.userId) return;
      const response = await fetch(
        (
          import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com"
        ).replace(/\/$/, "") + "/api/leaderboard?rankOnly=1",
        {
          headers: { Authorization: "Bearer " + session.access_token },
          signal: controller.signal,
          cache: "no-store",
        },
      );
      if (response.ok) {
        const result = await response.json();
        if (!controller.signal.aborted && result.success)
          setRank(result.currentUserRank);
      }
    }
    readRank().catch(() => {});
    return () => controller.abort();
  }, [profile.userId]);
  const [index, setIndex] = useState(0);
  const dialog = useRef(),
    touch = useRef(),
    wheel = useRef(0);
  useEffect(() => {
    dialog.current?.scrollTo(0, 0);
  }, [index]);
  const [broken, setBroken] = useState(false);
  const pages = [
    [
      "Your year in code",
      year,
      "Look how far you came, " + d.name.split(" ")[0] + ".",
      <div className="rw-orbit">
        <div>
          {d.avatar && !broken ? (
            <img src={d.avatar} alt="" onError={() => setBroken(true)} />
          ) : (
            <CodeXml size="50%" />
          )}
        </div>
      </div>,
    ],
    [
      "Days you showed up",
      d.active,
      d.weekday + " was a favourite day to code.",
      <Bars values={d.week} labels="MTWTFSS" />,
    ],
    [
      "Your longest streak",
      d.best,
      d.best === 1
        ? "One active day at a time."
        : "Days in a row with synced activity.",
      <div className="rw-fire">
        <Flame size="80%" fill="currentColor" strokeWidth={1} />
      </div>,
    ],
    [
      "Your most active platform",
      d.places[0]?.[0],
      "By activity recorded on CodeSync.",
      <div className="rw-list">
        {d.places.map(([name, n], i) => (
          <div key={name} style={{ animationDelay: i * 100 + "ms" }}>
            <span>
              {name}
              <small>
                {name === "GitHub" ? "Contributions" : "Recorded activity"}
              </small>
            </span>
            <strong>{n.toLocaleString()}</strong>
          </div>
        ))}
      </div>,
    ],
    [
      "Your busiest month",
      d.month,
      "Your biggest day was " +
        d.peakDate +
        " with " +
        d.peak +
        " recorded activities.",
      <Bars values={d.months} labels="JFMAMJJASOND" />,
    ],
    ...(d.github
      ? [
          [
            "GitHub contributions",
            d.github,
            "Your contributions across the year.",
            <Heat data={{ days: d.gitDays }} />,
          ],
        ]
      : []),
    [
      "Your coding DNA",
      traits.code,
      "Four traits based on your synced activity.",
      <div className="rw-genes">
        {traits.traits.map(([name, detail], i) => (
          <div key={name} style={{ animationDelay: i * 90 + "ms" }}>
            <b>{name[0]}</b>
            <span>
              {name}
              <small>{detail}</small>
            </span>
          </div>
        ))}
      </div>,
    ],
    [
      "Your coding personality",
      traits.type,
      traits.text,
      <div className="rw-orbit rw-persona">
        <div>
          <Dna size="55%" strokeWidth={1.35} />
        </div>
      </div>,
    ],
    [
      "Your top badges",
      badges.length ? String(badges.length) : "Collection",
      badges.length
        ? "Your pinned badges come first, followed by your rarest unlocks."
        : awardStatus,
      <div className="rw-awards">
        {badges.map((b, i) => (
          <div key={b.id} style={{ animationDelay: i * 120 + "ms" }}>
            <RewindBadge badge={b} />
            <strong>{b.name}</strong>
            <small>{b.rarity}</small>
          </div>
        ))}
      </div>,
    ],
    ["My " + year + " in code", null, d.name, null],
  ];
  const last = pages.length - 1;
  const pos = Math.min(index, last);
  const [label, value, desc, art] = pages[pos];
  const go = (delta) => setIndex(Math.max(0, Math.min(last, pos + delta)));
  useEffect(() => {
    const el = dialog.current,
      prev = document.body.style.overflow;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = prev;
    };
  }, []);
  useEffect(() => {
    function navigate(event) {
      if (!dialog.current?.open) return;
      if (pos === 0 || pos === last) return;
      event.stopPropagation();
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        setIndex((i) => Math.max(0, Math.min(last, i + delta)));
      }
    }
    window.addEventListener("keydown", navigate, true);
    return () => window.removeEventListener("keydown", navigate, true);
  }, [last,pos]);
  return createPortal(
    <dialog
      ref={dialog}
      className="rw"
      aria-label={"CodeSync Rewind " + year}
      data-slide={pos}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onTouchStart={(e) => (touch.current = e.touches[0])}
      onTouchEnd={(e) => {
        const t = touch.current,
          u = e.changedTouches[0];
        if (
          pos > 0 && pos < last && t &&
          Math.abs(t.clientX - u.clientX) >
            Math.max(48, Math.abs(t.clientY - u.clientY))
        )
          go(t.clientX > u.clientX ? 1 : -1);
      }}
      onWheel={(e) => {
        if (
          pos === 0 || pos === last || !d.active ||
          dialog.current.scrollHeight > dialog.current.clientHeight + 2
        )
          return;
        const n = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(n) > 22 && Date.now() - wheel.current > 850) {
          wheel.current = Date.now();
          go(Math.sign(n));
        }
      }}
    >
      <div className="rw-top">
        <strong>
          <Rewind size={19} />
          CodeSync <span>Rewind {year}</span>
        </strong>
        <button onClick={close} aria-label="Close rewind">
          <X />
        </button>
      </div>
      {!d.active ? (
        <div className="rw-empty">
          <h2>Rewind {year}</h2>
          <p>
            {profile.activity
              ? "No synced activity for this year yet. Connect a platform or sync from your dashboard."
              : "Waiting for your activity…"}
          </p>
          <button onClick={close}>Back to CodeSync</button>
        </div>
      ) : (
        <>
          <div
            className={pos === last ? "rw-stage rw-summary" : "rw-stage"}
            key={pos}
            aria-live="polite"
          >
            {pos === last ? (
              <Poster
                d={d}
                profile={profile}
                dna={traits}
                badges={badges}
                rank={rank}
                awardStatus={awardStatus}
                replay={() => setIndex(0)}
              />
            ) : (
              <>
                <div className="rw-copy">
                  <h2>{label}</h2>
                  <div
                    className={
                      "rw-big " + (typeof value === "string" ? "rw-word" : "")
                    }
                  >
                    {pos === 0 ? year : <Count value={value} />}
                  </div>
                  <p>{desc}</p>
                  {pos === 0 && (
                    <div className="rw-launch">
                      <button className="rw-primary" onClick={() => go(1)}>
                        Start rewind <ArrowRight size={18} />
                      </button>
                      <button onClick={() => setIndex(last)}>
                        View full recap
                      </button>
                    </div>
                  )}
                </div>
                <div className="rw-art">{art}</div>
              </>
            )}
          </div>
          {pos > 0 && <div className="rw-nav">
            <button
              aria-label="Previous slide"
              disabled={!pos}
              onClick={() => go(-1)}
            >
              <ArrowLeft />
            </button>
            <div>
              {pages.map(([title], i) => (
                <button
                  aria-label={title}
                  key={title}
                  aria-current={i === pos ? "step" : undefined}
                  onClick={() => setIndex(i)}
                >
                  <i style={{ opacity: i <= pos ? 1 : 0.2 }} />
                </button>
              ))}
            </div>
            <button
              aria-label={pos === last ? "Replay rewind" : "Next slide"}
              onClick={() => go(pos === last ? -last : 1)}
            >
              {pos === last ? <RotateCcw /> : <ArrowRight />}
            </button>
          </div>}
        </>
      )}
    </dialog>,
    document.body,
  );
}

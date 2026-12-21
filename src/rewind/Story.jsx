import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  X,
  Flame,
  Download,
  RotateCcw,
  Rewind,
  CodeXml,
} from "lucide-react";
import { Count } from "../motion/Motion";
import { summarize } from "./data";
import "./story.css";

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
function shareCard(d) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 960;
  const ctx = canvas.getContext("2d");
  const rect = (x, y, w, h, color, r = 16) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  const write = (v, x, y, size, color = "#201742", width = 1050) => {
    ctx.font = "bold " + size + "px system-ui";
    ctx.fillStyle = color;
    ctx.fillText(v, x, y, width);
  };
  rect(0, 0, 1200, 960, "#f2efff", 0);
  write("CodeSync   /   REWIND " + d.year, 64, 90, 30, "#6245ca");
  write(d.name, 64, 195, 72);
  const max = Math.max(...d.days);
  d.days.forEach((n, i) => {
    ctx.globalAlpha = n ? 0.36 + 0.64 * Math.sqrt(n / max) : 0.09;
    rect(66 + 20 * Math.floor(i / 7), 264 + (i % 7) * 20, 16, 16, "#6245ca", 4);
  });
  ctx.globalAlpha = 1;
  const items = summary(d);
  items.forEach(([label, v], i) => {
    const x = 64 + (i % 2) * 544,
      y = 465 + Math.floor(i / 2) * 184;
    rect(x, y, 524, 164, ["#d7f6e9", "#ffdeca", "#ffedb8", "#e3dcff"][i]);
    write(label, x + 32, y + 50, 24);
    write(String(v), x + 32, y + 124, 54, "#201742", 455);
  });
  write(
    "Based on synced activity  /  " +
      new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
    64,
    902,
    24,
  );
  const a = document.createElement("a");
  a.download = "CodeSync-Rewind-" + d.year + ".png";
  a.href = canvas.toDataURL();
  a.click();
}
const summary = (d) => [
  ["Active days", d.active],
  ["Longest streak", d.best + "d"],
  ["Peak month", d.month],
  ["Top platform", d.places[0][0]],
];
export default function Story({ profile, year, close }) {
  const d = useMemo(() => summarize(profile, year), [profile, year]);
  const [index, setIndex] = useState(0);
  const dialog = useRef(),
    touch = useRef(),
    wheel = useRef(0);
  const [broken, setBroken] = useState(false);
  const pages = [
    [
      "#ffeadb",
      "#ba4309",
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
      "#d6f8ee",
      "#007967",
      "Days you showed up",
      d.active,
      d.weekday + " was a favourite day to code.",
      <Bars values={d.week} labels="MTWTFSS" />,
    ],
    [
      "#ffe2d9",
      "#c83919",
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
      "#eee6ff",
      "#6942bf",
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
      "#ffe3ec",
      "#ad275c",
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
            "#dbf3ff",
            "#006194",
            "GitHub contributions",
            d.github,
            "Your contributions across the year.",
            <Heat data={{ days: d.gitDays }} />,
          ],
        ]
      : []),
    ["#f2efff", "#6245ca", "My " + year + " in code", null, d.name, null],
  ];
  const last = pages.length - 1;
  const pos = Math.min(index, last);
  const [bg, ink, label, value, desc, art] = pages[pos];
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
      event.stopPropagation();
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        setIndex(i => Math.max(0, Math.min(last, i + delta)));
      }
    }
    window.addEventListener("keydown", navigate, true);
    return () => window.removeEventListener("keydown", navigate, true);
  }, [last]);
  return createPortal(
    <dialog
      ref={dialog}
      className="rw"
      aria-label={"CodeSync Rewind " + year}
      style={{ "--rw-bg": bg, "--rw-ink": ink }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onTouchStart={(e) => (touch.current = e.touches[0])}
      onTouchEnd={(e) => {
        const t = touch.current,
          u = e.changedTouches[0];
        if (
          t &&
          Math.abs(t.clientX - u.clientX) >
            Math.max(48, Math.abs(t.clientY - u.clientY))
        )
          go(t.clientX > u.clientX ? 1 : -1);
      }}
      onWheel={(e) => {
        if (
          !d.active ||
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
          <div className="rw-stage" key={pos} aria-live="polite">
            {pos === last ? (
              <div className="rw-final">
                <h2>{label}</h2>
                <p>{desc}</p>
                <Heat data={d} />
                <div className="rw-metrics">
                  {summary(d).map(([k, v]) => (
                    <div key={k}>
                      {k}
                      <strong>{v}</strong>
                    </div>
                  ))}
                </div>
                <div className="rw-actions">
                  <button className="rw-primary" onClick={() => shareCard(d)}>
                    <Download size={17} />
                    Save PNG
                  </button>
                  <button onClick={() => setIndex(0)}>
                    <RotateCcw size={16} />
                    Replay
                  </button>
                </div>
              </div>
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
                    <button className="rw-primary" onClick={() => go(1)}>
                      Start rewind <ArrowRight size={18} />
                    </button>
                  )}
                </div>
                <div className="rw-art">{art}</div>
              </>
            )}
          </div>
          <div className="rw-nav">
            <button
              aria-label="Previous slide"
              disabled={!pos}
              onClick={() => go(-1)}
            >
              <ArrowLeft />
            </button>
            <div>
              {pages.map(([, , title], i) => (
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
          </div>
        </>
      )}
    </dialog>,
    document.body,
  );
}

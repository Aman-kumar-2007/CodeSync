import { useEffect, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { RewindBadge } from "../achievements/Achievements";
const load = (src) =>
  new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    const finish = (v) => {
      clearTimeout(timer);
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), 3500);
    img.crossOrigin = "anonymous";
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
function draw(canvas, d, p, dna, badges, rank, assets, mobile, awardStatus) {
  const [logo, photo, ...icons] = assets;
  const w = mobile ? 720 : 1440,
    h = mobile ? 1760 : 926;
  canvas.width = w * 1.5;
  canvas.height = h * 1.5;
  const ctx = canvas.getContext("2d");
  ctx.scale(1.5, 1.5);
  const css = getComputedStyle(document.documentElement);
  const read = (k) => css.getPropertyValue("--" + k).trim();
  const bg = read("background"),
    fg = read("foreground"),
    card = read("card"),
    accent = read("primary"),
    border = read("border");
  function box(x, y, width, height, color = card, r = 24, outline = true) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, r);
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  function text(v, x, y, size, max, color = fg, weight = 700, align = "left") {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = weight + " " + size + "px Inter,system-ui,sans-serif";
    ctx.fillText(String(v), x, y, max);
  }
  function tag(v, x, y, max = 590) {
    ctx.globalAlpha = 0.78;
    text(v.toUpperCase(), x, y, 18, max, fg, 700);
    ctx.globalAlpha = 1;
  }
  function gradient(x, y, X, Y, c1, c2) {
    const g = ctx.createLinearGradient(x, y, X, Y);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    return g;
  }
  function dot(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  box(0, 0, w, h, bg, 0, false);
  if (logo) ctx.drawImage(logo, 28, 23, 56, 56);
  text("CodeSync", logo ? 91 : 36, 62, 32, 190);
  text("REWIND   /   " + d.year, w - 36, 61, 25, 300, fg, 800, "right");
  function block(x, y, fn) {
    ctx.save();
    ctx.translate(x, y);
    fn();
    ctx.restore();
  }
  block(32, 100, () => {
    box(
      0,
      0,
      656,
      358,
      gradient(0, 0, 640, 350, "#171339", "#383199"),
      26,
      false,
    );
    ctx.globalAlpha = 0.45;
    box(
      0,
      0,
      656,
      358,
      gradient(0, 0, 645, 340, "transparent", accent),
      26,
      false,
    );
    ctx.globalAlpha = 1;
    for (let i = 0; i < 32; i++) {
      const x = 414 + i * 7,
        t = i * 0.26,
        a = 186 + Math.sin(t) * 74,
        b = 186 - Math.sin(t) * 74;
      ctx.globalAlpha = 0.22;
      box(x, Math.min(a, b), 2, Math.abs(a - b), "#fff", 1, false);
      ctx.globalAlpha = 0.9;
      dot(x, a, 4, "#8cfff1");
      dot(x, b, 4, "#c4b9ff");
    }
    ctx.globalAlpha = 1;
    dot(65, 66, 35, "#ffffff26");
    if (photo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(65, 66, 33, 0, 7);
      ctx.clip();
      const m = Math.min(photo.width, photo.height);
      ctx.drawImage(
        photo,
        (photo.width - m) / 2,
        (photo.height - m) / 2,
        m,
        m,
        32,
        33,
        66,
        66,
      );
      ctx.restore();
    } else text(d.name[0], 65, 77, 30, 52, "white", 800, "center");
    text(d.name, 118, 63, 29, 460, "white");
    text(
      p.username ? "@" + p.username : "CodeSync",
      118,
      91,
      19,
      460,
      "#dedaff",
      500,
    );
    text("CODING DNA    /    " + dna.code, 32, 155, 20, 385, "#adfff2");
    text(dna.type, 30, 216, 48, 367, "white", 850);
    dna.traits.forEach(([v], i) =>
      text(
        v,
        32 + (i % 2) * 186,
        274 + Math.floor(i / 2) * 40,
        22,
        170,
        "#efeefe",
        600,
      ),
    );
  });
  block(mobile ? 32 : 704, mobile ? 476 : 100, () => {
    box(0, 0, mobile ? 656 : 704, 358);
    tag("Activity  /  " + d.year, 28, 44);
    const items = [
      ["Active days", d.active],
      ["Best streak", d.best + "d"],
      ["Power day", d.weekday.slice(0, 3)],
    ];
    items.forEach(([k, v], i) => {
      let x = 28 + i * 206;
      text(v, x, 115, 53, 194);
      text(k, x, 145, 20, 194, fg, 500);
    });
    const pad = (new Date(Date.UTC(d.year, 0, 1)).getUTCDay() + 6) % 7;
    const step = (mobile ? 600 : 646) / Math.ceil((pad + d.days.length) / 7);
    const max = Math.max(...d.days);
    d.days.forEach((v, i) => {
      const j = i + pad;
      ctx.globalAlpha = v ? 0.32 + 0.68 * Math.sqrt(v / max) : 0.1;
      box(
        28 + Math.floor(j / 7) * step,
        175 + (j % 7) * 15,
        step - 2,
        12,
        accent,
        3,
        false,
      );
    });
    ctx.globalAlpha = 1;
    text(
      "Peak  ·  " + d.peakDate + "  /  " + d.peak + " activities",
      28,
      324,
      21,
      365,
    );
    text("Top · " + d.places[0][0], w === 720 ? 626 : 673, 324, 21, 198, fg, 650, "right");
  });
  block(32, mobile ? 852 : 476, () => {
    box(0, 0, 656, 330);
    tag("Platform activity  /  " + d.year, 28, 44);
    d.places.forEach(([k, n], i) => {
      let y = 92 + 58 * i;
      text(k, 28, y, 23, 216);
      text(n.toLocaleString(), 624, y, 24, 120, fg, 750, "right");
      box(246, y - 15, 245, 12, border, 8, false);
      box(
        246,
        y - 15,
        Math.max(5, (245 * n) / d.places[0][1]),
        12,
        [accent, "#18b69a", "#e79a37", "#569cff"][i],
        8,
        false,
      );
    });
    text("Coding activity and GitHub contributions", 28, 306, 18, 590, fg, 450);
  });
  block(mobile ? 32 : 704, mobile ? 1200 : 476, () => {
    const width = mobile ? 656 : 704;
    box(0, 0, width, 330);
    tag("CodeSync  /  Current profile", 28, 44);
    const stats = [
      ["Solved", p.solved],
      ["Contests", p.contests],
      ["Score", p.score],
      ["Global rank", rank ? "#" + rank : "—"],
    ];
    stats.forEach(([k, v], i) => {
      const x = 28 + (i * (width - 48)) / 4;
      text(v ?? "—", x, 102, 34, 138);
      text(k, x, 133, 18, 146, fg, 500);
    });
    box(24, 155, width - 48, 2, border, 1, false);
    tag("Top badges", 28, 191);
    if (!badges.length) text(awardStatus, 28, 263, 22, 605, fg, 550);
    badges.forEach((b, i) => {
      const x = 28 + (i * (width - 48)) / 3;
      dot(x + 29, 246, 29, "#24203f");
      if (icons[i]) ctx.drawImage(icons[i], x + 12, 229, 34, 34);
      else text(b.name[0], x + 29, 254, 23, 34, "white", 800, "center");
      text(b.rarity, x + 70, 253, 18, 114);
      text(b.name, x, 304, 19, (width - 48) / 3 - 12);
    });
  });
  block(32, mobile ? 1548 : 828, () => {
    tag("Peak month  /  " + d.month, 0, 34);
    const x = mobile ? 0 : 595,
      y = mobile ? 127 : 48,
      step = mobile ? 55 : 65;
    d.months.forEach((n, i) => {
      box(
        x + i * step,
        y - (42 * n) / Math.max(...d.months),
        step - 9,
        Math.max(3, (42 * n) / Math.max(...d.months)),
        accent,
        5,
        false,
      );
      text("JFMAMJJASOND"[i], x + i * step + 10, y + 24, 16, 35);
    });
    text(
      "Based on synced history  ·  " +
        new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
      0,
      63,
      17,
      555,
      fg,
      500,
    );
  });
}
export default function Poster({
  d,
  profile,
  dna,
  badges,
  rank,
  awardStatus,
  replay,
}) {
  const canvas = useRef(),
    source = useRef();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setReady(false);
    const svgs = Array.from(source.current.querySelectorAll("svg"), (el) => {
      const svg = el.cloneNode(true);
      svg.removeAttribute("class");
      svg.removeAttribute("xmlns");
      svg.setAttribute("stroke", "white");
      return (
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(svg))
      );
    });
    const mobile = window.matchMedia("(max-width: 720px)");
    let assets = [];
    function paint() {
      if (live)
        draw(
          canvas.current,
          d,
          profile,
          dna,
          badges,
          rank,
          assets,
          mobile.matches,
          awardStatus,
        );
    }
    paint();
    Promise.all(["/codesync-logo.png", d.avatar, ...svgs].map(load)).then(
      (images) => {
        if (live) {
          assets = images;
          paint();
          setReady(true);
        }
      },
    );
    mobile.addEventListener("change", paint);
    return () => {
      live = false;
      mobile.removeEventListener("change", paint);
    };
  }, [d, profile, dna, badges, rank, awardStatus]);
  function save() {
    try {
      const a = document.createElement("a");
      a.download = "CodeSync-Rewind-" + d.year + ".png";
      a.href = canvas.current.toDataURL();
      a.click();
    } catch {
      setFailed(true);
    }
  }
  return (
    <div className="rw-poster">
      <div hidden ref={source}>
        {badges.map((b) => (
          <RewindBadge key={b.id} badge={b} />
        ))}
      </div>
      <canvas
        ref={canvas}
        role="img"
        aria-label={[
          d.name,
          d.year,
          dna.type,
          dna.code,
          ...dna.traits.flat(),
          d.active + " active days",
          d.best + " day streak",
          d.weekday,
          d.month,
          d.peakDate,
          ...d.places.flat(),
          ...badges.map((b) => b.name),
          "Solved " + profile.solved,
          "Contests " + profile.contests,
          "Score " + profile.score,
          "Rank " + (rank || "unavailable"),
        ].join(", ")}
      />
      <div className="rw-actions">
        <button className="rw-primary" onClick={save} disabled={!ready}>
          <Download size={17} />
          Save PNG
        </button>
        <button onClick={replay}>
          <RotateCcw size={16} />
          Replay
        </button>
      </div>
      {failed && (
        <p role="alert">Image export unavailable. Try saving a screenshot.</p>
      )}
    </div>
  );
}

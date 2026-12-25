import { useLayoutEffect, useRef, useState } from "react";
import { Download, RotateCcw, Sun, Moon, RectangleHorizontal, RectangleVertical, ExternalLink } from "lucide-react";
import { RewindBadge } from "../achievements/Achievements";
import { drawPoster, posterSizes, badgeColors } from "./posterArt";
import "./story.css";

const load = (src) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const img = new Image();
  const finish = (v) => { clearTimeout(timer); resolve(v); };
  const timer = setTimeout(() => finish(null), 3500);
  img.crossOrigin = "anonymous";
  img.onload = () => finish(img);
  img.onerror = () => finish(null);
  img.src = src;
});
const waitForFont = () => new Promise((resolve) => {
  const timer = setTimeout(resolve, 3500);
  Promise.all([600, 700].map(weight => document.fonts?.load(weight+" 32px Quicksand")))
    .catch(() => {}).finally(() => { clearTimeout(timer); resolve(); });
});

export default function Poster({ d, profile, dna, badges, rank, awardStatus, replay }) {
  const canvas = useRef(), source = useRef();
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  const [layout, setLayout] = useState(() => window.matchMedia("(max-width: 760px)").matches ? "portrait" : "landscape");
  const [readyKey, setReadyKey] = useState(null);
  const [failed, setFailed] = useState(false);
  const [photoFallback, setPhotoFallback] = useState(false);
  const key = theme + ":" + layout;
  const ready = readyKey === key;
  useLayoutEffect(() => {
    let live = true;
    setReadyKey(null);
    setFailed(false);
    const svgs = Array.from(source.current.querySelectorAll("svg"), (el,i) => {
      const svg = el.cloneNode(true);
      svg.removeAttribute("class");
      svg.setAttribute("xmlns","http://www.w3.org/2000/svg");
      svg.setAttribute("stroke", badgeColors[badges[i]?.rarity] || badgeColors.Rare);
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    });
    function paint(images) {
      drawPoster(canvas.current, d, profile, dna, badges, rank, images, awardStatus, layout, theme);
    }
    paint([]);
    Promise.all([Promise.all(["/codesync-logo.png",d.avatar,...svgs].map(load)),waitForFont()]).then(([images]) => {
      if (!live) return;
      paint(images);
      setPhotoFallback(Boolean(d.avatar && !images[1]));
      setReadyKey(key);
    }).catch(() => { if(live) setFailed(true); });
    return () => { live = false; };
  }, [d, profile, dna, badges, rank, awardStatus, layout, theme, key]);
  function save() {
    if(!ready) return;
    try {
      const a = document.createElement("a");
      a.download = "CodeSync-Rewind-" + d.year + "-" + layout + "-" + theme + ".png";
      a.href = canvas.current.toDataURL("image/png");
      a.click();
      setFailed(false);
    } catch { setFailed(true); }
  }
  const [w,h] = posterSizes[layout];
  return (
    <div className={"rw-poster rw-poster--"+layout}>
      <div hidden ref={source}>{badges.map(b => <RewindBadge key={b.id} badge={b}/>)}</div>
      <div className="rw-export-toolbar">
        <div className="rw-export-group" role="group" aria-label="Image theme">
          <button aria-pressed={theme==="light"} onClick={()=>setTheme("light")}><Sun size={16}/> Light</button>
          <button aria-pressed={theme==="dark"} onClick={()=>setTheme("dark")}><Moon size={16}/> Dark</button>
        </div>
        <div className="rw-export-group" role="group" aria-label="Image format">
          <button aria-pressed={layout==="landscape"} onClick={()=>setLayout("landscape")}><RectangleHorizontal size={18}/> Landscape</button>
          <button aria-pressed={layout==="portrait"} onClick={()=>setLayout("portrait")}><RectangleVertical size={18}/> Portrait</button>
        </div>
        <span className="rw-export-size">{w*2} × {h*2} PNG</span>
      </div>
      <canvas ref={canvas} role="img" aria-label={[
        d.name,d.year,dna.type,dna.code,...dna.traits.flat(),d.active+" active days",
        d.best+" day streak",d.weekday,d.month,d.peakDate,d.peak+" peak activities",
        ...d.places.flat(),...badges.map(b=>b.name),
        "Current profile: solved "+(profile.solved??"unavailable"),"Contests "+(profile.contests??"unavailable"),
        "Score "+(profile.score??"unavailable"),"Rank "+(rank||"unavailable"),
      ].join(", ")}/>
      <div className="rw-actions">
        <button className="rw-primary" onClick={save} disabled={!ready}><Download size={17}/> Save PNG</button>
        <a className="rw-share" href="https://www.linkedin.com/feed/" target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Share on LinkedIn</a>
        <button onClick={replay}><RotateCcw size={16}/> Replay</button>
      </div>
      <p className="rw-export-note">Save your PNG, then open LinkedIn, start a post and attach the image yourself.</p>
      {!ready && !failed && <p className="rw-export-note" role="status">Preparing image…</p>}
      {photoFallback && ready && <p className="rw-export-note">Profile photo could not be loaded for export; initials are used instead.</p>}
      {failed && <p role="alert" className="rw-export-note">Image export unavailable. Try switching format or saving a screenshot.</p>}
    </div>
  );
}

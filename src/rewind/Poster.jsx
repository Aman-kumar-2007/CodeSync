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
// One share-ready composition on every screen: 2160 × 2700 PNG.
const badgeColors={Common:"#a7b7d1",Rare:"#60b6ff",Epic:"#b18aff",Legendary:"#ffcc55",Mythic:"#ff647e",Exclusive:"#35e4bb"};
const platformColors={LeetCode:"#fbbf24",Codeforces:"#60a5fa",GeeksforGeeks:"#34d399",GitHub:"#c4b5fd"};
function draw(canvas,d,p,dna,badges,rank,assets,awardStatus) {
  const [logo,photo,...icons]=assets;
  const w=1080,h=1350;
  canvas.width=w*2;canvas.height=h*2;
  const ctx=canvas.getContext("2d");ctx.scale(2,2);
  const fg="#f5f7ff",muted="#aebbd9",accent="#a7a1ff";
  function gradient(x,y,X,Y,a,b){const g=ctx.createLinearGradient(x,y,X,Y);g.addColorStop(0,a);g.addColorStop(1,b);return g}
  function box(x,y,W,H,fill="#172340",r=20,stroke){ctx.beginPath();ctx.roundRect(x,y,W,H,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}}
  function text(v,x,y,size,max=1000,color=fg,weight=700,align="left"){
    ctx.fillStyle=color;ctx.textAlign=align;ctx.font=weight+" "+size+"px Quicksand, system-ui, sans-serif";ctx.fillText(String(v??"—"),x,y,max)
  }
  const label=(v,x,y,max=1000)=>text(v,x,y,17,max,muted,700);
  const fmt=v=>v==null?"—":Number(v).toLocaleString("en-IN",{maximumFractionDigits:1});
  const circle=(x,y,r,fill)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()};
  function hex(x,y,r,c){
    ctx.beginPath();for(let i=0;i<6;i++){const a=(Math.PI/3)*i-Math.PI/2;const X=x+Math.cos(a)*r,Y=y+Math.sin(a)*r;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y)}ctx.closePath();ctx.fillStyle=c+"22";ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=2;ctx.stroke();
  }
  box(0,0,w,h,gradient(0,0,w,h,"#111937","#0a1024"),0);
  const glow=ctx.createRadialGradient(920,60,20,920,60,650);glow.addColorStop(0,"#5a43b96b");glow.addColorStop(1,"#5a43b900");box(0,0,w,650,glow,0);
  if(logo)ctx.drawImage(logo,40,31,54,54);
  text("CodeSync",logo?105:42,67,32,330,fg,700);
  text("REWIND",1038,50,21,220,"#c2bbff",700,"right");text(d.year,1038,91,40,200,fg,800,"right");
  // Hero: real name, optional photo, and coding DNA.
  box(40,112,1000,224,gradient(40,112,1040,336,"#342568","#202e65"),28,"#8175e575");
  circle(111,184,43,"#ffffff22");
  if(photo){ctx.save();ctx.beginPath();ctx.arc(111,184,42,0,Math.PI*2);ctx.clip();const m=Math.min(photo.width,photo.height);ctx.drawImage(photo,(photo.width-m)/2,(photo.height-m)/2,m,m,69,142,84,84);ctx.restore()}
  else text(d.name[0],111,199,37,68,fg,800,"center");
  text(d.name,171,176,32,555);text(p.username?"@"+p.username:"CodeSync",171,207,20,550,"#d7d5ff",600);
  label("CODING DNA  /  "+dna.code,68,260,740);
  text(dna.type,68,302,43,720,fg,800);
  // DNA motif is decorative; text stays unobstructed.
  for(let i=0;i<26;i++){const x=796+i*7.7,t=i*.29,a=236+Math.sin(t)*52,b=236-Math.sin(t)*52;ctx.strokeStyle="#ffffff25";ctx.beginPath();ctx.moveTo(x,a);ctx.lineTo(x,b);ctx.stroke();circle(x,a,3.4,"#64f4db");circle(x,b,3.4,"#b5a7ff")}
  // Actual yearly activity.
  label("YOUR YEAR IN ACTIVITY",42,371);
  const metrics=[["Active days",d.active,"#6ee7d2"],["Best streak",d.best+"d","#fbbf7e"],["Power day",d.weekday.slice(0,3),"#b7aaff"]];
  metrics.forEach(([k,v,c],i)=>{const x=40+i*338;box(x,389,324,113,"#182440",18,"#304164");text(v,x+23,448,45,270,c,800);label(k,x+24,478,282)});
  box(40,517,1000,190,"#172340",20,"#304164");
  label("ACTIVITY CALENDAR  /  "+d.year,64,547);
  const pad=(new Date(Date.UTC(d.year,0,1)).getUTCDay()+6)%7,cols=Math.ceil((pad+d.days.length)/7),step=948/cols,max=Math.max(1,...d.days);
  d.days.forEach((v,i)=>{const j=i+pad;ctx.globalAlpha=v ? .35+.65*Math.sqrt(v/max) : .15;box(65+Math.floor(j/7)*step,564+j%7*15,step-3,12,v?"#65e9cb":"#8da4da",3);ctx.globalAlpha=1});
  text("Peak day · "+d.peakDate+" / "+d.peak+" activities",65,687,19,560,fg,650);
  text("Top · "+(d.places[0]?.[0]||"—"),1015,687,19,340,"#93f2dc",700,"right");
  // Two compact columns with actual platform and current profile figures.
  box(40,722,494,227,"#172340",20,"#304164");
  label("PLATFORM ACTIVITY",62,754);
  d.places.slice(0,4).forEach(([k,n],i)=>{const y=786+i*36;const c=platformColors[k]||accent;text(k,62,y,18,173,fg,700);text(fmt(n),510,y,19,96,fg,700,"right");box(235,y-11,156,7,"#354360",4);box(235,y-11,156*n/Math.max(1,d.places[0][1]),7,c,4)});
  label("Recorded activity / contributions",62,933,450);
  box(546,722,494,227,"#172340",20,"#304164");
  label("CURRENT CODESYNC PROFILE",568,754);
  [["Solved",fmt(p.solved)],["Contests",fmt(p.contests)],["Score",fmt(p.score)],["Global rank",rank?"#"+rank:"—"]].forEach(([k,v],i)=>{
    const x=568+(i%2)*230,y=798+Math.floor(i/2)*76;text(v,x,y,32,220,i===3?"#c2b5ff":fg,800);label(k,x,y+25,215);
  });
  label("TOP ACHIEVEMENTS",42,983);
  if(!badges.length){box(40,1000,1000,122,"#172340",20,"#304164");text(awardStatus,65,1070,24,950,muted,650)}
  badges.slice(0,3).forEach((b,i)=>{
    const x=40+i*338,c=badgeColors[b.rarity]||badgeColors.Rare;
    box(x,1000,324,122,gradient(x,1000,x+324,1122,c+"20","#172340"),18,c+"80");
    hex(x+55,1057,34,c);
    if(icons[i])ctx.drawImage(icons[i],x+36,1038,38,38);else text(b.name[0],x+55,1065,25,42,c,800,"center");
    text(b.rarity,x+103,1044,18,205,c,750);text(b.name,x+103,1077,23,204,fg,750);
  });
  box(40,1137,1000,145,"#172340",20,"#304164");
  label("PEAK MONTH",64,1169);text(d.month,64,1207,31,230,fg,800);
  const peak=Math.max(1,...d.months);d.months.forEach((n,i)=>{const x=333+i*56,H=57*n/peak;box(x,1234-H,42,Math.max(2,H),n===peak?"#a794ff":"#5668b4",5);text("JFMAMJJASOND"[i],x+21,1256,15,35,muted,700,"center")});
  text(dna.traits.map(([v])=>v).join("  ·  "),64,1260,15,255,muted,600);
  text("Based on synced history · "+new Date().toLocaleDateString("en-GB",{timeZone:"Asia/Kolkata"}),42,1320,17,706,muted,600);
  text("codesync",1038,1320,19,180,"#c2bbff",700,"right");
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
    const svgs = Array.from(source.current.querySelectorAll("svg"), (el,i) => {
      const svg = el.cloneNode(true);
      svg.removeAttribute("class");
      svg.setAttribute("xmlns","http://www.w3.org/2000/svg");
      svg.setAttribute("stroke", badgeColors[badges[i]?.rarity]||badgeColors.Rare);
      return (
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(svg))
      );
    });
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
          awardStatus,
        );
    }
    paint();
    Promise.all([Promise.all(["/codesync-logo.png", d.avatar, ...svgs].map(load)), document.fonts?.ready]).then(
      ([images]) => {
        if (live) {
          assets = images;
          paint();
          setReady(true);
        }
      },
    );
    return () => {
      live = false;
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

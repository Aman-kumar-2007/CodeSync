// Canvas is both the preview and export source, so the PNG cannot diverge
// from the selected layout. All figures are provided by the existing Rewind.
export const posterSizes = {
  landscape: [1440, 980],
  portrait: [1080, 1350],
};
export const badgeColors = {
  Common: "#a7b7d1", Rare: "#60b6ff", Epic: "#b18aff",
  Legendary: "#ffcc55", Mythic: "#ff647e", Exclusive: "#35e4bb",
};
const platforms = {
  LeetCode: "#e79a16", Codeforces: "#4e87d8",
  GeeksforGeeks: "#249b61", GitHub: "#a78bfa",
};

export function drawPoster(canvas, d, p, dna, badges, rank, assets, awardStatus, layout, theme) {
  const [logo, photo, ...icons] = assets;
  const [w, h] = posterSizes[layout];
  const portrait = layout === "portrait", dark = theme === "dark";
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const ink = dark ? "#f7f7ff" : "#172139";
  const muted = dark ? "#c2cce2" : "#46536a";
  const panel = dark ? "#222c45" : "#ffffff";
  const lavender = dark ? "#35305b" : "#eae5ff";
  const mint = dark ? "#173d3a" : "#dff7ee";
  const blue = dark ? "#243957" : "#e3efff";
  const peach = dark ? "#4b3041" : "#ffe7e5";
  const gold = dark ? "#453a2a" : "#fff1cf";
  const accent = dark ? "#c3b6ff" : "#5943c6";
  const green = dark ? "#75e8b2" : "#087a56";
  const gutter = 16, m = 36, full = w - 2*m;
  const fmt = (v) => v == null || !Number.isFinite(Number(v)) ? "—" :
    Number(v).toLocaleString("en-IN", {maximumFractionDigits: 1});
  function grad(x,y,X,Y,a,b) {
    const g=ctx.createLinearGradient(x,y,X,Y); g.addColorStop(0,a); g.addColorStop(1,b); return g;
  }
  function box(x,y,W,H,fill,r=24) {
    if(W<=0||H<=0)return;
    ctx.beginPath();ctx.roundRect(x,y,W,H,r);ctx.fillStyle=fill;ctx.fill();
  }
  function circle(x,y,r,fill) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  }
  function text(v,x,y,size,max,color=ink,weight=700,align="left",min=14) {
    let s=String(v??"—");
    ctx.textAlign=align;ctx.fillStyle=color;
    const font = n => ctx.font=weight+" "+n+"px Quicksand, system-ui, sans-serif";
    font(size);
    while(ctx.measureText(s).width>max && size>min) font(--size);
    if(ctx.measureText(s).width>max) {
      const chars=Array.from(s);
      while(chars.length && ctx.measureText(chars.join("")+"…").width>max) chars.pop();
      s=chars.join("")+"…";
    }
    ctx.fillText(s,x,y);
  }
  const label=(v,x,y,max=500,color=muted)=>text(v,x,y,18,max,color,700);
  function line(x,y,X,Y,color,width=2) {
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";ctx.stroke();
  }
  function cropPhoto(x,y,r) {
    circle(x,y,r+4,"#ffffff70");
    if(photo){
      ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();
      const s=Math.min(photo.naturalWidth,photo.naturalHeight);
      ctx.drawImage(photo,(photo.naturalWidth-s)/2,(photo.naturalHeight-s)/2,s,s,x-r,y-r,r*2,r*2);ctx.restore();
    } else {
      circle(x,y,r,"#ffffff25");text((d.name||"C")[0].toUpperCase(),x,y+14,43,r*1.5,"#fff",700,"center");
    }
  }
  // Small, locally drawn platform marks; no external image calls or tracking.
  function platformMark(name,x,y) {
    const c=platforms[name]||accent;
    box(x,y,38,38,dark?"#172138":"#f3f5fa",10);
    ctx.save();ctx.translate(x+19,y+19);ctx.lineJoin="round";ctx.lineCap="round";
    if(name==="Codeforces"){
      box(-12,-1,7,13,"#f6c344",1);box(-3,-12,7,24,"#4b84c5",1);box(6,-6,7,18,"#e34e57",1);
    } else if(name==="LeetCode"){
      ctx.beginPath();ctx.moveTo(3,-12);ctx.lineTo(-9,0);ctx.quadraticCurveTo(-12,4,-7,9);ctx.quadraticCurveTo(-2,14,3,9);ctx.lineTo(7,5);
      ctx.strokeStyle="#e79a16";ctx.lineWidth=4;ctx.stroke();line(-3,0,12,0,dark?"#fff":"#263044",4);
    } else if(name==="GeeksforGeeks"){
      ctx.strokeStyle=c;ctx.lineWidth=3.6;
      ctx.beginPath();ctx.arc(-6,0,8,0.6,Math.PI*1.8);ctx.stroke();
      ctx.beginPath();ctx.arc(6,0,8,Math.PI*1.2,Math.PI*2.4);ctx.stroke();line(-13,0,13,0,c,3);
    } else if(name==="GitHub"){
      ctx.scale(1.12,1.12);ctx.translate(-12,-12);
      ctx.fillStyle=dark?"#f5f5ff":"#24292f";
      ctx.fill(new Path2D("M12 .75C5.79.75.75 5.79.75 12c0 4.97 3.23 9.18 7.69 10.67.56.1.77-.24.77-.54v-2.04c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.73 1.16 1.73 1.16 1 1.72 2.62 1.22 3.26.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.56 0-1.23.44-2.23 1.16-3.02-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.16a10.7 10.7 0 0 1 5.64 0c2.15-1.46 3.09-1.16 3.09-1.16.61 1.55.23 2.7.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.32-2.63 5.27-5.14 5.55.4.35.76 1.03.76 2.08v3.05c0 .3.2.65.77.54A11.25 11.25 0 0 0 23.25 12C23.25 5.79 18.21.75 12 .75Z"));
    } else text(name[0],0,8,21,24,c,700,"center");
    ctx.restore();
  }
  // Background and CodeSync masthead.
  box(0,0,w,h,grad(0,0,w,h,dark?"#11172b":"#f6f3ff",dark?"#1b2340":"#f4fbfb"),0);
  if(logo)ctx.drawImage(logo,m,33,48,48);
  text("CodeSync",logo?m+58:m,67,32,250,ink);
  text("MY YEAR IN CODE",m,92,16,290,muted);
  text("REWIND "+d.year,w-m,73, portrait?42:48,portrait?510:650,accent,700,"right");

  function hero(x,y,W,H) {
    box(x,y,W,H,grad(x,y,x+W,y+H,"#30216f","#5d47c8"),28);
    // Original helix and radiant dots, clipped to the tile.
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,W,H,28);ctx.clip();
    const wide=W>650, start=x+W-(wide?252:145), length=wide?220:117;
    for(let i=0;i<25;i++){
      const X=start+i*length/24, a=y+H*.52+Math.sin(i*.34)*H*.19,b=y+H*.52-Math.sin(i*.34)*H*.19;
      line(X,a,X,b,"#ffffff30",1.5);circle(X,a,3.8,"#b9bcff");circle(X,b,3.8,"#70f8dc");
    }
    circle(x+W-16,y+12,64,"#ffffff0d");
    ctx.restore();
    const room=W-(wide?270:154);
    cropPhoto(x+64,y+63,39);
    text(d.name,x+116,y+58,wide?34:28,room-120,"#fff",700,"left",20);
    text(p.username?"@"+p.username:"CodeSync",x+116,y+84,19,room-120,"#e0dbff",600,"left",16);
    label("CODING DNA",x+24,y+125,room-26,"#bdf9e8");
    text(dna.type,x+24,y+171,wide?52:38,room-24,"#fff",700, "left",24);
    const traits=dna.traits.map(([t])=>t);
    if(wide) text(traits.join("  ·  "),x+24,y+H-24,22,room-22,"#e7e3ff",600);
    else {
      text(traits.slice(0,2).join("  ·  "),x+24,y+H-50,20,room-24,"#e7e3ff",600);
      text(traits.slice(2).join("  ·  "),x+24,y+H-24,20,room-24,"#e7e3ff",600);
    }
  }
  function activity(x,y,W,H) {
    box(x,y,W,H,mint);
    label("ACTIVITY / "+d.year,x+24,y+31,W-48,green);
    const col=(W-48)/3;
    [["Active days",fmt(d.active)],["Best streak",fmt(d.best)+"d"],["Power day",d.active?d.weekday:"—"]].forEach(([k,v],i)=>{
      const X=x+24+col*i;
      text(v,X,y+85,i===2?35:47,col-14,ink,700);
      label(k,X,y+109,col-14);
    });
    const pad=(new Date(Date.UTC(d.year,0,1)).getUTCDay()+6)%7;
    const cols=Math.ceil((pad+d.days.length)/7), step=(W-48)/cols, max=Math.max(1,...d.days);
    const cell=Math.min(13,step-2), top=y+120;
    d.days.forEach((v,i)=>{
      const j=i+pad;
      ctx.globalAlpha=v?.35+.65*Math.sqrt(v/max):.13;
      box(x+24+Math.floor(j/7)*step,top+j%7*13,cell,10,v?green:muted,3);
      ctx.globalAlpha=1;
    });
    text(d.active?"Peak day · "+d.peakDate+" / "+fmt(d.peak)+" activities":"No recorded activity",x+24,y+H-14,18,W-48,muted,700);
  }
  function snapshot(y, H) {
    label("CURRENT CODESYNC PROFILE  /  SNAPSHOT",m,y-12,full);
    const W=(full-3*gutter)/4;
    [["CodeSync score",fmt(p.score),lavender],["Problems solved",fmt(p.solved),blue],["Contests",fmt(p.contests),peach],["Global rank",rank?"#"+fmt(rank):"—",gold]].forEach(([k,v,c],i)=>{
      const x=m+i*(W+gutter);box(x,y,W,H,c);
      text(v,x+21,y+H*.56,portrait?42:48,W-42,ink,700);
      label(k,x+21,y+H-22,W-42);
    });
  }
  function platformTile(x,y,W,H) {
    box(x,y,W,H,panel);
    label("PLATFORM ACTIVITY / "+d.year,x+23,y+30,W-46);
    const rows=d.places.slice(0,4);
    if(!rows.length)text("No recorded platform activity",x+23,y+85,23,W-46);
    const rowH=Math.min(42,(H-75)/Math.max(1,rows.length));
    rows.forEach(([k,n],i)=>{
      const Y=y+44+i*rowH;
      platformMark(k,x+22,Y);
      const barStart=x+W*.50, barW=W*.24;
      text(k,x+70,Y+17,21,W*.5-78,ink,700);
      text(k==="GitHub"?"Contributions":"Activities",x+70,Y+34,14,W*.5-78,muted,600);
      box(barStart,Y+15,barW,8,dark?"#404a65":"#e5e9f2",4);
      box(barStart,Y+15,barW*n/Math.max(1,rows[0][1]),8,platforms[k]||accent,4);
      text(fmt(n),x+W-22,Y+26,23,W*.23-8,ink,700,"right");
    });
    label("Recorded activity, not unique solves",x+23,y+H-13,W-46);
  }
  function monthTile(x,y,W,H) {
    box(x,y,W,H,lavender);
    label("PEAK MONTH / "+d.year,x+23,y+30,W-46,accent);
    text(d.active?d.month:"—",x+23,y+73,37,W-46,ink,700);
    const max=Math.max(1,...d.months), step=(W-48)/12, bottom=y+H-37;
    d.months.forEach((n,i)=>{
      const X=x+24+i*step, barH=Math.max(3,(H-122)*n/max);
      box(X,bottom-barH,step-6,barH,n>0&&n===max?accent:(dark?"#7569b0":"#b7a8f7"),5);
      text("JFMAMJJASOND"[i],X+(step-6)/2,bottom+21,14,step-4,muted,700,"center");
    });
  }
  function hex(x,y,r,fill) {
    ctx.beginPath();
    for(let i=0;i<6;i++){const a=i*Math.PI/3-Math.PI/2, X=x+Math.cos(a)*r,Y=y+Math.sin(a)*r;i?ctx.lineTo(X,Y):ctx.moveTo(X,Y);}
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  }
  function awardTile(x,y,W,H) {
    box(x,y,W,H,panel);
    label("TOP ACHIEVEMENTS / "+d.year,x+23,y+30,W-46);
    if(!badges.length) {
      text(awardStatus,x+24,y+H*.63,27,W-48,muted,600);return;
    }
    const count=Math.min(3,badges.length), cell=(W-48-12*(count-1))/count;
    badges.slice(0,count).forEach((b,i)=>{
      const X=x+24+i*(cell+12), Y=y+44, height=H-56;
      const c=badgeColors[b.rarity]||badgeColors.Rare;
      box(X,Y,cell,height,grad(X,Y,X+cell,Y+height,dark?c+"38":c+"40",dark?"#273149":"#f8f9fe"),16);
      const horizontal=!portrait,r=horizontal?32:47, cx=horizontal?X+55:X+cell/2, cy=horizontal?Y+height/2:Y+55;
      circle(cx,cy,r+5,c+"38");
      hex(cx,cy,r,grad(cx-r,cy-r,cx+r,cy+r,"#fff",c));
      hex(cx,cy,r-5,grad(cx-r,cy-r,cx+r,cy+r,c,"#25284b"));
      hex(cx,cy,r-11,"#22233e");
      if(icons[i])ctx.drawImage(icons[i],cx-r*.54,cy-r*.54,r*1.08,r*1.08);
      else text((b.name||"A")[0],cx,cy+10,30,r,c,700,"center");
      if(horizontal) {
        text(b.rarity,X+105,cy-7,18,cell-118,muted,700);
        text(b.name,X+105,cy+22,25,cell-118,ink,700,"left",18);
      } else {
        text(b.rarity,cx,Y+height-44,18,cell-16,muted,700,"center");
        text(b.name,cx,Y+height-15,24,cell-16,ink,700,"center",18);
      }
    });
  }
  if(portrait){
    hero(m,112,full,228);
    activity(m,354,full,252);
    snapshot(642,116);
    platformTile(m,772,548,248);
    monthTile(m+548+gutter,772,full-548-gutter,248);
    awardTile(m,1034,full,246);
  } else {
    hero(m,112,530,260);
    activity(m+530+gutter,112,full-530-gutter,260);
    snapshot(408,120);
    platformTile(m,542,full*.55-gutter/2,244);
    monthTile(m+full*.55+gutter/2,542,full*.45-gutter/2,244);
    awardTile(m,800,full,130);
  }
  text("Based on synced history · "+new Date().toLocaleDateString("en-GB",{timeZone:"Asia/Kolkata"}),m,h-18,17,full*.75,muted,600);
  text("CodeSync",w-m,h-18,20,180,accent,700,"right");
}

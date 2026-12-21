// Local image composition keeps profile data and artwork inside the browser.
const load = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
export async function makeCard(badge, name, date, color, svg) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 627;
  const ctx = canvas.getContext("2d");
  if (!ctx || !svg) throw Error("Image export unavailable.");
  const clone = svg.cloneNode(true);
  clone.removeAttribute("xmlns"); // XMLSerializer supplies the SVG namespace.
  clone.setAttribute("stroke", color);
  clone.setAttribute("width", "180");
  clone.setAttribute("height", "180");
  clone.removeAttribute("class");
  const [logo, icon] = await Promise.all([
    load("/codesync-logo.png").catch(() => null),
    load(
      "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(clone)),
    ),
  ]);
  ctx.fillStyle = "#0a0d18";
  ctx.fillRect(0, 0, 1200, 627);
  const glow = ctx.createRadialGradient(957, 295, 30, 957, 295, 500);
  glow.addColorStop(0, color + "54");
  glow.addColorStop(1, color + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1200, 627);
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = color + (i % 4 ? "41" : "aa");
    ctx.fillRect(
      700 + ((i * 83) % 496),
      (i * i * 17) % 620,
      2 + (i % 3),
      2 + (i % 3),
    );
  }
  function text(line, x, y, size, shade, max = 670, weight = 700) {
    ctx.fillStyle = shade;
    ctx.font = weight + " " + size + "px Inter, sans-serif";
    while (ctx.measureText(line).width > max && size > 20)
      ctx.font = weight + " " + --size + "px Inter, sans-serif";
    ctx.fillText(line, x, y, max);
  }
  if (logo) ctx.drawImage(logo, 59, 41, 66, 66);
  text("CodeSync", logo ? 137 : 68, 87, 34, "#f3f5fc");
  text("A C H I E V E M E N T   U N L O C K E D", 68, 205, 19, color);
  text(badge.name, 64, 288, 66, "#ffffff");
  text(name, 68, 353, 34, "#dee4f6");
  text(badge.description, 68, 410, 25, "#c1c9db", 675, 500);
  ctx.fillStyle = "#ffffff28";
  ctx.fillRect(68, 514, 1064, 1);
  text("Recorded " + date, 68, 570, 22, "#c1c9db", 630, 500);
  text(badge.rarity.toUpperCase(), 832, 570, 22, color, 290);
  function shield(r, fill, stroke, width) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      ctx.lineTo(942 + Math.cos(a) * r, 290 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  shield(190, "#0e1222", color, 5);
  shield(174, color + "19", color + "aa", 2);
  ctx.drawImage(icon, 860, 208, 164, 164);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Export failed."))),
      "image/png",
    ),
  );
}

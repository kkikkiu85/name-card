/** 캔버스 합성. 글자는 사진 모델이 아니라 이 파일에서만 그립니다. */

const GOLD = [255, 224, 148];

export const CANVAS_W = 1080;
export const CANVAS_H = 1350;
const SIDE = 96;

const FONT_FILES = {
  NanumGothicEB: "assets/fonts/NanumGothic-ExtraBold.woff2",
  NanumGothicB: "assets/fonts/NanumGothic-Bold.woff2",
  NanumBarunGothicR: "assets/fonts/NanumBarunGothic-Regular.woff2",
  NanumBarunGothicB: "assets/fonts/NanumBarunGothic-Bold.woff2",
  GowunDodum: "assets/fonts/GowunDodum-Regular.woff2",
  NanumBrush: "assets/fonts/NanumBrushScript-Regular.woff2",
  EastSeaDokdo: "assets/fonts/EastSeaDokdo-Regular.woff2",
};

const FAMILY_CSS = {
  nanum: { R: "NanumGothicB", B: "NanumGothicB", EB: "NanumGothicEB" },
  barun: { L: "NanumBarunGothicR", R: "NanumBarunGothicR", B: "NanumBarunGothicB" },
  dodum: { R: "GowunDodum" },
  brush: { R: "NanumBrush" },
  dokdo: { R: "EastSeaDokdo" },
};

const HORIZONTAL = {
  "top-center": ["top", "center"],
  "top-left": ["top", "left"],
  "mid-center": ["mid", "center"],
  "mid-left": ["mid", "left"],
  "lower-center": ["lower", "center"],
  "lower-left": ["lower", "left"],
  "bottom-center": ["bottom", "center"],
  "bottom-left": ["bottom", "left"],
  "bottom-right": ["bottom", "right"],
};

const ROTATE = new Set("…~—-–ㅡ()[]{}「」『』<>〈〉《》");
const PUNCT_TR = new Set(",.、。，．");

const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

let fontsReady = null;
const bgCache = new Map();

export function cssFont(family, weight, size) {
  const name = FAMILY_CSS[family]?.[weight] || FAMILY_CSS[family]?.R;
  return `${size}px "${name}"`;
}

export function seoulDateChip(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const month = Number(get("month"));
  const day = Number(get("day"));
  const wdMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const wd = wdMap[get("weekday")] ?? 0;
  return `${month}월 ${day}일 ${WEEKDAYS[wd]}`;
}

function fontFacesReady() {
  return [...document.fonts].some((f) => f.family === "NanumGothicEB" && f.status === "loaded");
}

export async function loadFonts() {
  if (fontsReady) return fontsReady;
  fontsReady = (async () => {
    await Promise.all(
      Object.entries(FONT_FILES).map(async ([family, url]) => {
        const already = [...document.fonts].find((f) => f.family === family && f.status === "loaded");
        if (already) return;
        const face = new FontFace(family, `url(${url})`, { display: "block" });
        const loaded = await face.load();
        document.fonts.add(loaded);
      })
    );
    await document.fonts.ready;
  })();
  return fontsReady;
}

/**
 * 지금 그릴 글자(이름·고친 멘트)의 글리프까지 폰트에 올려 둡니다.
 * 일부 브라우저(카카오 인앱 등)는 파일을 받아도, 그 글자로 load 하지 않으면
 * 캔버스가 시스템 기본 글꼴로 떨어집니다.
 */
export async function ensureFontsForText(text) {
  await loadFonts();
  const sample = `${String(text || "")} 한글가나다김순자뼈달빅똑순이엇지간아침되세요`;
  const families = Object.keys(FONT_FILES);
  await Promise.all(
    families.map((family) =>
      document.fonts.load(`120px "${family}"`, sample).catch(() => null)
    )
  );
  // 한 번 더: 실제로 쓸 크기에서도 준비됐는지 확인
  await Promise.all(
    families.map((family) =>
      document.fonts.load(`52px "${family}"`, sample).catch(() => null)
    )
  );
  return fontFacesReady();
}

export function loadImage(src) {
  if (bgCache.has(src)) return Promise.resolve(bgCache.get(src));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      bgCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error(`배경을 불러오지 못했습니다: ${src}`));
    img.src = src;
  });
}

function rgb(arr, a = 1) {
  return `rgba(${arr[0]}, ${arr[1]}, ${arr[2]}, ${a})`;
}

function measure(ctx, text, font) {
  ctx.save();
  ctx.font = font;
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}

function fitSize(ctx, family, weight, lines, start, maxW, minSize = 44) {
  for (let s = start; s >= minSize; s -= 2) {
    const f = cssFont(family, weight, s);
    const widest = Math.max(...lines.map((l) => measure(ctx, l, f)), 0);
    if (widest <= maxW) return s;
  }
  return minSize;
}

/** 가로 여러 줄을 그림자/헤일로와 함께 오프스크린에 그립니다. */
function renderLines(lines, fontSpec, size, fill, align = "left", gap = 1.3, shadow = 6, halo = false, accents = null, stroke = 0, offsets = null) {
  const canvasProbe = document.createElement("canvas");
  const probe = canvasProbe.getContext("2d");
  const font = `${size}px "${fontSpec}"`;
  probe.font = font;
  const widths = lines.map((s) => probe.measureText(s).width);
  offsets = offsets || lines.map(() => 0);
  const tw = Math.max(0, ...widths.map((w, i) => w + (offsets[i] || 0)));
  const th = lines.length ? size * gap * (lines.length - 1) + size : 0;
  const pad = shadow * 4 + 10 + stroke;
  const W = Math.ceil(tw + pad * 2);
  const H = Math.ceil(th + pad * 2 + 8);
  const base = document.createElement("canvas");
  const sh = document.createElement("canvas");
  base.width = sh.width = W;
  base.height = sh.height = H;
  const d = base.getContext("2d");
  const sd = sh.getContext("2d");
  d.font = sd.font = font;
  d.textBaseline = sd.textBaseline = "top";
  d.textAlign = sd.textAlign = "left";

  for (let i = 0; i < lines.length; i++) {
    const s = lines[i];
    const lw = widths[i];
    let lx = pad + (offsets[i] || 0);
    if (align === "right") lx = pad + tw - lw;
    else if (align === "center") lx = pad + (tw - lw) / 2 + (offsets[i] || 0);
    const ly = pad + i * size * gap;
    const col = (accents && accents[s]) || fill;
    if (halo) {
      sd.strokeStyle = "rgba(255,255,255,0.92)";
      sd.fillStyle = "rgba(255,255,255,0.92)";
      sd.lineWidth = stroke + 3;
      sd.lineJoin = "round";
      if (stroke + 2 > 0) sd.strokeText(s, lx, ly);
      sd.fillText(s, lx, ly);
    } else {
      sd.fillStyle = "rgba(0,0,0,0.65)";
      sd.fillText(s, lx + 2, ly + 4);
    }
    d.fillStyle = rgb(col);
    if (stroke > 0) {
      d.strokeStyle = rgb(col);
      d.lineWidth = stroke;
      d.lineJoin = "round";
      d.strokeText(s, lx, ly);
    }
    d.fillText(s, lx, ly);
  }

  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const o = out.getContext("2d");
  o.filter = `blur(${shadow}px)`;
  o.drawImage(sh, 0, 0);
  o.filter = "none";
  o.drawImage(base, 0, 0);
  return { canvas: out, pad, width: tw, height: th, widths };
}

function vcolHeight(col, size, step) {
  let h = 0;
  for (const ch of col) {
    h += step * size * (ch === " " ? 0.5 : PUNCT_TR.has(ch) ? 0.6 : 1);
  }
  return h;
}

function fitVstep(cols, size, step, maxH) {
  let s = step;
  while (s > 1.0 && Math.max(...cols.map((c) => vcolHeight(c, size, s))) > maxH) {
    s -= 0.02;
  }
  return s;
}

function drawVGlyph(ctx, ch, cx, y, font, size, step, color, stroke, shadowPass, halo) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let fill, sw, ox = 0, oy = 0;
  if (shadowPass) {
    fill = halo ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.65)";
    sw = halo ? stroke + 2 : stroke;
    if (!halo) { ox = 2; oy = 4; }
  } else {
    fill = rgb(color);
    sw = stroke;
  }
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  ctx.lineJoin = "round";

  if (ROTATE.has(ch)) {
    const tmp = document.createElement("canvas");
    const ts = Math.ceil(size * 2);
    tmp.width = tmp.height = ts;
    const t = tmp.getContext("2d");
    t.font = font;
    t.fillStyle = fill;
    t.strokeStyle = fill;
    t.lineJoin = "round";
    t.textAlign = "center";
    t.textBaseline = "middle";
    if (sw > 0) { t.lineWidth = sw; t.strokeText(ch, ts / 2, ts / 2); }
    t.fillText(ch, ts / 2, ts / 2);
    ctx.translate(cx + ox, y + (size * step) / 2 + oy);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(tmp, -ts / 2, -ts / 2);
    ctx.restore();
    return;
  }

  const m = ctx.measureText(ch);
  const gw = m.width;
  const ascent = m.actualBoundingBoxAscent || size * 0.8;
  const descent = m.actualBoundingBoxDescent || size * 0.2;
  const gh = ascent + descent;
  let x, yy;
  if (PUNCT_TR.has(ch)) {
    x = cx + size * 0.30 - gw / 2 + ox;
    yy = y - size * 0.18 + (size - gh) * 0.2 + oy;
  } else {
    x = cx - gw / 2 + ox;
    yy = y + (size * step - gh) / 2 - size * 0.02 + oy;
  }
  if (sw > 0) { ctx.lineWidth = sw; ctx.strokeText(ch, x, yy); }
  ctx.fillText(ch, x, yy);
  ctx.restore();
}

function renderVertical(cols, fontSpec, size, fill, step = 1.12, colGap = 1.25, shadow = 6, halo = false, accents = null, stroke = 0) {
  const font = `${size}px "${fontSpec}"`;
  const cw = size * colGap;
  const tw = cw * cols.length;
  const th = cols.length ? Math.max(...cols.map((c) => vcolHeight(c, size, step))) : 0;
  const pad = shadow * 4 + 12 + stroke;
  const W = Math.ceil(tw + pad * 2);
  const H = Math.ceil(th + pad * 2 + size);
  const base = document.createElement("canvas");
  const sh = document.createElement("canvas");
  base.width = sh.width = W;
  base.height = sh.height = H;
  const d = base.getContext("2d");
  const sd = sh.getContext("2d");

  for (let ci = 0; ci < cols.length; ci++) {
    const col = cols[ci];
    const cx = pad + tw - cw * ci - cw / 2; // rightmost column first
    let y = pad;
    const color = (accents && accents[col]) || fill;
    for (const ch of col) {
      const adv = step * size * (ch === " " ? 0.5 : PUNCT_TR.has(ch) ? 0.6 : 1);
      if (ch === " ") { y += adv; continue; }
      drawVGlyph(sd, ch, cx, y, font, size, step, color, stroke, true, halo);
      drawVGlyph(d, ch, cx, y, font, size, step, color, stroke, false, halo);
      y += adv;
    }
  }

  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const o = out.getContext("2d");
  o.filter = `blur(${shadow}px)`;
  o.drawImage(sh, 0, 0);
  o.filter = "none";
  o.drawImage(base, 0, 0);
  return { canvas: out, pad, width: tw, height: th };
}

function applyScrim(ctx, bbox, { band = false, alpha = 120, color = [18, 24, 38], pad = 150 } = {}) {
  if (alpha <= 0) return;
  const [x0, y0, x1, y1] = bbox;
  const off = document.createElement("canvas");
  off.width = CANVAS_W;
  off.height = CANVAS_H;
  const o = off.getContext("2d");
  o.fillStyle = rgb(color, 1);
  let blur;
  if (band) {
    o.fillRect(-50, y0 - pad * 0.5, CANVAS_W + 100, y1 - y0 + pad);
    blur = Math.max(40, Math.floor((y1 - y0 + pad) * 0.35));
  } else {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = (x1 - x0) / 2 + pad;
    const ry = (y1 - y0) / 2 + pad;
    o.beginPath();
    o.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    o.fill();
    blur = Math.max(40, Math.floor(Math.min(rx, ry) * 0.45));
  }
  const blurred = document.createElement("canvas");
  blurred.width = CANVAS_W;
  blurred.height = CANVAS_H;
  const b = blurred.getContext("2d");
  b.filter = `blur(${blur}px)`;
  b.drawImage(off, 0, 0);
  ctx.save();
  ctx.globalAlpha = alpha / 255;
  ctx.drawImage(blurred, 0, 0);
  ctx.restore();
}

function fontSpec(family, weight) {
  return FAMILY_CSS[family]?.[weight] || FAMILY_CSS[family]?.R;
}

function layoutElements(card, copy, chip, probe) {
  const lay = card.layout;
  const tone = card.tone || "light";
  const halo = tone === "dark";
  const fill = card.fill || (tone === "light" ? [255, 255, 255] : [44, 40, 38]);
  const titleFill = card.titleFill || fill;
  const subFill = card.subFill || fill;
  const chipFill = card.chipFill || fill;
  const title = (copy.title || []).map((s) => String(s).trim()).filter(Boolean);
  const subs = (copy.sub || []).map((s) => String(s).trim()).filter(Boolean);
  const accents = copy.accents || null;
  const tfam = card.titleFamily || "nanum";
  const twt = card.titleWeight || (tfam === "nanum" ? "EB" : "R");
  const sfam = card.subFamily || "barun";
  const swt = card.subWeight || "R";
  const tStroke = card.titleStroke ?? (tfam === "brush" ? 2 : 0);
  const tGap = tfam === "brush" || tfam === "dokdo" ? 1.18 : 1.28;
  const sGap = 1.42;
  const gapCt = 24;
  const gapTs = 38;
  const els = [];
  const add = (name, img, x, y) => els.push({ name, canvas: img.canvas, x: Math.round(x), y: Math.round(y), pad: img.pad, w: img.width, h: img.height });

  if (lay.startsWith("vertical")) {
    const right = lay === "vertical-right";
    const maxH = CANVAS_H * 0.62;
    let tSize = Math.min(card.titleSize || 112, tfam === "nanum" ? 120 : card.titleSize || 112);
    let sSize = card.subSize || 52;
    const stepT = title.length ? fitVstep(title, tSize, 1.12, maxH) : 1.12;
    const stepS = subs.length ? fitVstep(subs, sSize, 1.12, maxH) : 1.12;
    let tImg = null, sImg = null;
    if (title.length) tImg = renderVertical(title, fontSpec(tfam, twt), tSize, titleFill, stepT, 1.22, 7, halo, accents, tStroke);
    if (subs.length) sImg = renderVertical(subs, fontSpec(sfam, swt), sSize, subFill, stepS, 1.28, 5, halo, accents, 0);
    const gap = card.colGap ?? 56;
    const y0 = Math.round(CANVAS_H * (card.y != null ? Number(card.y) : 0.11));
    const tW = tImg ? tImg.width : 0;
    const sW = sImg ? sImg.width : 0;
    const totalW = tW + (tImg && sImg ? gap : 0) + sW;
    const xEdge = card.x != null
      ? Math.round(CANVAS_W * Number(card.x))
      : (right ? CANVAS_W - SIDE : SIDE + totalW);
    let cur = xEdge;
    const bodyDy = card.bodyDy ?? (tImg && sImg ? 90 : 0);
    if (tImg) {
      add("title", tImg, cur - tW - tImg.pad, y0 - tImg.pad);
      cur -= tW + gap;
    }
    if (sImg) add("sub", sImg, cur - sW - sImg.pad, y0 + bodyDy - sImg.pad);
    const left = xEdge - totalW;
    const bot = y0 + Math.max(tImg ? tImg.height : 0, sImg ? sImg.height + bodyDy : 0);
    let box = [left, y0, xEdge, bot];
    if (chip) {
      const cImg = renderLines([chip], fontSpec("barun", "B"), 42, chipFill, "left", 1.2, 4, halo);
      const cx0 = right ? xEdge - cImg.width : left;
      add("chip", cImg, cx0 - cImg.pad, y0 - cImg.height - 34 - cImg.pad);
      box = [Math.min(box[0], cx0), y0 - cImg.height - 34, Math.max(box[2], cx0 + cImg.width), box[3]];
    }
    return { els, box, scrim: "ellipse" };
  }

  let tSize = card.titleSize || 112;
  let sSize = card.subSize || 52;
  const maxW = lay === "lower-third-left" || HORIZONTAL[lay] ? CANVAS_W * 0.8 : CANVAS_W * 0.72;
  if (title.length) tSize = fitSize(probe, tfam, twt, title, tSize, maxW, 56);
  if (subs.length) sSize = fitSize(probe, sfam, swt, subs, sSize, maxW, 40);

  const items = [];
  if (chip) items.push({ name: "chip", lines: [chip], font: fontSpec("barun", "B"), size: 42, gap: 1.2, shadow: 4, stroke: 0, after: gapCt, fill: chipFill, offsets: null });
  if (title.length) items.push({ name: "title", lines: title, font: fontSpec(tfam, twt), size: tSize, gap: tGap, shadow: 7, stroke: tStroke, after: subs.length ? gapTs : 0, fill: titleFill, offsets: null });
  if (subs.length) items.push({ name: "sub", lines: subs, font: fontSpec(sfam, swt), size: sSize, gap: sGap, shadow: 5, stroke: 0, after: 0, fill: subFill, offsets: null });

  const blockH = () => {
    let h = 0;
    for (const it of items) h += it.size * it.gap * (it.lines.length - 1) + it.size + it.after;
    return h - (items.length ? items[items.length - 1].after : 0);
  };

  const xpos = (align, tw, pad) => {
    if (align === "left") return SIDE - pad;
    if (align === "right") return CANVAS_W - SIDE - tw - pad;
    return CANVAS_W / 2 - tw / 2 - pad;
  };

  const putGroup = (align, yTop) => {
    let cur = yTop;
    let ux0 = 1e9, uy0 = yTop, ux1 = -1e9, uy1 = yTop;
    for (const it of items) {
      const img = renderLines(it.lines, it.font, it.size, it.fill || fill, align, it.gap, it.shadow, halo, accents, it.stroke, it.offsets);
      const x = xpos(align, img.width, img.pad);
      add(it.name, img, x, cur - img.pad);
      ux0 = Math.min(ux0, x + img.pad);
      ux1 = Math.max(ux1, x + img.pad + img.width);
      cur += img.height + it.after;
      uy1 = cur - it.after;
    }
    return [ux0, uy0, ux1, uy1];
  };

  if (HORIZONTAL[lay]) {
    const [vert, align] = HORIZONTAL[lay];
    const bh = blockH();
    let y = { top: 120, mid: (CANVAS_H - bh) / 2 - 40, lower: CANVAS_H * 0.6, bottom: CANVAS_H - bh - 150 }[vert];
    if (vert === "lower") y = Math.min(y, CANVAS_H - bh - 230);
    if (card.y != null) y = Math.round(CANVAS_H * Number(card.y));
    const box = putGroup(align, y);
    return { els, box, scrim: "ellipse" };
  }

  if (lay === "mid-band") {
    const bh = blockH();
    const y = card.y != null ? Math.round(CANVAS_H * Number(card.y)) : (CANVAS_H - bh) / 2;
    const box = putGroup("center", y);
    return { els, box, scrim: "band" };
  }

  if (lay === "lower-third-left") {
    const bh = blockH();
    const y = CANVAS_H - bh - 170;
    const box = putGroup("left", y);
    const rule = document.createElement("canvas");
    rule.width = 160;
    rule.height = 8;
    const rctx = rule.getContext("2d");
    rctx.fillStyle = rgb(GOLD, 0.92);
    rctx.fillRect(0, 2, 160, 4);
    const ry = y - 34;
    els.push({ name: "rule", canvas: rule, x: SIDE, y: ry, pad: 0, w: 160, h: 8 });
    return { els, box: [box[0], Math.min(box[1], ry), box[2], box[3]], scrim: "ellipse" };
  }

  if (lay === "stagger-left" || lay === "stagger-right") {
    const stepX = card.stagger || 90;
    const n = title.length;
    let offs = [];
    for (let i = 0; i < n; i++) offs.push(i * stepX);
    if (lay === "stagger-right") offs = offs.slice().reverse();
    const titleItem = items.find((it) => it.name === "title");
    if (titleItem) titleItem.offsets = offs;
    const bh = blockH();
    const y = card.y != null ? Math.round(CANVAS_H * Number(card.y)) : (CANVAS_H - bh) / 2 - 20;
    const box = putGroup("left", y);
    return { els, box, scrim: "ellipse" };
  }

  throw new Error(`알 수 없는 레이아웃: ${lay}`);
}

function drawCover(ctx, img) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const scale = Math.max(CANVAS_W / iw, CANVAS_H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (CANVAS_W - dw) / 2;
  const dy = (CANVAS_H - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawFooter(ctx, tone) {
  const text = "끼끼네 사랑방";
  ctx.save();
  ctx.font = cssFont("barun", "R", 30);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const x = CANVAS_W / 2;
  const y = CANVAS_H - 56;
  if (tone === "light") {
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = "rgba(255,255,255,0.78)";
  } else {
    ctx.shadowColor = "rgba(255,255,255,0.95)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "rgba(44,40,38,0.8)";
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * 카드를 1080×1350 캔버스에 그립니다.
 * @returns {HTMLCanvasElement}
 */
export async function composeCard(card, { name, recipient, message, chip, canvas } = {}) {
  const dateChip = chip || seoulDateChip();
  const copy = card.copy({ name: name || "", recipient: recipient || "", message: message || "" });
  const drawn = [...(copy.title || []), ...(copy.sub || []), dateChip, "끼끼네 사랑방", name, recipient, message]
    .filter(Boolean)
    .join("");
  await ensureFontsForText(drawn);

  const bg = await loadImage(card.src);
  const out = canvas || document.createElement("canvas");
  out.width = CANVAS_W;
  out.height = CANVAS_H;
  const ctx = out.getContext("2d");
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawCover(ctx, bg);

  const laid = layoutElements(card, copy, dateChip, ctx);

  const scrimColor = card.tone === "dark" ? [255, 252, 248] : [18, 24, 38];
  const scrimAlpha = card.tone === "dark" ? 150 : 120;
  applyScrim(ctx, laid.box, {
    band: laid.scrim === "band",
    alpha: scrimAlpha,
    color: scrimColor,
    pad: laid.scrim === "band" ? 130 : 150,
  });

  for (const el of laid.els) {
    ctx.drawImage(el.canvas, el.x, el.y);
  }
  drawFooter(ctx, card.footerTone || "dark");
  return out;
}

export function exportPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error("PNG를 만들지 못했습니다."));
      else resolve(blob);
    }, "image/png");
  });
}

/** 문자(MMS)용: 긴 변 1280px 이하, 1MB 이하 JPEG. */
export async function exportMms(canvas, { maxSide = 1280, maxBytes = 1024 * 1024 } = {}) {
  const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  const w = Math.round(canvas.width * scale);
  const h = Math.round(canvas.height * scale);
  const tmp = document.createElement("canvas");
  tmp.width = w;
  tmp.height = h;
  const t = tmp.getContext("2d");
  t.fillStyle = "#000";
  t.fillRect(0, 0, w, h);
  t.drawImage(canvas, 0, 0, w, h);

  const qualities = [0.88, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4];
  let blob = null;
  let quality = qualities[0];
  for (quality of qualities) {
    blob = await new Promise((resolve) => tmp.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) break;
  }
  // 그래도 크면 한 번 더 줄입니다.
  if (blob && blob.size > maxBytes) {
    const scale2 = 0.85;
    const t2 = document.createElement("canvas");
    t2.width = Math.round(w * scale2);
    t2.height = Math.round(h * scale2);
    t2.getContext("2d").drawImage(tmp, 0, 0, t2.width, t2.height);
    blob = await new Promise((resolve) => t2.toBlob(resolve, "image/jpeg", 0.7));
    return { blob, width: t2.width, height: t2.height, bytes: blob.size, mime: "image/jpeg" };
  }
  return { blob, width: w, height: h, bytes: blob.size, mime: "image/jpeg" };
}

export function fileName(name, ext = "png") {
  const bare = String(name || "안부").trim().replace(/님$/, "") || "안부";
  const chip = seoulDateChip().replace(/\s+/g, "").replace(/요일$/, "");
  return `안부카드-${bare}-${chip}.${ext}`;
}

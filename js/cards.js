/** 카드 목록은 cards/manifest.json에서 불러옵니다. */

export function honorific(name) {
  const n = String(name || "").trim();
  if (!n) return "";
  return n.endsWith("님") ? n : `${n}님`;
}

export function bareName(name) {
  return String(name || "").trim().replace(/님$/, "");
}

/** 받침이 있으면 '이', 없으면 '가' */
export function iGa(name) {
  const ch = bareName(name).slice(-1);
  if (!ch) return "";
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 === 0 ? "가" : "이";
  }
  return "이";
}

const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

/** YYYY-MM-DD (KST 날짜) → '12월 3일 목요일' */
export function formatKoreanDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || "");
  if (!m) return isoDate || "";
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00+09:00`);
  const week = WEEKDAYS[dt.getUTCDay()];
  return `${Number(m[2])}월 ${Number(m[3])}일 ${week}`;
}

export function slotLabel(slot) {
  if (slot === "07") return "아침";
  if (slot === "20") return "밤";
  return "";
}

export const MESSAGE_MAX = 48;
export const WRAP_VERTICAL = 7;
export const WRAP_HORIZONTAL = 12;

export function charLen(str) {
  return Array.from(String(str || "")).length;
}

/** 줄바꿈을 빼고 센 글자 수(제한에 씁니다). */
export function messageChars(str) {
  return Array.from(String(str || "").replace(/\r/g, "")).filter((ch) => ch !== "\n").length;
}

export function defaultMessage(card) {
  const raw = String(card?.message || "").replace(/\r\n/g, "\n").trim();
  if (raw) return raw;
  const p = card?.phrase?.plain;
  if (p) return [...(p.title || []), ...(p.sub || [])].join("\n");
  return "좋은 하루 되세요";
}

function wrapSegment(line, max) {
  const parts = [];
  const tokens = String(line).split(/( +)/);
  let row = "";
  const push = () => {
    const t = row.replace(/\s+$/g, "").replace(/^\s+/g, "");
    if (t) parts.push(t);
    row = "";
  };
  for (const tok of tokens) {
    if (!tok) continue;
    if (charLen(row + tok) <= max) {
      row += tok;
      continue;
    }
    push();
    if (charLen(tok) <= max) {
      row = tok.replace(/^\s+/, "");
      continue;
    }
    const chars = Array.from(tok.trim());
    for (let i = 0; i < chars.length; i += max) {
      const chunk = chars.slice(i, i + max).join("");
      if (i + max < chars.length) parts.push(chunk);
      else row = chunk;
    }
  }
  push();
  return parts;
}

/** 레이아웃에 맞게 한 줄을 나눕니다. */
export function wrapMessage(text, layout) {
  const max = String(layout || "").startsWith("vertical") ? WRAP_VERTICAL : WRAP_HORIZONTAL;
  const raw = String(text || "").replace(/\r\n/g, "\n").trim();
  const lines = [];
  for (const para of raw.split(/\n+/)) {
    const bit = para.trim();
    if (!bit) continue;
    lines.push(...wrapSegment(bit, max));
  }
  return lines.slice(0, 5);
}

/** 사용자가 나눈 줄을 기준으로 제목·본문을 나눕니다. */
export function parseMessage(text, layout) {
  const isV = String(layout || "").startsWith("vertical");
  const wrapT = isV ? WRAP_VERTICAL : WRAP_HORIZONTAL;
  const wrapS = isV ? 9 : 14;
  const raw = String(text || "").replace(/\r\n/g, "\n").trim();
  const paras = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (!paras.length) return { title: [], sub: [] };
  if (paras.length <= 2 && paras.every((p) => charLen(p) <= 8)) {
    return { title: paras.slice(0, 2), sub: [] };
  }
  const title = wrapSegment(paras[0], wrapT).slice(0, 3);
  const sub = [];
  for (const p of paras.slice(1)) sub.push(...wrapSegment(p, wrapS));
  return { title, sub: sub.slice(0, 4) };
}

export function cleanLines(lines) {
  const out = [];
  for (const raw of lines || []) {
    let t = String(raw || "").replace(/\s+/g, " ").trim();
    t = t.replace(/^[,，、.\s]+/, "").trim();
    t = t.replace(/^[-–—]\s*/, "").replace(/\s*[-–—]$/, "").trim();
    if (/^(께|이|가)$/.test(t)) continue;
    if (/^께\b/.test(t)) continue;
    if (/^(이|가)\s+(전합니다|전해요|올림|드림|배상)$/.test(t)) continue;
    if (/^(이|가)\s+전하는/.test(t)) continue;
    if (/^(올림|드림|배상|전합니다|전해요)$/.test(t)) continue;
    if (!t) continue;
    out.push(t);
  }
  return out;
}


/**
 * 카드 고유 멘트를 본문으로 두고, 이름이 있으면 그 앞에·뒤에만 붙입니다.
 * 멘트 자체를 다른 인사로 바꾸지 않습니다.
 */
export function applyPhrase(card, { name, recipient, message } = {}) {
  const hasName = Boolean(bareName(name));
  const hasRec = Boolean(bareName(recipient));
  const rawMsg = String(message ?? "").trim() ? String(message) : defaultMessage(card);
  const parts = parseMessage(rawMsg, card.layout);

  const nameHead = [];
  const signOff = [];
  if (hasRec && hasName) {
    nameHead.push(`${honorific(recipient)}께`);
    signOff.push(`${bareName(name)} 올림`);
  } else if (hasRec) {
    nameHead.push(`${honorific(recipient)},`);
  } else if (hasName) {
    nameHead.push(`${honorific(name)},`);
  }

  // 이름이 제목이 되면, 고유 멘트는 본문으로 내려 가독성을 지킵니다.
  let title, sub;
  if (nameHead.length) {
    title = cleanLines(nameHead);
    sub = cleanLines([...parts.title, ...parts.sub, ...signOff]);
  } else {
    title = cleanLines(parts.title);
    sub = cleanLines(parts.sub);
  }
  if (!title.length && sub.length) {
    title = [sub[0]];
    sub = sub.slice(1);
  }
  if (!title.length) {
    title = ["따뜻한 인사"];
    if (!sub.length) sub = ["좋은 하루 되세요"];
  }

  const accents = {};
  const accent = card.accent;
  if (accent) {
    const present = new Set([...title, ...sub]);
    if (present.has(accent)) accents[accent] = [255, 224, 148];
  }
  return { title, sub, accents };
}

/** 목록에 보여줄 그 카드의 기본 멘트. */
export function teaserLines(card) {
  // 목록은 가로 글씨라, 카드 고유 멘트를 줄 그대로(아주 긴 줄만 나눠) 보여 줍니다.
  const raw = defaultMessage(card);
  const lines = [];
  for (const para of raw.split(/\n+/)) {
    const bit = para.trim();
    if (!bit) continue;
    lines.push(...wrapSegment(bit, 16));
  }
  return lines.slice(0, 5);
}

export function normalizeCard(raw) {
  return {
    ...raw,
    src: raw.bg || raw.src,
    thumb: raw.thumb || raw.bg || raw.src,
    copy({ name, recipient, message } = {}) {
      return applyPhrase(raw, { name, recipient, message });
    },
  };
}

export function latestDate(cards) {
  return cards.reduce((max, c) => (!max || c.date > max ? c.date : max), "");
}

export function groupByDate(cards) {
  const map = new Map();
  for (const c of cards) {
    if (!map.has(c.date)) map.set(c.date, []);
    map.get(c.date).push(c);
  }
  const dates = [...map.keys()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  return dates.map((date) => ({ date, cards: map.get(date) }));
}

export function cardsOnDate(cards, date) {
  return cards.filter((c) => c.date === date);
}

export function cardById(cards, id) {
  return cards.find((c) => c.id === id);
}

export async function loadManifest(url = "cards/manifest.json") {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error("카드 목록을 불러오지 못했습니다.");
  const data = await res.json();
  const cards = (data.cards || []).map(normalizeCard);
  if (!cards.length) throw new Error("카드가 없습니다.");
  return { version: data.version, cards };
}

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
  if (!ch) return "이";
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

function fillTemplate(str, ctx) {
  return String(str).replace(/\{(nameHonor|nameBare|recipientHonor|iGa)\}/g, (_, k) => ctx[k] || "");
}

export function applyPhrase(card, { name, recipient } = {}) {
  const pack = (recipient ? card.phrase?.to : null) || card.phrase?.solo || { title: ["{nameHonor}"], sub: ["좋은 하루 되세요"] };
  const ctx = {
    nameHonor: honorific(name),
    nameBare: bareName(name),
    recipientHonor: honorific(recipient),
    iGa: iGa(name),
  };
  const title = (pack.title || []).map((s) => fillTemplate(s, ctx));
  const sub = (pack.sub || []).map((s) => fillTemplate(s, ctx));
  const accents = {};
  if (pack.accents) {
    for (const [k, v] of Object.entries(pack.accents)) {
      accents[fillTemplate(k, ctx)] = v;
    }
  }
  return { title, sub, accents };
}

/** compose.js가 쓰는 필드로 맞춥니다. src는 배경 경로입니다. */
export function normalizeCard(raw) {
  return {
    ...raw,
    src: raw.bg || raw.src,
    thumb: raw.thumb || raw.bg || raw.src,
    copy({ name, recipient }) {
      return applyPhrase(raw, { name, recipient });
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

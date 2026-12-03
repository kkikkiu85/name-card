/** 보내기·저장을 누른 횟수만 셉니다. 이름·멘트·쿠키·지문은 보내지 않습니다. */

export const USAGE_HOST = "https://abacus.jasoncameron.dev";
export const USAGE_NS = "kkikkiu85-namecard";
export const USAGE_TIMEOUT_MS = 2000;

const CARD_ID = /^[a-z0-9][a-z0-9-]{0,60}$/i;

export function seoulYmd(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function safeCardId(id) {
  const s = String(id || "").trim();
  return CARD_ID.test(s) ? s : "";
}

export function usageKeyUrl(kind, key) {
  const k = String(key || "");
  if (!/^(?:[a-z]+-(?:total|\d{4}-\d{2}-\d{2}|card-[a-z0-9][a-z0-9-]{0,60})|probe)$/i.test(k)) {
    return "";
  }
  return `${USAGE_HOST}/${kind}/${USAGE_NS}/${encodeURIComponent(k)}`;
}

function fireHit(key) {
  const url = usageKeyUrl("hit", key);
  if (!url) return;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), USAGE_TIMEOUT_MS);
    fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      keepalive: true,
      signal: ctrl.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(t));
  } catch (_) {
    /* 카운터가 죽어도 보내기·저장은 그대로 됩니다. */
  }
}

/**
 * 보내기(send) 또는 저장(save) 누름만 올립니다.
 * URL에는 동작·날짜·카드 id만 넣고, 이름·글은 넣지 않습니다.
 */
export function countPress(action, cardId = "") {
  if (action !== "send" && action !== "save") return;
  const day = seoulYmd();
  fireHit(`${action}-total`);
  fireHit(`${action}-${day}`);
  const card = safeCardId(cardId);
  if (card) fireHit(`${action}-card-${card}`);
}

export async function getCount(key) {
  const url = usageKeyUrl("get", key);
  if (!url) return 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch(url, {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        signal: ctrl.signal,
      });
      if (res.status === 404) return 0;
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 3000 + attempt * 1000));
        continue;
      }
      if (!res.ok) return null;
      const data = await res.json();
      const n = Number(data && data.value);
      return Number.isFinite(n) ? n : 0;
    } catch {
      if (attempt < 3) continue;
      return null;
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}

export function dayKeys(days = 7) {
  const keys = [];
  const now = Date.now();
  for (let i = 0; i < days; i++) {
    keys.push(seoulYmd(new Date(now - i * 86400000)));
  }
  return keys;
}

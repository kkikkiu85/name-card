import {
  loadManifest,
  cardById,
  latestDate,
  groupByDate,
  cardsOnDate,
  honorific,
  bareName,
  formatKoreanDate,
  slotLabel,
  applyPhrase,
  teaserLines,
  defaultMessage,
  messageChars,
  MESSAGE_MAX,
} from "./cards.js";
import {
  composeCard,
  planCard,
  exportPng,
  exportMms,
  fileName,
  loadFonts,
  ensureFontsForText,
  loadImage,
  seoulDateChip,
} from "./compose.js";
import {
  countPress,
  getCount,
  seoulYmd,
  dayKeys,
  safeCardId,
} from "./usage.js";

const $ = (id) => document.getElementById(id);

const state = {
  cards: [],
  step: "pick",
  cardId: null,
  name: "",
  recipient: "",
  canvas: null,
  featuredDate: null,
  archiveShown: 1,
  message: "",
};

const toastEl = $("toast");
let toastTimer = 0;
let previewGen = 0;
let previewTimer = 0;
const PAST_PAGE = 1;
const PREVIEW_WAIT = 220;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), 3200);
}

function query() {
  const q = new URLSearchParams(location.search);
  return { date: q.get("d") || "", card: q.get("card") || "", stats: q.get("stats") === "1" };
}

function setQuery(next, replace = true) {
  const q = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(next)) {
    if (v) q.set(k, v);
    else q.delete(k);
  }
  const url = `${location.pathname}${q.toString() ? `?${q}` : ""}${location.hash}`;
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
}

function setStep(step) {
  state.step = step;
  $("step-pick").hidden = step !== "pick";
  $("step-preview").hidden = step !== "preview";
  if ($("step-stats")) $("step-stats").hidden = step !== "stats";
  const items = document.querySelectorAll(".steps li");
  const order = ["pick", "preview"];
  items.forEach((li, i) => {
    li.classList.toggle("is-current", order[i] === step);
    li.classList.toggle("is-done", order.indexOf(step) > i);
  });
  document.body.classList.remove("step-pick", "step-preview", "step-stats", "is-typing");
  document.body.classList.add(`step-${step}`);
  $("share-bar").hidden = step !== "preview";
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

function numOrDash(n) {
  return n == null ? "—" : `${n}회`;
}

async function renderStats() {
  const box = $("stats-body");
  if (!box) return;
  const today = seoulYmd();
  const days = dayKeys(7);
  const [sendTotal, saveTotal, sendToday, saveToday] = await Promise.all([
    getCount("send-total"),
    getCount("save-total"),
    getCount(`send-${today}`),
    getCount(`save-${today}`),
  ]);
  const dayRows = [];
  for (const d of days) {
    const [s, v] = await Promise.all([getCount(`send-${d}`), getCount(`save-${d}`)]);
    dayRows.push({ d, s, v });
  }
  const parts = [];
  parts.push(`<p class="stats-kicker">오늘 (${today}, 한국 시간)</p>`);
  parts.push(`<p>보내기 ${numOrDash(sendToday)} · 저장 ${numOrDash(saveToday)}</p>`);
  parts.push(`<p class="stats-kicker">처음부터 지금까지</p>`);
  parts.push(`<p>보내기 ${numOrDash(sendTotal)} · 저장 ${numOrDash(saveTotal)}</p>`);
  parts.push(`<p class="stats-kicker">최근 7일</p>`);
  parts.push("<table><thead><tr><th>날짜</th><th class='num'>보내기</th><th class='num'>저장</th></tr></thead><tbody>");
  for (const row of dayRows) {
    parts.push(`<tr><td>${row.d}</td><td class="num">${numOrDash(row.s)}</td><td class="num">${numOrDash(row.v)}</td></tr>`);
  }
  parts.push("</tbody></table>");

  const cards = state.cards || [];
  const cardRows = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const id = safeCardId(card.id);
    if (!id) continue;
    if (i > 0 && i % 8 === 0) await new Promise((r) => setTimeout(r, 1200));
    const [s, v] = await Promise.all([getCount(`send-card-${id}`), getCount(`save-card-${id}`)]);
    if ((s || 0) > 0 || (v || 0) > 0) {
      cardRows.push({ id, label: card.label || id, s, v });
    }
  }
  if (cardRows.length) {
    parts.push(`<p class="stats-kicker">카드별</p>`);
    parts.push("<table><thead><tr><th>카드</th><th class='num'>보내기</th><th class='num'>저장</th></tr></thead><tbody>");
    for (const row of cardRows) {
      parts.push(`<tr><td>${row.label}</td><td class="num">${numOrDash(row.s)}</td><td class="num">${numOrDash(row.v)}</td></tr>`);
    }
    parts.push("</tbody></table>");
  }
  box.innerHTML = parts.join("");
}

function setShareEnabled(on) {
  $("share-btn").disabled = !on;
  $("share-btn-bar").disabled = !on;
}

function downloadName() {
  return state.name || state.recipient || "안부";
}

function currentCard() {
  return cardById(state.cards, state.cardId);
}

function updateMessageCount() {
  const used = messageChars($("message-input").value);
  const left = Math.max(0, MESSAGE_MAX - used);
  $("message-count").textContent = `남은 글자 ${left}자입니다. ${MESSAGE_MAX}자까지 쓸 수 있습니다.`;
  const card = currentCard();
  const def = card ? defaultMessage(card) : "";
  const same = $("message-input").value.replace(/\r\n/g, "\n").trim() === def;
  $("message-reset").disabled = same;
}

function limitMessageInput() {
  const el = $("message-input");
  const raw = el.value.replace(/\r\n/g, "\n");
  if (messageChars(raw) <= MESSAGE_MAX) return raw;
  // keep newlines, drop extra visible letters
  let out = "";
  let n = 0;
  for (const ch of Array.from(raw)) {
    if (ch === "\n") {
      out += ch;
      continue;
    }
    if (n >= MESSAGE_MAX) break;
    out += ch;
    n += 1;
  }
  el.value = out;
  return out;
}

/** 길이가 될 때만 state를 고칩니다. 이름과 멘트는 모두 비어 있어도 됩니다. */
function readEdits() {
  const raw = $("name-input").value.trim();
  const rec = $("recipient-input").value.trim();
  const err = $("name-error");
  if (raw && bareName(raw).length > 8) {
    err.textContent = "보내는 사람 이름은 여덟 글자 안으로 넣어 주세요.";
    return false;
  }
  if (rec && bareName(rec).length > 8) {
    err.textContent = "받는 분 이름은 여덟 글자 안으로 넣어 주세요.";
    return false;
  }
  const msg = limitMessageInput();
  if (messageChars(msg) > MESSAGE_MAX) {
    err.textContent = `인사 글은 ${MESSAGE_MAX}자 안으로 적어 주세요.`;
    return false;
  }
  err.textContent = "";
  state.name = raw;
  state.recipient = rec;
  const card = currentCard();
  const trimmed = msg.trim();
  state.message = trimmed || (card ? defaultMessage(card) : "");
  updateMessageCount();
  return true;
}

function resetMessage() {
  const card = currentCard();
  if (!card) return;
  $("message-input").value = defaultMessage(card);
  readEdits();
  drawPreview();
}

function cardButton(card) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "card-btn";
  btn.dataset.id = card.id;
  const lines = teaserLines(card);
  btn.setAttribute("aria-label", `${card.label}. ${lines.join(" ")}`);
  const img = document.createElement("img");
  img.src = card.thumb || card.src;
  img.alt = "";
  img.width = 360;
  img.height = 450;
  img.loading = "lazy";
  img.decoding = "async";
  const body = document.createElement("span");
  body.className = "card-body";
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = card.label;
  body.append(name);
  for (const line of lines) {
    const ment = document.createElement("span");
    ment.className = "ment";
    ment.textContent = line;
    body.append(ment);
  }
  btn.append(img, body);
  btn.addEventListener("click", () => openPreview(card.id));
  return btn;
}

function dateHeading(date, slotHintCards) {
  const slots = [...new Set((slotHintCards || []).map((c) => slotLabel(c.slot)).filter(Boolean))];
  const slotTxt = slots.length ? ` ${slots.join("·")}` : "";
  return `${formatKoreanDate(date)}${slotTxt}`;
}

function renderPick() {
  const today = latestDate(state.cards);
  const featured = state.featuredDate && cardsOnDate(state.cards, state.featuredDate).length
    ? state.featuredDate
    : today;
  state.featuredDate = featured;

  const featuredCards = cardsOnDate(state.cards, featured);
  const isToday = featured === today;
  $("today-title").textContent = isToday ? "오늘의 카드" : "이 날의 카드";
  $("today-sub").textContent = dateHeading(featured, featuredCards);
  const post = featuredCards.find((c) => c.postUrl && c.postTitle);
  const link = $("today-post");
  if (post?.postUrl) {
    link.hidden = false;
    link.href = post.postUrl;
    link.textContent = "이 날의 블로그 글 보기";
  } else {
    link.hidden = true;
    link.removeAttribute("href");
  }
  const backToday = $("back-today");
  backToday.hidden = isToday;

  const grid = $("today-grid");
  grid.innerHTML = "";
  featuredCards.forEach((c) => grid.appendChild(cardButton(c)));

  const groups = groupByDate(state.cards).filter((g) => g.date !== featured);
  const archive = $("archive");
  const wrap = $("archive-groups");
  wrap.innerHTML = "";
  if (!groups.length) {
    archive.hidden = true;
    $("more-past").hidden = true;
    return;
  }
  archive.hidden = false;
  const show = groups.slice(0, state.archiveShown);
  for (const g of show) {
    const sec = document.createElement("section");
    sec.className = "date-group";
    const h = document.createElement("h3");
    h.textContent = dateHeading(g.date, g.cards);
    const sub = document.createElement("p");
    sub.className = "date-group-sub";
    const first = g.cards.find((c) => c.postTitle);
    sub.textContent = first?.postTitle || "";
    const ggrid = document.createElement("div");
    ggrid.className = "card-grid";
    g.cards.forEach((c) => ggrid.appendChild(cardButton(c)));
    sec.append(h, sub, ggrid);
    wrap.appendChild(sec);
  }
  const more = $("more-past");
  if (groups.length > state.archiveShown) {
    more.hidden = false;
    more.textContent = `더 보기 (지난 날짜 ${groups.length - state.archiveShown}일)`;
  } else {
    more.hidden = true;
  }
}

function openPreview(id, replace = true) {
  const card = cardById(state.cards, id);
  if (!card) return;
  state.cardId = id;
  const q = query();
  setQuery({ card: id, d: q.date || "" }, replace);
  const when = `${formatKoreanDate(card.date)}${slotLabel(card.slot) ? " " + slotLabel(card.slot) : ""}`;
  $("chosen-label").textContent = `고른 카드: ${card.label} (${when})`;
  $("name-input").value = state.name;
  $("recipient-input").value = state.recipient;
  state.message = defaultMessage(card);
  $("message-input").value = state.message;
  readEdits();
  setStep("preview");
  drawPreview();
}

async function drawPreview() {
  const card = cardById(state.cards, state.cardId);
  if (!card) return;
  const gen = ++previewGen;
  const status = $("preview-status");
  status.textContent = "카드를 그리고 있습니다…";
  status.classList.remove("is-error");
  $("save-png").disabled = true;
  $("save-mms").disabled = true;
  setShareEnabled(false);
  try {
    const canvas = $("preview-canvas");
    await composeCard(card, {
      name: state.name,
      recipient: state.recipient,
      message: state.message,
      canvas,
    });
    if (gen !== previewGen) return;
    state.canvas = canvas;
    status.textContent = "";
    $("save-png").disabled = false;
    $("save-mms").disabled = false;
    setShareEnabled(true);
  } catch (err) {
    if (gen !== previewGen) return;
    console.error(err);
    status.textContent = "카드를 그리지 못했습니다. 잠시 후 다시 해 주세요.";
    status.classList.add("is-error");
  }
}

function schedulePreview() {
  if (!readEdits()) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => drawPreview(), PREVIEW_WAIT);
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function onSavePng() {
  if (!state.canvas) return;
  countPress("save", state.cardId);
  const btn = $("save-png");
  btn.disabled = true;
  try {
    const blob = await exportPng(state.canvas);
    downloadBlob(blob, fileName(downloadName(), "png"));
    toast("사진을 저장했습니다. 카카오톡이나 앨범에서 확인해 주세요.");
  } catch (err) {
    console.error(err);
    toast("저장에 실패했습니다. 다시 한번 눌러 주세요.");
  } finally {
    btn.disabled = false;
  }
}

async function onSaveMms() {
  if (!state.canvas) return;
  countPress("save", state.cardId);
  const btn = $("save-mms");
  btn.disabled = true;
  try {
    const { blob, width, height, bytes } = await exportMms(state.canvas);
    const kb = Math.round(bytes / 1024);
    downloadBlob(blob, fileName(downloadName(), "jpg"));
    toast(`문자용 사진을 저장했습니다. ${width}×${height}, ${kb}KB입니다.`);
  } catch (err) {
    console.error(err);
    toast("저장에 실패했습니다. 다시 한번 눌러 주세요.");
  } finally {
    btn.disabled = false;
  }
}

async function onShare() {
  if (!state.canvas) return;
  countPress("send", state.cardId);
  setShareEnabled(false);
  const status = $("preview-status");
  try {
    const blob = await exportPng(state.canvas);
    const name = fileName(downloadName(), "png");
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: "안부 카드",
        text: "끼끼네 사랑방에서 만든 안부 카드입니다.",
      });
      toast("보내기 창을 열었습니다.");
      return;
    }
    downloadBlob(blob, name);
    toast("사진을 저장했습니다. 카카오톡이나 문자에서 사진을 첨부해 보내 주세요.");
    if (!navigator.share && !navigator.canShare) {
      status.textContent = "이 브라우저에서는 바로 보내기를 쓸 수 없습니다. 저장된 사진을 카카오톡이나 문자에서 첨부해 보내 주세요.";
    }
  } catch (err) {
    if (err && err.name === "AbortError") return;
    console.error(err);
    toast("보내기에 실패했습니다. 사진으로 저장을 눌러 사진을 받아 주세요.");
  } finally {
    setShareEnabled(true);
  }
}

function backToPick() {
  setQuery({ card: "", d: query().date || "" });
  setStep("pick");
  renderPick();
}

function ensureCardVisible(cards, featured, found) {
  if (found.date === featured) return;
  const groups = groupByDate(cards).filter((g) => g.date !== featured);
  const idx = groups.findIndex((g) => g.date === found.date);
  if (idx >= 0) state.archiveShown = Math.max(state.archiveShown, idx + 1);
}

function setTyping(on) {
  document.body.classList.toggle("is-typing", Boolean(on) && state.step === "preview");
}

async function boot() {
  $("date-chip-live").textContent = `카드에 들어가는 날짜는 오늘(${seoulDateChip()})입니다.`;
  $("preview-back").addEventListener("click", backToPick);
  $("message-reset").addEventListener("click", resetMessage);
  $("name-input").addEventListener("input", schedulePreview);
  $("recipient-input").addEventListener("input", schedulePreview);
  $("message-input").addEventListener("input", schedulePreview);
  ["recipient-input", "name-input", "message-input"].forEach((id) => {
    $(id).addEventListener("focus", () => {
      setTyping(true);
            const jump = "instant" in document.documentElement.style ? "instant" : "auto";
      const keepPreviewAndField = () => {
        const field = $(id).getBoundingClientRect();
        const bar = $("share-bar").getBoundingClientRect();
        const preview = document.querySelector(".preview-frame");
        const pre = preview ? preview.getBoundingClientRect() : null;
        const gap = 8;
        const preferPreview = id !== "message-input";
        if (preferPreview && pre) {
          const y = window.scrollY + pre.top;
          if (Math.abs(pre.top) > 2) {
            window.scrollTo({ top: Math.max(0, y), behavior: jump });
          }
          return;
        }
        if (field.bottom > bar.top - gap) {
          window.scrollBy({ top: field.bottom - (bar.top - gap), behavior: jump });
        }
      };
      requestAnimationFrame(() => {
        keepPreviewAndField();
        requestAnimationFrame(keepPreviewAndField);
      });
      setTimeout(keepPreviewAndField, 60);
      setTimeout(keepPreviewAndField, 180);
    });
    $(id).addEventListener("blur", () => {
      setTimeout(() => {
        const a = document.activeElement;
        if (a && (a.id === "recipient-input" || a.id === "name-input" || a.id === "message-input")) return;
        setTyping(false);
      }, 80);
    });
  });
  $("save-png").addEventListener("click", onSavePng);
  $("save-mms").addEventListener("click", onSaveMms);
  $("share-btn").addEventListener("click", onShare);
  $("share-btn-bar").addEventListener("click", onShare);
  $("more-past").addEventListener("click", () => {
    state.archiveShown += PAST_PAGE;
    renderPick();
    $("archive").scrollIntoView({ block: "start", behavior: "smooth" });
  });
  $("back-today").addEventListener("click", (e) => {
    e.preventDefault();
    state.featuredDate = latestDate(state.cards);
    setQuery({ d: "", card: state.cardId || "" });
    renderPick();
  });
  try {
    const { cards } = await loadManifest();
    state.cards = cards;
    await loadFonts();

    const q = query();
    const today = latestDate(cards);
    if (q.date && cardsOnDate(cards, q.date).length) {
      state.featuredDate = q.date;
    } else {
      state.featuredDate = today;
    }

    if (q.stats) {
      $("boot-status").hidden = true;
      $("pick-panels").hidden = true;
      setStep("stats");
      renderStats();
    } else if (q.card) {
      const found = cardById(cards, q.card);
      if (found) {
        if (!q.date) state.featuredDate = found.date;
        ensureCardVisible(cards, state.featuredDate, found);
        renderPick();
        openPreview(found.id);
      } else {
        renderPick();
      }
      $("boot-status").hidden = true;
      $("pick-panels").hidden = false;
    } else {
      renderPick();
      $("boot-status").hidden = true;
      $("pick-panels").hidden = false;
    }
  } catch (err) {
    console.error(err);
    $("boot-status").textContent = "카드 목록을 불러오지 못했습니다. 페이지를 다시 열어 주세요.";
  }

  window.addEventListener("popstate", () => {
    const q = query();
    if (q.stats) {
      setStep("stats");
      renderStats();
      return;
    }
    if (q.date && cardsOnDate(state.cards, q.date).length) state.featuredDate = q.date;
    else state.featuredDate = latestDate(state.cards);
    if (q.card && cardById(state.cards, q.card)) {
      const found = cardById(state.cards, q.card);
      ensureCardVisible(state.cards, state.featuredDate, found);
      renderPick();
      openPreview(found.id);
    } else {
      state.cardId = null;
      renderPick();
      setStep("pick");
    }
  });

  window.NameCard = {
    get CARDS() { return state.cards; },
    composeCard,
    planCard,
    countPress,
    getCount,
    seoulYmd,
    exportPng,
    exportMms,
    fileName,
    seoulDateChip,
    applyPhrase,
    teaserLines,
    defaultMessage,
    MESSAGE_MAX,
    state,
    drawPreview,
    setStep,
    openPreview,
    renderPick,
    loadManifest,
    ensureFontsForText,
    loadFonts,
  };
}

boot();

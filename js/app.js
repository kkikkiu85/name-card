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
} from "./cards.js";
import {
  composeCard,
  exportPng,
  exportMms,
  fileName,
  loadFonts,
  loadImage,
  seoulDateChip,
} from "./compose.js";

const $ = (id) => document.getElementById(id);

const state = {
  cards: [],
  step: "pick",
  cardId: null,
  name: "",
  recipient: "",
  canvas: null,
  featuredDate: null, // date shown in the top section
  archiveShown: 1, // how many past dates are visible
};

const toastEl = $("toast");
let toastTimer = 0;
const PAST_PAGE = 1; // dates per '더 보기'

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), 3200);
}

function query() {
  const q = new URLSearchParams(location.search);
  return { date: q.get("d") || "", card: q.get("card") || "" };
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
  $("step-name").hidden = step !== "name";
  $("step-preview").hidden = step !== "preview";
  const items = document.querySelectorAll(".steps li");
  const order = ["pick", "name", "preview"];
  items.forEach((li, i) => {
    li.classList.toggle("is-current", order[i] === step);
    li.classList.toggle("is-done", order.indexOf(step) > i);
  });
  document.body.classList.remove("step-pick", "step-name", "step-preview");
  document.body.classList.add(`step-${step}`);
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

function updateHint() {
  const name = $("name-input").value.trim();
  const rec = $("recipient-input").value.trim();
  const el = $("name-hint");
  if (!name) {
    el.textContent = "이름을 넣으면 카드에 ‘○님, 좋은 아침입니다’처럼 들어갑니다. 이미 ‘님’을 붙이면 그대로 씁니다.";
    return;
  }
  if (rec) {
    el.textContent = `미리 보기 예: ${honorific(rec)}께, ${bareName(name)} 올림`;
  } else {
    el.textContent = `미리 보기 예: ${honorific(name)}, 좋은 아침입니다`;
  }
}

function validateName() {
  const raw = $("name-input").value.trim();
  const rec = $("recipient-input").value.trim();
  const err = $("name-error");
  if (!raw) {
    err.textContent = "이름을 넣어 주세요.";
    return false;
  }
  if (bareName(raw).length > 8) {
    err.textContent = "이름은 여덟 글자 안으로 넣어 주세요.";
    return false;
  }
  if (rec && bareName(rec).length > 8) {
    err.textContent = "받는 분 이름도 여덟 글자 안으로 넣어 주세요.";
    return false;
  }
  err.textContent = "";
  state.name = raw;
  state.recipient = rec;
  return true;
}

function cardButton(card) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "card-btn";
  btn.dataset.id = card.id;
  btn.setAttribute("aria-pressed", "false");
  const img = document.createElement("img");
  img.src = card.thumb || card.src;
  img.alt = `${card.label} 풍경`;
  img.width = 360;
  img.height = 450;
  img.loading = "lazy";
  img.decoding = "async";
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = card.label;
  btn.append(img, name);
  btn.addEventListener("click", () => selectCard(card.id));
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
  if (!isToday) {
    backToday.hidden = false;
  } else {
    backToday.hidden = true;
  }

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

  if (state.cardId) markSelected(state.cardId);
}

function markSelected(id) {
  document.querySelectorAll(".card-btn").forEach((btn) => {
    const on = btn.dataset.id === id;
    btn.classList.toggle("is-selected", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function selectCard(id) {
  const card = cardById(state.cards, id);
  if (!card) return;
  state.cardId = id;
  markSelected(id);
  $("pick-next").disabled = false;
  setQuery({ card: id, d: query().date || "" });
}

async function drawPreview() {
  const card = cardById(state.cards, state.cardId);
  if (!card) return;
  const status = $("preview-status");
  status.textContent = "카드를 그리고 있습니다…";
  status.classList.remove("is-error");
  try {
    const canvas = $("preview-canvas");
    await composeCard(card, {
      name: state.name,
      recipient: state.recipient,
      canvas,
    });
    state.canvas = canvas;
    status.textContent = "";
    $("save-png").disabled = false;
    $("save-mms").disabled = false;
    $("share-btn").disabled = false;
  } catch (err) {
    console.error(err);
    status.textContent = "카드를 그리지 못했습니다. 잠시 후 다시 해 주세요.";
    status.classList.add("is-error");
  }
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
  const btn = $("save-png");
  btn.disabled = true;
  try {
    const blob = await exportPng(state.canvas);
    downloadBlob(blob, fileName(state.name, "png"));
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
  const btn = $("save-mms");
  btn.disabled = true;
  try {
    const { blob, width, height, bytes } = await exportMms(state.canvas);
    const kb = Math.round(bytes / 1024);
    downloadBlob(blob, fileName(state.name, "jpg"));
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
  const btn = $("share-btn");
  btn.disabled = true;
  const status = $("preview-status");
  try {
    const blob = await exportPng(state.canvas);
    const name = fileName(state.name, "png");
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
    toast("보내기에 실패했습니다. 저장하기를 눌러 사진을 받아 주세요.");
  } finally {
    btn.disabled = false;
  }
}

function openNameStep() {
  if (!state.cardId) {
    toast("카드를 하나 골라 주세요.");
    return;
  }
  const card = cardById(state.cards, state.cardId);
  const when = `${formatKoreanDate(card.date)}${slotLabel(card.slot) ? " " + slotLabel(card.slot) : ""}`;
  $("chosen-label").textContent = `고른 카드: ${card.label} (${when})`;
  setStep("name");
  $("name-input").focus();
}

async function boot() {
  $("date-chip-live").textContent = `카드에 들어가는 날짜는 오늘(${seoulDateChip()})입니다.`;
  $("pick-next").addEventListener("click", openNameStep);
  $("name-back").addEventListener("click", () => setStep("pick"));
  $("name-next").addEventListener("click", async () => {
    if (!validateName()) {
      $("name-input").focus();
      return;
    }
    setStep("preview");
    await drawPreview();
  });
  $("preview-back").addEventListener("click", () => setStep("name"));
  $("name-input").addEventListener("input", updateHint);
  $("recipient-input").addEventListener("input", updateHint);
  $("save-png").addEventListener("click", onSavePng);
  $("save-mms").addEventListener("click", onSaveMms);
  $("share-btn").addEventListener("click", onShare);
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
  updateHint();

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
    // If a deep-linked card is on another date, show that date.
    if (q.card) {
      const found = cardById(cards, q.card);
      if (found) {
        if (!q.date) state.featuredDate = found.date;
        renderPick();
        selectCard(found.id);
        // Make sure archive is open enough if the card is in the past section
        if (found.date !== state.featuredDate) {
          const groups = groupByDate(cards).filter((g) => g.date !== state.featuredDate);
          const idx = groups.findIndex((g) => g.date === found.date);
          if (idx >= 0) state.archiveShown = Math.max(state.archiveShown, idx + 1);
          renderPick();
          selectCard(found.id);
        }
      } else {
        renderPick();
      }
    } else {
      renderPick();
    }

    $("boot-status").hidden = true;
    $("pick-panels").hidden = false;
  } catch (err) {
    console.error(err);
    $("boot-status").textContent = "카드 목록을 불러오지 못했습니다. 페이지를 다시 열어 주세요.";
  }

  window.addEventListener("popstate", () => {
    const q = query();
    if (q.date && cardsOnDate(state.cards, q.date).length) state.featuredDate = q.date;
    else state.featuredDate = latestDate(state.cards);
    renderPick();
    if (q.card && cardById(state.cards, q.card)) selectCard(q.card);
    setStep("pick");
  });

  window.NameCard = {
    get CARDS() { return state.cards; },
    composeCard,
    exportPng,
    exportMms,
    fileName,
    seoulDateChip,
    state,
    drawPreview,
    setStep,
    selectCard,
    renderPick,
    loadManifest,
  };
}

boot();

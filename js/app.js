import { CARDS, cardById, honorific, bareName } from "./cards.js";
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
  step: "pick",
  cardId: null,
  name: "",
  recipient: "",
  canvas: null,
};

const toastEl = $("toast");
let toastTimer = 0;

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("is-on"), 3200);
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
  window.scrollTo({ top: 0, behavior: "instant" });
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

function renderGrid() {
  const grid = $("card-grid");
  grid.innerHTML = "";
  for (const card of CARDS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "card-btn";
    btn.dataset.id = card.id;
    btn.setAttribute("aria-pressed", "false");
    btn.innerHTML = `<img src="${card.src}" alt="${card.label} 풍경" width="432" height="540"><span class="name">${card.label}</span>`;
    btn.addEventListener("click", () => selectCard(card.id));
    grid.appendChild(btn);
  }
}

function selectCard(id) {
  state.cardId = id;
  document.querySelectorAll(".card-btn").forEach((btn) => {
    const on = btn.dataset.id === id;
    btn.classList.toggle("is-selected", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  });
  $("pick-next").disabled = false;
}

async function drawPreview() {
  const card = cardById(state.cardId);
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
    const payload = {
      files: [file],
      title: "안부 카드",
      text: "끼끼네 사랑방에서 만든 안부 카드입니다.",
    };
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share(payload);
      toast("보내기 창을 열었습니다.");
      btn.disabled = false;
      return;
    }
    if (navigator.share) {
      downloadBlob(blob, name);
      try {
        await navigator.share({
          title: "안부 카드",
          text: "끼끼네 사랑방에서 만든 안부 카드입니다. 방금 저장한 사진을 첨부해 보내 주세요.",
        });
      } catch (e) {
        if (e && e.name === "AbortError") { btn.disabled = false; return; }
      }
      toast("이 브라우저에서는 사진 바로 보내기를 지원하지 않습니다. 저장한 사진을 카카오톡이나 문자에 첨부해 주세요.");
      btn.disabled = false;
      return;
    }
    downloadBlob(blob, name);
    status.textContent = "이 브라우저에서는 바로 보내기를 쓸 수 없습니다. 저장된 사진을 카카오톡이나 문자에서 첨부해 보내 주세요.";
    toast("사진을 저장했습니다. 카카오톡이나 문자에서 첨부해 보내 주세요.");
  } catch (err) {
    if (err && err.name === "AbortError") {
      btn.disabled = false;
      return;
    }
    console.error(err);
    toast("보내기에 실패했습니다. 저장하기를 눌러 사진을 받아 주세요.");
  } finally {
    btn.disabled = false;
  }
}

async function boot() {
  renderGrid();
  $("date-chip-live").textContent = `날짜는 ${seoulDateChip()}입니다.`;
  $("pick-next").addEventListener("click", () => {
    if (!state.cardId) {
      toast("카드를 하나 골라 주세요.");
      return;
    }
    const card = cardById(state.cardId);
    $("chosen-label").textContent = `고른 카드: ${card.label}`;
    setStep("name");
    $("name-input").focus();
  });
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
  updateHint();

  try {
    await loadFonts();
    await Promise.all(CARDS.map((c) => loadImage(c.src)));
    $("boot-status").hidden = true;
  } catch (err) {
    console.error(err);
    $("boot-status").textContent = "글꼴이나 그림을 불러오지 못했습니다. 페이지를 다시 열어 주세요.";
  }

  // Playwright / 콘솔에서 바로 시험할 수 있게 열어 둡니다.
  window.NameCard = {
    CARDS,
    composeCard,
    exportPng,
    exportMms,
    fileName,
    seoulDateChip,
    state,
    drawPreview,
    setStep,
    selectCard,
  };
}

boot();

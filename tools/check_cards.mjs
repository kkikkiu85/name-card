/**
 * 모든 카드 × 이름 4가지 × (기본 멘트 + 48자 멘트)를 그려
 * 읽는 순서와 글자 잘림을 검사합니다.
 *
 * 사용: node tools/check_cards.mjs --base http://127.0.0.1:8767
 */
import { chromium } from "playwright-core";
import { pathToFileURL } from "url";
import path from "path";
import fs from "fs";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const BASE = arg("--base", process.env.BASE || "http://127.0.0.1:8767");
const OUT = arg("--out", path.resolve("screenshots/check-report.json"));

const LONG48 = Array.from({ length: 48 }, (_, i) => "가나다라마바사아자차"[i % 10]).join("");
if (Array.from(LONG48).length !== 48) {
  console.error("LONG48 is not 48 chars");
  process.exit(2);
}

const NAME_CASES = [
  { label: "both", name: "배효빈", recipient: "박윤서" },
  { label: "recipient", name: "", recipient: "박윤서" },
  { label: "sender", name: "", recipient: "" , _fix: true },
];
// fix typo in literal above - rewrite cleanly
NAME_CASES.length = 0;
NAME_CASES.push(
  { label: "both", name: "배효빈", recipient: "박윤서" },
  { label: "recipient", name: "", recipient: "박윤서" },
  { label: "sender", name: "배효빈", recipient: "" },
  { label: "neither", name: "", recipient: "" },
);

function compact(s) {
  return Array.from(String(s || "")).filter((ch) => ch.trim()).join("");
}

const chrome = "/usr/bin/google-chrome";
const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
});
const context = await browser.newContext({
  viewport: { width: 360, height: 800 },
  deviceScaleFactor: 1,
  locale: "ko-KR",
  timezoneId: "Asia/Seoul",
});
const page = await context.newPage();
await page.goto(`${BASE}/?card=camellia`, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForFunction(() => window.NameCard && window.NameCard.planCard && window.NameCard.CARDS?.length, { timeout: 30000 });

const report = await page.evaluate(async ({ LONG48, NAME_CASES }) => {
  const NC = window.NameCard;
  await NC.loadFonts?.();
  const fails = [];
  const rows = [];

  const compact = (s) => Array.from(String(s || "")).filter((ch) => ch.trim()).join("");
  const isSubseq = (needle, hay) => {
    let i = 0;
    for (const ch of hay) {
      if (ch === needle[i]) i++;
      if (i >= needle.length) return true;
    }
    return needle.length === 0;
  };

  for (const card of NC.CARDS) {
    for (const cse of NAME_CASES) {
      for (const [msgLabel, message] of [["default", ""], ["long48", LONG48]]) {
        const id = `${card.id}/${cse.label}/${msgLabel}`;
        const rawMsg = message || NC.defaultMessage(card);
        const copy = NC.applyPhrase(card, { name: cse.name, recipient: cse.recipient, message });
        let plan;
        try {
          plan = NC.planCard(card, { name: cse.name, recipient: cse.recipient, message });
        } catch (err) {
          fails.push({ id, kind: "plan-error", detail: String(err && err.message || err) });
          continue;
        }

        const reading = plan.reading || [];
        const drawn = (plan.drawn && plan.drawn.length ? plan.drawn : reading).join("");
        const hay = compact(drawn);
        const msgC = compact(rawMsg);
        const issues = [];

        if (msgC && !isSubseq(msgC, hay)) {
          issues.push(`멘트 잘림: 입력(${msgC.length}자)이 그린 글자에 온전히 없음`);
        }
        if (plan.overflow) issues.push("칸 밖으로 글자가 넘침");

        const joined = reading.join("\n");
        if (cse.recipient && cse.name) {
          const rec = `${cse.recipient}님께`;
          const sign = `${cse.name} 올림`;
          if (!joined.includes(rec)) issues.push(`받는 이 '${rec}' 없음`);
          if (!joined.includes(sign)) issues.push(`서명 '${sign}' 없음`);
          const recAt = hay.indexOf(compact(rec));
          const msgAt = hay.indexOf(msgC);
          const signAt = hay.lastIndexOf(compact(sign));
          if (recAt >= 0 && msgAt >= 0 && recAt > msgAt) issues.push("받는 이가 멘트보다 뒤에 있음");
          if (msgAt >= 0 && signAt >= 0 && signAt < msgAt) issues.push("서명이 멘트보다 앞에 있음");
          // 서명 줄은 읽는 순서의 마지막
          if (reading.length && reading[reading.length - 1] !== sign) {
            issues.push(`서명이 마지막이 아님 (끝: ${reading[reading.length - 1]})`);
          }
        } else if (cse.recipient) {
          const rec = `${cse.recipient}님,`;
          if (!joined.includes(rec)) issues.push(`받는 이 '${rec}' 없음`);
          if (joined.includes(" 올림") || joined.includes(" 드림")) issues.push("보내는 이 없는데 서명이 있음");
        } else if (cse.name) {
          const head = `${cse.name}님,`;
          if (!joined.includes(head)) issues.push(`보내는 이 '${head}' 없음`);
          if (joined.includes(" 올림") || joined.includes(" 드림")) issues.push("받는 이 없는데 서명이 있음");
        } else if (joined.includes(" 올림") || joined.includes(" 드림")) {
          issues.push("이름 없는데 서명이 있음");
        }

        if (String(card.layout).startsWith("vertical") && cse.recipient && cse.name) {
          const title = plan.els.find((e) => e.name === "title");
          const sub = plan.els.find((e) => e.name === "sub");
          const sign = plan.els.find((e) => e.name === "sign");
          const right = (el) => el.x + (el.pad || 0) + el.w;
          const bot = (el) => el.y + (el.pad || 0) + el.h;
          if (title && sub && right(title) <= right(sub) - 2) {
            issues.push("세로: 받는 이 칸이 멘트보다 오른쪽에 있지 않음");
          }
          if (sign && sub && sign.x >= sub.x - 2) {
            issues.push("세로: 서명 칸이 멘트보다 왼쪽(마지막)에 있지 않음");
          }
          if (sign && (sub || title)) {
            const bodyBot = Math.max(sub ? bot(sub) : 0, title ? bot(title) : 0);
            if (Math.abs(bot(sign) - bodyBot) > 12) {
              issues.push(`세로: 서명이 아래 정렬이 아님 (서명 바닥 ${bot(sign)}, 본문 바닥 ${bodyBot})`);
            }
          }
        }

        if (issues.length) fails.push({ id, kind: "assert", issues, reading, drawn: plan.drawn, layout: card.layout });
        rows.push({ id, ok: issues.length === 0, reading });
      }
    }
  }
  return { fails, rows, cardCount: NC.CARDS.length, cases: NAME_CASES.length * 2 };
}, { LONG48, NAME_CASES });

await browser.close();

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

const { fails, rows } = report;
console.log(`checked ${rows.length} renders (${report.cardCount} cards × ${report.cases} variants)`);
if (fails.length) {
  console.error(`FAIL ${fails.length}`);
  for (const f of fails.slice(0, 40)) {
    console.error("-", f.id, f.kind, (f.issues || [f.detail]).join("; "));
    if (f.reading) console.error("  reading:", f.reading);
  }
  if (fails.length > 40) console.error(`... and ${fails.length - 40} more`);
  process.exit(1);
}
console.log("OK all assertions passed");
process.exit(0);

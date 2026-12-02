#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""인사 글에 쓴 글자 없는 배경을 이름 넣기 카드 페이지에 더합니다.

예:
  python3 tools/add_cards.py \\
    --date 2026-12-03 --slot 07 \\
    --title "12월 3일 목요일 아침인사 이미지" \\
    --post-url https://blog.naver.com/kkikki_i/XXXXXXXX \\
    --bg /path/bg1.png /path/bg2.png \\
    --labels "새벽 산 운해" "서리 낀 강가" \\
    --layouts mid-center bottom-left \\
    --tones light light

또는 카드 명세 JSON:
  python3 tools/add_cards.py --date 2026-12-03 --slot 20 \\
    --title "..." --post-url "..." --cards-json cards.json

기본값은 이 스크립트가 있는 앱 폴더를 고치고, --push 이면
GitHub 저장소 kkikkiu85/name-card 에만 커밋·푸시합니다.
다른 저장소는 건드리지 않습니다.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone, timedelta
from pathlib import Path

from PIL import Image

KST = timezone(timedelta(hours=9))
ALLOWED_REPO = "kkikkiu85/name-card"
APP_ROOT = Path(__file__).resolve().parents[1]
SLOT_DEFAULT_LAYOUTS = [
    "mid-center", "lower-center", "bottom-left", "vertical-right",
    "lower-third-left", "bottom-right", "vertical-left", "mid-band",
    "top-left", "stagger-right",
]

DEFAULT_PHRASE_07 = {
    "solo": {"title": ["{nameHonor},"], "sub": ["좋은 아침입니다", "오늘도 따뜻하게 지내세요"]},
    "to": {"title": ["{recipientHonor}께"], "sub": ["{nameBare}{iGa} 전하는 아침 인사", "오늘도 평안하세요"]},
    "recipient": {"title": ["{recipientHonor},"], "sub": ["좋은 아침입니다", "오늘도 따뜻하게 지내세요"]},
    "plain": {"title": ["좋은 아침입니다"], "sub": ["오늘도 따뜻하게 지내세요"]},
}
DEFAULT_PHRASE_20 = {
    "solo": {"title": ["평안한 밤"], "sub": ["{nameHonor}, 편히 쉬세요", "따뜻한 밤 되세요"]},
    "to": {"title": ["평안한 밤"], "sub": ["{recipientHonor}께 전하는 밤 인사", "{nameBare} 올림"]},
    "recipient": {"title": ["평안한 밤"], "sub": ["{recipientHonor}, 편히 쉬세요", "따뜻한 밤 되세요"]},
    "plain": {"title": ["평안한 밤"], "sub": ["편히 쉬세요", "따뜻한 밤 되세요"]},
}


def die(msg: str, code: int = 1) -> None:
    print(f"오류: {msg}", file=sys.stderr)
    raise SystemExit(code)


def slug_part(s: str, fallback: str) -> str:
    s = re.sub(r"[^0-9A-Za-z가-힣_-]+", "-", s).strip("-").lower()
    return (s or fallback)[:40]


def compress_bg(src: Path, dest_bg: Path, dest_thumb: Path, long_edge: int = 1080, quality: int = 82) -> None:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    scale = long_edge / max(w, h)
    if scale < 0.999:
        im = im.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
    dest_bg.parent.mkdir(parents=True, exist_ok=True)
    dest_thumb.parent.mkdir(parents=True, exist_ok=True)
    used = quality
    for q in (quality, 78, 74, 70, 86, 90):
        im.save(dest_bg, "WEBP", quality=q, method=6)
        used = q
        sz = dest_bg.stat().st_size
        if 160 * 1024 <= sz <= 320 * 1024:
            break
        if sz < 160 * 1024 and q >= quality:
            break
    thumb = im.copy()
    thumb.thumbnail((360, 450), Image.Resampling.LANCZOS)
    thumb.save(dest_thumb, "WEBP", quality=72, method=6)
    print(f"  {dest_bg.name}: {im.size[0]}x{im.size[1]} {dest_bg.stat().st_size/1024:.0f}KB (q={used})  thumb {dest_thumb.stat().st_size/1024:.0f}KB")


def load_manifest(path: Path) -> dict:
    if not path.exists():
        return {"version": 1, "updated": "", "cards": []}
    return json.loads(path.read_text(encoding="utf-8"))


def save_manifest(path: Path, data: dict) -> None:
    data["updated"] = datetime.now(KST).strftime("%Y-%m-%d")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def unique_id(existing: set[str], date: str, slot: str, label: str, index: int) -> str:
    base = f"{date}-{slot}-{slug_part(label, f'card{index+1}')}"
    cid = base
    n = 2
    while cid in existing:
        cid = f"{base}-{n}"
        n += 1
    return cid


def default_phrase(slot: str) -> dict:
    return json.loads(json.dumps(DEFAULT_PHRASE_20 if slot == "20" else DEFAULT_PHRASE_07))


def default_message(slot: str) -> str:
    if slot == "20":
        return "평안한 밤\n따뜻한 밤 되세요"
    return "좋은 아침입니다\n오늘도 따뜻하게 지내세요"


def add_cards(app: Path, args: argparse.Namespace) -> list[dict]:
    man_path = app / "cards" / "manifest.json"
    data = load_manifest(man_path)
    existing_ids = {c["id"] for c in data.get("cards", [])}
    existing_bgs = {c.get("bg") for c in data.get("cards", [])}

    specs: list[dict] = []
    if args.cards_json:
        payload = json.loads(Path(args.cards_json).read_text(encoding="utf-8"))
        specs = payload if isinstance(payload, list) else payload.get("cards", [])
        if not specs:
            die("--cards-json 안에 카드가 없습니다.")
    else:
        if not args.bg:
            die("--bg 또는 --cards-json 이 필요합니다.")
        labels = list(args.labels or [])
        layouts = list(args.layouts or [])
        tones = list(args.tones or [])
        messages = list(args.message or [])
        if messages and len(messages) != len(args.bg):
            die("--message 개수는 --bg 와 같아야 합니다.")
        for i, bg in enumerate(args.bg):
            specs.append({
                "bg": bg,
                "label": labels[i] if i < len(labels) else Path(bg).stem,
                "layout": layouts[i] if i < len(layouts) else SLOT_DEFAULT_LAYOUTS[i % len(SLOT_DEFAULT_LAYOUTS)],
                "tone": tones[i] if i < len(tones) else ("dark" if args.slot == "20" and i % 3 == 1 else "light"),
                "message": (messages[i] if i < len(messages) else "").replace("\\n", "\n"),
            })

    added = []
    for i, spec in enumerate(specs):
        src = Path(spec.get("bg") or spec.get("src") or "")
        if not src.is_file():
            die(f"배경 파일이 없습니다: {src}")
        label = str(spec.get("label") or src.stem)
        cid = spec.get("id") or unique_id(existing_ids, args.date, args.slot, label, i)
        if cid in existing_ids:
            die(f"같은 id가 이미 있습니다: {cid}")
        stem = cid
        dest_bg = app / "assets" / "backgrounds" / f"{stem}.webp"
        dest_thumb = app / "assets" / "thumbs" / f"{stem}.webp"
        rel_bg = f"assets/backgrounds/{stem}.webp"
        rel_thumb = f"assets/thumbs/{stem}.webp"
        if rel_bg in existing_bgs:
            die(f"같은 배경 경로가 이미 있습니다: {rel_bg}")
        compress_bg(src, dest_bg, dest_thumb)
        card = {
            "id": cid,
            "date": args.date,
            "slot": args.slot,
            "postTitle": args.title,
            "postUrl": args.post_url or "",
            "label": label,
            "bg": rel_bg,
            "thumb": rel_thumb,
            "layout": spec.get("layout") or "mid-center",
            "tone": spec.get("tone") or "light",
            "titleFamily": spec.get("titleFamily", "nanum"),
            "titleWeight": spec.get("titleWeight", "EB"),
            "titleSize": int(spec.get("titleSize", 110)),
            "subFamily": spec.get("subFamily", "barun"),
            "subWeight": spec.get("subWeight", "R"),
            "subSize": int(spec.get("subSize", 50)),
            "fill": spec.get("fill") or ([255, 255, 255] if spec.get("tone") != "dark" else [44, 40, 38]),
            "footerTone": spec.get("footerTone") or ("light" if args.slot == "20" else "dark"),
            "message": (spec.get("message") or default_message(args.slot)).strip(),
            "phrase": spec.get("phrase") or default_phrase(args.slot),
        }
        if spec.get("accent"):
            card["accent"] = spec["accent"]
        if not spec.get("message"):
            print(f"  알림: {cid} 에 --message 가 없어 기본 멘트를 넣었습니다. 풍경에 맞는 멘트를 넣는 편이 좋습니다.")
        for opt in ("titleStroke", "bodyDy", "stagger", "y", "x", "colGap", "titleFill", "subFill", "chipFill"):
            if opt in spec:
                card[opt] = spec[opt]
        data.setdefault("cards", []).append(card)
        existing_ids.add(cid)
        existing_bgs.add(rel_bg)
        added.append(card)
        print(f"추가: {cid}  ({label}, {card['layout']})")

    save_manifest(man_path, data)
    print(f"manifest 저장: {man_path}  (모두 {len(data['cards'])}장, 이번 {len(added)}장)")
    return added


def git(*args: str, cwd: Path) -> str:
    r = subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True)
    return r.stdout.strip()


def remote_is_allowed(cwd: Path) -> bool:
    try:
        url = git("remote", "get-url", "origin", cwd=cwd)
    except subprocess.CalledProcessError:
        return False
    return ALLOWED_REPO in url.replace(".git", "")


def push_to_github(app: Path, args: argparse.Namespace, n_added: int) -> None:
    """앱 폴더가 name-card git 이면 거기서, 아니면 임시 클론에 복사해 푸시합니다."""
    work: Path | None = None
    tmp = None
    if (app / ".git").exists() and remote_is_allowed(app):
        work = app
        git("pull", "--ff-only", "origin", "main", cwd=work)
    else:
        tmp = Path(tempfile.mkdtemp(prefix="name-card-push-"))
        print(f"임시 클론: {tmp}")
        subprocess.run(
            ["git", "clone", "--depth", "8", f"https://github.com/{ALLOWED_REPO}.git", str(tmp)],
            check=True,
        )
        work = tmp
        if not remote_is_allowed(work):
            die("클론한 원격이 kkikkiu85/name-card 가 아닙니다. 푸시를 중단합니다.")
        # copy published trees
        for rel in ("index.html", "README.md", "favicon.ico", "css", "js", "assets", "cards", "tools"):
            src = app / rel
            dest = work / rel
            if not src.exists():
                continue
            if dest.exists():
                if dest.is_dir():
                    shutil.rmtree(dest)
                else:
                    dest.unlink()
            if src.is_dir():
                shutil.copytree(src, dest, ignore=shutil.ignore_patterns("screenshots", "examples", "__pycache__"))
            else:
                shutil.copy2(src, dest)
        # keep .nojekyll
        if (app / ".nojekyll").exists():
            shutil.copy2(app / ".nojekyll", work / ".nojekyll")
        elif not (work / ".nojekyll").exists():
            (work / ".nojekyll").touch()

    # never add screenshots/examples
    git("add", "-A", "assets", "cards", "tools", "js", "css", "index.html", "README.md", "favicon.ico", ".nojekyll", cwd=work)
    status = git("status", "--porcelain", cwd=work)
    if not status:
        print("커밋할 변경이 없습니다.")
        return
    title = args.title or "안부 카드"
    msg = f"{args.date} {args.slot}시 인사 카드 {n_added}장을 더합니다.\n\n{title}"
    git("commit", "-m", msg, cwd=work)
    # safety: origin must still be the allowed repo
    if not remote_is_allowed(work):
        die("푸시 직전 확인: origin이 kkikkiu85/name-card 가 아닙니다.")
    git("push", "origin", "HEAD:main", cwd=work)
    print(f"푸시 완료: https://github.com/{ALLOWED_REPO}")
    if tmp:
        # leave the clone; optional cleanup
        pass


def parse_args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="이름 넣기 카드에 그날 인사 배경을 더합니다.")
    p.add_argument("--date", required=True, help="글 날짜 YYYY-MM-DD (한국 시간)")
    p.add_argument("--slot", required=True, choices=["07", "20"], help="07 아침 또는 20 밤")
    p.add_argument("--title", required=True, help="블로그 글 제목")
    p.add_argument("--post-url", default="", help="네이버 글 주소 (선택)")
    p.add_argument("--bg", nargs="+", help="글자 없는 배경 이미지 경로")
    p.add_argument("--labels", nargs="+", help="카드 이름(장소). --bg 순서와 같게")
    p.add_argument("--layouts", nargs="+", help="레이아웃 프리셋. --bg 순서와 같게")
    p.add_argument("--tones", nargs="+", help="light 또는 dark. --bg 순서와 같게")
    p.add_argument("--message", nargs="+", help="카드마다 다른 기본 멘트. --bg 순서와 같게. 줄바꿈은 \\n")
    p.add_argument("--cards-json", help="카드 명세 JSON (bg, label, layout, tone, phrase 등)")
    p.add_argument("--app", type=Path, default=APP_ROOT, help="앱 루트(index.html이 있는 폴더)")
    p.add_argument("--push", action="store_true", help="kkikkiu85/name-card 에 커밋하고 푸시")
    p.add_argument("--no-push", action="store_true", help="파일만 고치고 푸시하지 않음")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv or sys.argv[1:])
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.date):
        die("--date 는 YYYY-MM-DD 형식이어야 합니다.")
    app = args.app.resolve()
    if not (app / "index.html").exists():
        die(f"앱 폴더가 아닌 것 같습니다: {app}")
    added = add_cards(app, args)
    do_push = args.push or (not args.no_push and args.push)
    # default: do not push unless --push (safer). Brief will tell the bot to pass --push.
    if args.push:
        push_to_github(app, args, len(added))
    else:
        print("푸시는 하지 않았습니다. 올리려면 --push 를 붙이세요.")


if __name__ == "__main__":
    main()

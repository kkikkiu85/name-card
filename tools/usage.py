#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""보내기·저장을 누른 횟수만 보여 줍니다. 이름·글은 모으지 않습니다.

  python3 tools/usage.py
  python3 tools/usage.py --days 7

브라우저(메뉴에는 안 보이지만 주소로만):
  https://kkikkiu85.github.io/name-card/?stats=1

숫자는 Abacus(https://abacus.jasoncameron.dev)의
  GET /get/kkikkiu85-namecard/<키>
만 읽습니다. 키는 send-total, save-total, send-YYYY-MM-DD, save-YYYY-MM-DD,
(있으면) send-card-<카드id>, save-card-<카드id> 입니다.
"""
from __future__ import annotations

import argparse
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

KST = timezone(timedelta(hours=9))
HOST = "https://abacus.jasoncameron.dev"
NS = "kkikkiu85-namecard"
APP = Path(__file__).resolve().parents[1]


def ymd(d: datetime) -> str:
    return d.astimezone(KST).strftime("%Y-%m-%d")


def get_count(key: str) -> int | None:
    url = f"{HOST}/get/{NS}/{key}"
    req = urllib.request.Request(url, method="GET", headers={"Accept": "application/json"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=6) as res:
                data = json.loads(res.read().decode("utf-8"))
                n = data.get("value")
                return int(n) if isinstance(n, (int, float)) else 0
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return 0
            if err.code == 429 and attempt < 3:
                time.sleep(3 + attempt)
                continue
            return None
        except Exception:
            return None
    return None


def fmt(n: int | None) -> str:
    return "불러오지 못함" if n is None else f"{n:,}회"


def load_card_ids() -> list[tuple[str, str]]:
    path = APP / "cards" / "manifest.json"
    if not path.is_file():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return []
    out = []
    for c in data.get("cards") or []:
        cid = str(c.get("id") or "")
        if not cid:
            continue
        label = str(c.get("label") or c.get("postTitle") or cid)
        out.append((cid, label))
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="보내기·저장 횟수를 보여 줍니다.")
    parser.add_argument("--days", type=int, default=7, help="최근 며칠 (기본 7)")
    args = parser.parse_args()
    days = max(1, min(args.days, 60))
    today = datetime.now(KST)
    today_s = ymd(today)

    send_total = get_count("send-total")
    save_total = get_count("save-total")
    send_today = get_count(f"send-{today_s}")
    save_today = get_count(f"save-{today_s}")

    print("끼끼네 사랑방 안부 카드 — 눌러 본 횟수")
    print("(이름·글은 세지 않습니다. 보내기·저장을 누른 횟수만 봅니다.)")
    print()
    print(f"오늘 ({today_s}, 한국 시간)")
    print(f"  보내기  {fmt(send_today)}")
    print(f"  저장    {fmt(save_today)}")
    print()
    print("처음부터 지금까지")
    print(f"  보내기  {fmt(send_total)}")
    print(f"  저장    {fmt(save_total)}")
    print()
    print(f"최근 {days}일")
    print(f"  {'날짜':<12} {'보내기':>8} {'저장':>8}")
    for i in range(days):
        d = ymd(today - timedelta(days=i))
        s = get_count(f"send-{d}")
        v = get_count(f"save-{d}")
        def cell(n):
            return "   —" if n is None else f"{n:8d}"
        print(f"  {d} {cell(s)} {cell(v)}")

    cards = load_card_ids()
    card_rows = []
    for cid, label in cards:
        s = get_count(f"send-card-{cid}")
        v = get_count(f"save-card-{cid}")
        if not s and not v:
            continue
        card_rows.append((s, v, label, cid))
    if card_rows:
        print()
        print("카드별 (처음부터)")
        print(f"  {'보내기':>6} {'저장':>6}  카드")
        for s, v, label, cid in card_rows:
            print(f"  {fmt(s).replace('회',''):>6} {fmt(v).replace('회',''):>6}  {label} ({cid})")

    print()
    print("같은 숫자는 브라우저에서도 볼 수 있습니다:")
    print("  https://kkikkiu85.github.io/name-card/?stats=1")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

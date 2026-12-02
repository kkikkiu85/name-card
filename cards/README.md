# 카드 목록 (manifest.json)

페이지는 이 목록만 읽습니다. 날짜는 한국 시간 기준 `YYYY-MM-DD`입니다.

| 필드 | 뜻 |
|---|---|
| id | 고유 이름. 주소 `?card=id` 에 씁니다. |
| date | 글 날짜 |
| slot | `07`(아침), `20`(밤), 또는 첫 공개 세트처럼 `open` |
| postTitle | 블로그 글 제목 |
| postUrl | 네이버 글 주소 (없으면 빈 문자열) |
| label | 화면에 보이는 장소 이름 |
| message | 그 사진만의 기본 멘트(줄바꿈 가능). 목록과 카드에 그대로 나옵니다. 이용자가 고칠 수 있습니다. |
| accent | (선택) 금색으로 강조할 한 줄, message 안의 문구와 같게 |
| bg, thumb | 글자 없는 배경·작은 그림 (webp) |
| layout | 글자 자리 프리셋 |
| tone | `light`(흰 글씨) / `dark`(먹색 글씨) |
| phrase.solo / phrase.to / phrase.recipient / phrase.plain | 보내는 이만 / 둘 다 / 받는 분만 / 이름 없이. `{nameHonor}` `{nameBare}` `{recipientHonor}` `{iGa}` 치환. 빈 이름·남은 ‘올림/드림’ 줄은 페이지가 걷어냅니다. |

새 글을 올린 뒤에는 `tools/add_cards.py`로 배경을 넣고 manifest를 고칩니다.

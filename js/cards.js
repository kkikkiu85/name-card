/** 12월 안부 카드 8장. 레이아웃·글꼴·문구는 greeting-playbook.md 기준. */

export const WHITE = [255, 255, 255];
export const CREAM = [255, 244, 222];
export const GOLD = [255, 224, 148];
export const INK = [44, 40, 38];
export const CAMELLIA = [92, 22, 28];
export const INK_BLUE = [40, 46, 60];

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

export const CARDS = [
  {
    id: "morning-mist",
    label: "새벽 산 운해",
    src: "assets/backgrounds/bg-morning.jpg",
    layout: "mid-center",
    tone: "light",
    titleFamily: "nanum",
    titleWeight: "EB",
    titleSize: 110,
    subFamily: "barun",
    subWeight: "R",
    subSize: 50,
    fill: WHITE,
    footerTone: "dark",
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: [`${honorific(recipient)}께`],
          sub: [`${bareName(name)}${iGa(name)} 전하는 아침 인사`, "오늘도 평안하세요"],
        };
      }
      return {
        title: [`${honorific(name)},`],
        sub: ["좋은 아침입니다", "오늘도 따뜻하게 지내세요"],
      };
    },
  },
  {
    id: "night-hanok",
    label: "눈 내린 한옥",
    src: "assets/backgrounds/bg-night.jpg",
    layout: "mid-band",
    tone: "light",
    titleFamily: "brush",
    titleWeight: "R",
    titleSize: 118,
    titleStroke: 2,
    subFamily: "dodum",
    subWeight: "R",
    subSize: 52,
    fill: CREAM,
    footerTone: "light",
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: ["평안한 밤"],
          sub: [`${honorific(recipient)}께 전하는 밤 인사`, `${bareName(name)} 올림`],
        };
      }
      return {
        title: ["평안한 밤"],
        sub: [`${honorific(name)}, 편히 쉬세요`, "따뜻한 밤 되세요"],
      };
    },
  },
  {
    id: "east-sea",
    label: "동해 새벽",
    src: "assets/backgrounds/bg-weekday.jpg",
    layout: "lower-center",
    tone: "light",
    titleFamily: "nanum",
    titleWeight: "B",
    titleSize: 104,
    subFamily: "barun",
    subWeight: "R",
    subSize: 50,
    fill: WHITE,
    footerTone: "light",
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: [`${honorific(recipient)}께`],
          sub: [`${bareName(name)}${iGa(name)} 전합니다`, "오늘도 건강하세요"],
          accents: { "오늘도 건강하세요": GOLD },
        };
      }
      return {
        title: [honorific(name)],
        sub: ["오늘도 건강하세요"],
        accents: { "오늘도 건강하세요": GOLD },
      };
    },
  },
  {
    id: "winter-river",
    label: "서리 낀 강가",
    src: "assets/backgrounds/bg-winter-river.jpg",
    layout: "bottom-left",
    tone: "light",
    titleFamily: "brush",
    titleWeight: "R",
    titleSize: 112,
    titleStroke: 2,
    subFamily: "barun",
    subWeight: "B",
    subSize: 50,
    fill: WHITE,
    footerTone: "dark",
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: ["포근한 하루"],
          sub: [`${honorific(recipient)}께`, `${bareName(name)} 올림`],
        };
      }
      return {
        title: ["포근한 하루"],
        sub: [`${honorific(name)}께 전합니다`, "마음 따뜻한 하루 되세요"],
      };
    },
  },
  {
    id: "camellia",
    label: "눈 속 동백",
    src: "assets/backgrounds/bg-camellia-snow.jpg",
    layout: "vertical-right",
    tone: "dark",
    titleFamily: "brush",
    titleWeight: "R",
    titleSize: 104,
    titleStroke: 2,
    subFamily: "nanum",
    subWeight: "B",
    subSize: 44,
    fill: CAMELLIA,
    footerTone: "dark",
    bodyDy: 90,
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: [honorific(recipient)],
          sub: [`${bareName(name)} 올림`, "따뜻하게"],
        };
      }
      return {
        title: [honorific(name)],
        sub: ["눈 속에서도", "따뜻하게"],
      };
    },
  },
  {
    id: "nandina",
    label: "남천 열매",
    src: "assets/backgrounds/bg-nandina-snow.jpg",
    layout: "lower-third-left",
    tone: "light",
    titleFamily: "brush",
    titleWeight: "R",
    titleSize: 118,
    titleStroke: 2,
    subFamily: "nanum",
    subWeight: "B",
    subSize: 50,
    fill: WHITE,
    footerTone: "light",
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: [honorific(recipient)],
          sub: [`${bareName(name)}${iGa(name)} 전합니다`, "마음 따뜻한 하루 되세요"],
        };
      }
      return {
        title: [honorific(name)],
        sub: ["남천 열매처럼", "마음 따뜻한 하루 되세요"],
      };
    },
  },
  {
    id: "persimmon",
    label: "까치밥 감나무",
    src: "assets/backgrounds/bg-persimmon-frost.jpg",
    layout: "bottom-right",
    tone: "light",
    titleFamily: "brush",
    titleWeight: "R",
    titleSize: 112,
    titleStroke: 2,
    subFamily: "barun",
    subWeight: "R",
    subSize: 48,
    fill: WHITE,
    footerTone: "dark",
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: ["따뜻한 하루"],
          sub: [`${honorific(recipient)}께`, `${bareName(name)} 올림`, "웃음 가득한 하루 되세요"],
        };
      }
      return {
        title: ["따뜻한 하루"],
        sub: [honorific(name), "오늘도 소중한 사람과", "웃음 가득한 하루 되세요"],
      };
    },
  },
  {
    id: "temple",
    label: "눈 덮인 산사",
    src: "assets/backgrounds/bg-temple-snow.jpg",
    layout: "vertical-left",
    tone: "dark",
    titleFamily: "nanum",
    titleWeight: "EB",
    titleSize: 92,
    subFamily: "dodum",
    subWeight: "R",
    subSize: 50,
    fill: INK_BLUE,
    footerTone: "dark",
    bodyDy: 90,
    copy({ name, recipient }) {
      if (recipient) {
        return {
          title: ["고요한 아침"],
          sub: [honorific(recipient), `${bareName(name)} 올림`],
        };
      }
      return {
        title: ["고요한 아침"],
        sub: [honorific(name), "하루를 여세요"],
      };
    },
  },
];

export function cardById(id) {
  return CARDS.find((c) => c.id === id);
}

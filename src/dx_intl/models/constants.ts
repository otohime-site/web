/* eslint-disable no-sparse-arrays */

export const categories = [
  ,
  // start from 1
  "POPS & ANIME",
  "niconico ＆ VOCALOID™",
  "東方Project",
  "GAME＆VARIETY",
  "maimai",
  "オンゲキ＆CHUNITHM",
] as const

export const versions = [
  // start from zero
  "maimai",
  "maimai PLUS",
  "GreeN",
  "GreeN PLUS",
  "ORANGE",
  "ORANGE PLUS",
  "PiNK",
  "PiNK PLUS",
  "MURASAKi",
  "MURASAKi PLUS",
  "MiLK",
  "MiLK PLUS",
  "FiNALE",
  "DX",
  "DX PLUS",
  "Splash",
  "Splash PLUS",
  "UNiVERSE",
  "UNiVERSE PLUS",
  "FESTiVAL",
  "FESTiVAL PLUS",
  "BUDDiES",
  "BUDDiES PLUS",
  "PRiSM",
  "PRiSM PLUS",
  "CiRCLE",
  "CiRCLE PLUS",
  "MAGiCAL",
] as const

// When each international version went live, at the 06:00 (UTC+8) daily
// reset. Static until the server provides these; add the next one when its
// date is announced. A date in the future is fine: charts only show the
// releases inside their window.
const release = (version: (typeof versions)[number], date: string) => ({
  version,
  start: new Date(`${date}T06:00:00+08:00`),
})
export const versionReleases = [
  release("Splash", "2021-01-29"),
  release("Splash PLUS", "2021-07-30"),
  release("UNiVERSE", "2022-01-27"),
  release("UNiVERSE PLUS", "2022-07-28"),
  release("FESTiVAL", "2023-01-19"),
  release("FESTiVAL PLUS", "2023-07-27"),
  release("BUDDiES", "2024-01-18"),
  release("BUDDiES PLUS", "2024-07-25"),
  release("PRiSM", "2025-01-16"),
  release("PRiSM PLUS", "2025-07-24"),
  release("CiRCLE", "2026-01-22"),
  release("CiRCLE PLUS", "2026-07-23"),
  release("MAGiCAL", "2027-01-21"), // planned
]

export const levels = [
  // Used as lookups
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "7+",
  "8",
  "8+",
  "9",
  "9+",
  "10",
  "10+",
  "11",
  "11+",
  "12",
  "12+",
  "13",
  "13+",
  "14",
  "14+",
  "15",
] as const

export const levelCompareKey: Record<(typeof levels)[number], number> = {
  "1": 1.0,
  "2": 2.0,
  "3": 3.0,
  "4": 4.0,
  "5": 5.0,
  "6": 6.0,
  "7": 7.0,
  "7+": 7.7,
  "8": 8.0,
  "8+": 8.7,
  "9": 9.0,
  "9+": 9.7,
  "10": 10.0,
  "10+": 10.7,
  "11": 11.0,
  "11+": 11.7,
  // Make sure non internal lv appears first
  "12": 12.0 - 0.01,
  "12+": 12.7 - 0.01,
  "13": 13.0 - 0.01,
  "13+": 13.7 - 0.01,
  "14": 14.0 - 0.01,
  "14+": 14.7 - 0.01,
  "15": 15.0 - 0.01,
}

export const RATING_NEW_COUNT = 15
export const RATING_OLD_COUNT = 35

export const RATING_TARGETS = Array.from(
  { length: 11 },
  (_, index) => 14000 + index * 250,
)

export const getClosestRatingTarget = (rating: number): number =>
  RATING_TARGETS.find((target) => rating < target + 125) ??
  RATING_TARGETS[RATING_TARGETS.length - 1]

export const difficulties = [
  "Basic",
  "Advanced",
  "Expert",
  "Master",
  "Re:Master",
] as const

// Index into `difficulties`, for typed CSS module lookups like `difficulty-${d}`
export type Difficulty = 0 | 1 | 2 | 3 | 4

export const difficultyShortNames = [
  "BSC",
  "ADV",
  "EXP",
  "MAS",
  "RE:M",
] as const

export const RANKS = [
  "A",
  "AA",
  "AAA",
  "S",
  "S+",
  "SS",
  "SS+",
  "SSS",
  "SSS+",
] as const
// DX score percentages needed for 1 to 5 DX stars. Below 85% is no star.
export const DX_STAR_BORDERS = [85, 90, 93, 95, 97] as const

// Each rank by the lowest achievement (%) that reaches it, lowest first,
// with its rating factor at exactly that achievement.
export interface RankScore {
  score: number
  rank: (typeof RANKS)[number]
  factor: number
}
export const RANK_SCORES: RankScore[] = [
  { score: 80, rank: "A", factor: 0.136 },
  { score: 90, rank: "AA", factor: 0.152 },
  { score: 94, rank: "AAA", factor: 0.168 },
  { score: 97, rank: "S", factor: 0.2 },
  { score: 98, rank: "S+", factor: 0.203 },
  { score: 99, rank: "SS", factor: 0.208 },
  { score: 99.5, rank: "SS+", factor: 0.211 },
  { score: 100, rank: "SSS", factor: 0.216 },
  { score: 100.5, rank: "SSS+", factor: 0.224 },
]

// Rating will be `internal_lv` * `rank_const` * `score`.
// As there are `.4999` and `.9999` score boundary, we need to avoid floating point issues.
// `border` is the achievement × 10000 and `rankConst` the factor × 1000.
// For example, the last line { border: 1005000, rankConst: 224 } means for 100.5% score with level 14.0,
// internal lv will be floor(14.0 * 22.4 * 100.5%) = 315
// we will calculate with floor(140 * 224 * 1005000 / 100000000) = 315
export interface RankConstBorder {
  border: number
  rankConst: number
}
export const RANK_CONST_BORDERS: RankConstBorder[] = [
  { border: 800000, rankConst: 136 },
  { border: 899999, rankConst: 144 },
  { border: 900000, rankConst: 152 },
  { border: 939999, rankConst: 160 },
  { border: 940000, rankConst: 168 },
  { border: 969999, rankConst: 176 },
  { border: 970000, rankConst: 200 },
  { border: 980000, rankConst: 203 },
  { border: 989999, rankConst: 206 },
  { border: 990000, rankConst: 208 },
  { border: 995000, rankConst: 211 },
  { border: 999999, rankConst: 214 },
  { border: 1000000, rankConst: 216 },
  { border: 1004999, rankConst: 222 },
  { border: 1005000, rankConst: 224 },
]

export const comboFlags = ["", "fc", "fc+", "ap", "ap+"] as const
export const syncFlags = ["", "s", "fs", "fs+", "fdx", "fdx+"] as const

export const gradeNames = [
  ,
  // start from 1
  "初心者",
  "見習い",
  "駆け出し",
  "修行中",
  "初段",
  "二段",
  "三段",
  "四段",
  "五段",
  "六段",
  "七段",
  "八段",
  "九段",
  "十段",
  "皆伝",
  "壱皆伝",
  "弐皆伝",
  "参皆伝",
  "肆皆伝",
  "伍皆伝",
  "陸皆伝",
  "漆皆伝",
  "捌皆伝",
  "玖皆伝",
  "拾皆伝",
] as const

export const legacyCourseRankNames = [
  "初心者",
  "初段",
  "二段",
  "三段",
  "四段",
  "五段",
  "六段",
  "七段",
  "八段",
  "九段",
  "十段",
  "", // intentionally left blank
  "真初段",
  "真二段",
  "真三段",
  "真四段",
  "真五段",
  "真六段",
  "真七段",
  "真八段",
  "真九段",
  "真十段",
  "真皆伝",
  "裏皆伝",
] as const

export const classRankNames = [
  "B5",
  "B4",
  "B3",
  "B2",
  "B1",
  "A5",
  "A4",
  "A3",
  "A2",
  "A1",
  "S5",
  "S4",
  "S3",
  "S2",
  "S1",
  "SS5",
  "SS4",
  "SS3",
  "SS2",
  "SS1",
  "SSS5",
  "SSS4",
  "SSS3",
  "SSS2",
  "SSS1",
  "LEGEND",
]

export const versionTitles = [
  "", // As the maimai and maimai PLUS will collect together
  "真",
  "超",
  "檄",
  "橙",
  "暁",
  "桃",
  "櫻",
  "紫",
  "菫",
  "白",
  "雪",
  "輝",
  "熊",
  "華",
  "爽",
  "煌",
  "宙",
  "星",
  "祭",
  "祝",
  "双",
  "宴",
  "鏡",
  "彩",
  "丸",
  "廻",
]

// The merged maimai / maimai PLUS at index 0 shares maimai PLUS's 真 title.
export const displayVersionTitle = (version: number): string | undefined =>
  (version === 0 ? versionTitles[1] : versionTitles[version]) || undefined

const rewardSuffixes = {
  sss: "将",
  fc: "極",
  ap: "神",
  fdx: "舞舞",
} as const

// The per-version reward title is the version title char followed by the
// rate-specific suffix (e.g. v2 "超" -> 超将 / 超極 / 超神 / 超舞舞). Versions
// without a title (e.g. the merged maimai / maimai PLUS at index 0) have no
// reward.
export const versionRewardTitle = (
  version: number,
  rate: keyof typeof rewardSuffixes,
): string | null => {
  const title = versionTitles[version]
  if (title == null || title === "") return null
  return `${title}${rewardSuffixes[rate]}`
}

export const versionTitleExcludes = [
  "c6257734b2ef0d743c5a8f46582afaee46bc80d8ed2ec662105a500f313e322d", // 前前前世
  "47e7d0eb19afd8ccec7d013f1a6aed13d428d34983fc7c717145e347a57c258c", // ジングルベル
]

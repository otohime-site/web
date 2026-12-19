export const categories = [
  "POPS ＆ アニメ",
  "niconico ＆ ボーカロイド™",
  "東方Project",
  "SEGA",
  "ゲーム ＆ バラエティ",
  "オリジナル ＆ ジョイポリス",
] as const

export const versions = [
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
] as const

export const difficulties = [
  "Easy",
  "Basic",
  "Advanced",
  "Expert",
  "Master",
  "Re:Master",
] as const

// Index into `difficulties`, for typed CSS module lookups like `difficulty-${d}`
export type Difficulty = 0 | 1 | 2 | 3 | 4 | 5

export const difficultyShortNames = [
  "EAS",
  "BSC",
  "ADV",
  "EXP",
  "MAS",
  "RE:M",
] as const

export const classNames: Record<string, string> = {
  "01": "初段",
  "02": "二段",
  "03": "三段",
  "04": "四段",
  "05": "五段",
  "06": "六段",
  "07": "七段",
  "08": "八段",
  "09": "九段",
  "10": "十段",
  "11": "皆伝",
}

export const classLevels = {
  "08": "silver",
  "09": "gold",
  "10": "gold-black",
  "11": "gold-red",
} as const

export const comboFlags = ["", "fc_silver", "fc_gold", "ap", "ap_plus"] as const
export const syncFlags = ["", "100"] as const

// Chart levels in FiNALE, lowest first. Used to order and group charts.
export const levels = [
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
] as const

// The ranks the stats count, by their lowest achievement, lowest first.
export const RANK_SCORES: Array<{ score: number; rank: string }> = [
  { score: 80, rank: "A" },
  { score: 90, rank: "AA" },
  { score: 94, rank: "AAA" },
  { score: 97, rank: "S" },
  { score: 99, rank: "SS" },
  { score: 100, rank: "SSS" },
]

// What each flag stands for, for titles and screen readers.
export const comboFlagLabels: Record<(typeof comboFlags)[number], string> = {
  "": "",
  fc_silver: "Full Combo",
  fc_gold: "Full Combo (Gold)",
  ap: "All Perfect",
  ap_plus: "All Perfect+",
}
export const syncFlagLabels: Record<(typeof syncFlags)[number], string> = {
  "": "",
  "100": "Sync 100%",
}

// Versions released while the site kept FiNALE-era score tables (it opened
// in 2018), at the 06:00 (UTC+8) daily reset. FiNALE was the last one.
const release = (version: (typeof versions)[number], date: string) => ({
  version,
  start: new Date(`${date}T06:00:00+08:00`),
})
export const versionReleases = [
  release("MiLK PLUS", "2018-06-21"),
  release("FiNALE", "2018-12-13"),
]

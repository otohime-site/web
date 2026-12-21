import { ResultOf } from "../../graphql"
import {
  DX_STAR_BORDERS,
  RANK_CONST_BORDERS,
  RANK_SCORES,
  categories,
  comboFlags,
  levels,
  syncFlags,
  versionRewardTitle,
  versionTitleExcludes,
  versionTitles,
  versions,
} from "./constants"
import { dxIntlSongs } from "./queries.graphql"

export const getChartHash = (instance: {
  // As we cannot restrict null in history tables
  song_id: string
  deluxe: boolean
  difficulty: number
}): string =>
  `${instance.song_id}_${instance.deluxe ? "t" : "f"}_${
    instance.difficulty ?? "-1"
  }`

// Get current index of SCORE_RANKS that matches the score
export const getRankScoreIndex = (score: number): number =>
  RANK_SCORES.reduce(
    (curr, rank, idx) => (rank.score <= score ? idx : curr),
    -1,
  )

export const getRankConstIndex = (score: number): number =>
  RANK_CONST_BORDERS.reduce(
    (curr, { border }, idx) => (border <= score * 10000 ? idx : curr),
    -1,
  )

export const getDxScoreRate = (
  dxScore?: number | null,
  maxDxScore?: number | null,
): number | undefined =>
  dxScore != null && maxDxScore != null && maxDxScore > 0
    ? dxScore / maxDxScore
    : undefined

// Rounded down, never up: 96.96% must not read as "97.0%" next to a ★4,
// since ★5 needs 97%.
export const getDxScorePercent = (rate: number): number =>
  Math.floor(rate * 1000 + 1e-9) / 10

export const formatDxScoreRate = (rate: number): string =>
  `${getDxScorePercent(rate).toFixed(1)}%`

// Number of DX stars (0 to 5). Compared in integers so that a score exactly
// on a border never misses it through floating-point error.
export const getDxStar = (
  dxScore?: number | null,
  maxDxScore?: number | null,
): number =>
  dxScore == null || maxDxScore == null || maxDxScore <= 0
    ? 0
    : DX_STAR_BORDERS.filter((border) => dxScore * 100 >= maxDxScore * border)
        .length

// The minimum DX score needed for each star.
export const getDxStarScores = (maxDxScore: number): number[] =>
  DX_STAR_BORDERS.map((border) => Math.ceil((maxDxScore * border) / 100))

export const getDxScoreFields = ({
  dx_score,
  max_dx_score,
}: {
  dx_score?: number
  max_dx_score?: number
}) => ({
  dx_score,
  max_dx_score,
  dx_score_rate: getDxScoreRate(dx_score, max_dx_score),
  dx_star: getDxStar(dx_score, max_dx_score),
})

export const ESTIMATED_INTERNAL_LV: Record<(typeof levels)[number], number> = {
  "1": 1.5,
  "2": 2.5,
  "3": 3.5,
  "4": 4.5,
  "5": 5.5,
  "6": 6.5,
  "7": 7.3,
  "7+": 7.8,
  "8": 8.3,
  "8+": 8.8,
  "9": 9.3,
  "9+": 9.8,
  "10": 10.3,
  "10+": 10.8,
  "11": 11.3,
  "11+": 11.8,
  "12": 12.3,
  "12+": 12.8,
  "13": 13.3,
  "13+": 13.8,
  "14": 14.3,
  "14+": 14.8,
  "15": 15, // While it should not happen
}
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
export const getRating = (
  internalLv: number,
  score: number,
  ap?: boolean,
): number => {
  // AP bounus will be applied in CiRCLE.
  // Before the version upgrade, other logic will ensure `ap` will always be `false`.
  const rankScore = RANK_CONST_BORDERS[getRankConstIndex(score)]
  return rankScore != null
    ? Math.floor(
        (rankScore.rankConst *
          Math.min(1005000, score * 10000) *
          (internalLv * 10)) /
          100000000,
      ) + (ap ? 1 : 0)
    : 0
}

export const flatSongsResult = (data?: ResultOf<typeof dxIntlSongs>) =>
  (data?.dx_intl_songs ?? []).flatMap((song) =>
    song.dx_intl_variants.flatMap((variant) =>
      variant.dx_intl_charts.map((chart) => ({
        hash: getChartHash({
          song_id: song.id,
          deluxe: variant.deluxe,
          difficulty: chart.difficulty,
        }),
        song_id: song.id,
        category: song.category,
        title: song.title,
        order: song.order,
        artist: song.artist,
        title_kana: song.title_kana,
        deluxe: variant.deluxe,
        version: variant.version,
        active: variant.active,
        difficulty: chart.difficulty,
        level: chart.level,
        internal_lv: chart.internal_lv,
        play: chart.dx_intl_scores_rates?.play,
        sss_rate: chart.dx_intl_scores_rates?.sss_rate,
        fc_rate: chart.dx_intl_scores_rates?.fc_rate,
        ap_rate: chart.dx_intl_scores_rates?.ap_rate,
        // Currently DXNET did not expose this
        // so we hard-coded it in the frontend for now.
        long:
          song.title === "Xaleid◆scopiX" ||
          song.title === "Ref:rain (for 7th Heaven)",
      })),
    ),
  )
export type ScoreTableEntry = ReturnType<typeof flatSongsResult>[number] & {
  index: number
  score?: number
  combo_flag: number
  sync_flag: number
  dx_score?: number
  max_dx_score?: number
  // dx_score / max_dx_score, as a fraction
  dx_score_rate?: number
  // 0 to 5; see DX_STAR_BORDERS
  dx_star: number
  updated_at?: string
  rating_group_average?: number
  rating_group_difference?: number
  rating_latest: boolean
  rating: number
  // Record the ranking for the rating in old/new songs
  old_rank?: number
  new_rank?: number
  // Whether to display in the rating target tabs
  rating_listed: boolean
  // Whether it is in the current ranking
  rating_used: boolean
}

export const getScoreStats = (
  scores: ScoreTableEntry[],
): {
  scoreStats: number[]
  comboStats: number[]
  syncStats: number[]
  // Index 0 is ★1: charts with at least that many stars, like the others.
  dxStarStats: number[]
} => {
  const scoreStats = RANK_SCORES.map(
    (_, i) =>
      scores.filter((s) => s.score && getRankScoreIndex(s.score) >= i).length,
  )
  const comboStats = comboFlags.map(
    (_, i) => scores.filter((s) => s.combo_flag >= i).length,
  )
  const syncStats = syncFlags.map(
    (_, i) => scores.filter((s) => s.sync_flag >= i).length,
  )
  const dxStarStats = DX_STAR_BORDERS.map(
    (_, i) => scores.filter((s) => s.dx_star >= i + 1).length,
  )
  return { scoreStats, comboStats, syncStats, dxStarStats }
}

export const versionRewardKeys = ["sss", "fc", "ap", "fdx"] as const
export type VersionRewardKey = (typeof versionRewardKeys)[number]

const versionRewardAchieved: Record<
  VersionRewardKey,
  (entry: ScoreTableEntry) => boolean
> = {
  sss: (entry) =>
    entry.score != null &&
    getRankScoreIndex(entry.score) >=
      RANK_SCORES.findIndex(({ rank }) => rank === "SSS"),
  fc: (entry) => entry.combo_flag >= comboFlags.indexOf("fc"),
  ap: (entry) => entry.combo_flag >= comboFlags.indexOf("ap"),
  fdx: (entry) => entry.sync_flag >= syncFlags.indexOf("fdx"),
}

export interface VersionRewardProgress {
  key: VersionRewardKey
  title: string
  achieved: number
  total: number
  // Indexed by difficulty (Basic to Master)
  difficulties: Array<{ achieved: number; total: number }>
}

// Version rewards (e.g. 櫻将 / 櫻極 / 櫻神 / 櫻舞舞) count every active
// Basic to Master chart of the version. maimai and maimai PLUS share the
// 真 rewards, which have no SSS (将) reward.
export const getVersionRewardProgress = (
  entries: ScoreTableEntry[],
  version: number,
): VersionRewardProgress[] => {
  const rewardVersion = version === 0 ? 1 : version
  if (!versionTitles[rewardVersion]) return []
  const rewardEntries = entries.filter(
    (entry) =>
      (rewardVersion === 1
        ? entry.version === 0 || entry.version === 1
        : entry.version === rewardVersion) &&
      entry.active &&
      entry.difficulty <= 3 &&
      !versionTitleExcludes.includes(entry.song_id),
  )
  if (rewardEntries.length === 0) return []
  return versionRewardKeys
    .filter((key) => key !== "sss" || rewardVersion !== 1)
    .map((key) => {
      const difficulties = [0, 1, 2, 3].map(() => ({ achieved: 0, total: 0 }))
      for (const entry of rewardEntries) {
        const difficulty = difficulties[entry.difficulty]
        difficulty.total++
        if (versionRewardAchieved[key](entry)) difficulty.achieved++
      }
      return {
        key,
        title: versionRewardTitle(rewardVersion, key) ?? "",
        achieved: difficulties.reduce((sum, d) => sum + d.achieved, 0),
        total: rewardEntries.length,
        difficulties,
      }
    })
}

export const getGroupTitle = (
  grouping: string,
  group: string | number | boolean | null | undefined,
): string => {
  switch (grouping) {
    case "rating_latest":
      return group ? "新曲" : "舊曲"
    case "category":
      return categories[group as number] ?? ""
    case "version":
      return versions[group as number]
    case "level":
      return `Level ${group}`
  }
  return ""
}

export const getCoverUrl = (songId: string) => {
  return `https://covers.otohi.me/${songId.substring(0, 8)}.webp`
}

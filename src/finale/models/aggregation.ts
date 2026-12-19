import { ResultOf } from "../../graphql"
import { RANK_SCORES, levels } from "./constants"
import { finaleSongsDocument } from "./queries"

export const getChartHash = (instance: {
  // As we cannot restrict null in history tables
  song_id: number
  difficulty: number
}): string => `${instance.song_id}_${instance.difficulty ?? "-1"}`

export const flatSongsResult = (data?: ResultOf<typeof finaleSongsDocument>) =>
  (data?.finale_songs ?? []).flatMap((song) =>
    song.finale_charts.map((chart) => ({
      hash: getChartHash({
        song_id: song.id,
        difficulty: chart.difficulty,
      }),
      song_id: song.id,
      category: song.category,
      english_title: song.english_title,
      title: song.title,
      order: song.order,
      version: song.version,
      active: song.active,
      difficulty: chart.difficulty,
      level: chart.level,
    })),
  )

export type ScoreTableEntry = ReturnType<typeof flatSongsResult>[number] & {
  index: number
  score?: number
  combo_flag: number
  sync_flag: number
  updated_at?: string
}

export const getLevelIndex = (level: string): number =>
  (levels as readonly string[]).indexOf(level)

// The index of the highest rank the score reaches, or -1 below A.
export const getRankScoreIndex = (score: number): number =>
  RANK_SCORES.reduce(
    (curr, rank, idx) => (rank.score <= score ? idx : curr),
    -1,
  )

// Counts of charts reaching each rank and flag, or better.
export const getScoreStats = (
  scores: ScoreTableEntry[],
): { scoreStats: number[]; comboStats: number[]; syncStats: number[] } => {
  const scoreStats = RANK_SCORES.map(
    (_, i) =>
      scores.filter((s) => s.score && getRankScoreIndex(s.score) >= i).length,
  )
  // Index 0 is "no flag"; the stats start at the first flag.
  const comboStats = [1, 2, 3, 4].map(
    (i) => scores.filter((s) => s.combo_flag >= i).length,
  )
  const syncStats = [scores.filter((s) => s.sync_flag >= 1).length]
  return { scoreStats, comboStats, syncStats }
}

const normalizeSearchText = (value: string): string =>
  value.normalize("NFKC").toLocaleLowerCase()

// Matches every word of the query against the Japanese and English titles.
export const matchesSongSearch = (
  entry: Pick<ScoreTableEntry, "title" | "english_title">,
  query: string,
): boolean => {
  const terms = normalizeSearchText(query).trim().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const searchableText = normalizeSearchText(
    `${entry.title}\n${entry.english_title ?? ""}`,
  )
  return terms.every((term) => searchableText.includes(term))
}

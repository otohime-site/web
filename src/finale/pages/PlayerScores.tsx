import { createListCollection } from "@ark-ui/react/select"
import clsx from "clsx"
import saveAs from "file-saver"
import { createParser, useQueryStates } from "nuqs"
import { memo, useCallback, useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { useQuery } from "urql"
import IconMagnify from "~icons/mdi/magnify"
import IconSortVariant from "~icons/mdi/sort-variant"

import { Alert } from "../../common/components/ui/Alert"
import { useMediaQuery } from "../../common/utils/browser"
import { useTable } from "../../common/utils/table"
import { graphql, readFragment } from "../../graphql"
import { DifficultyFolders, Folder } from "../components/Folders"
import { PlayerScoreTable } from "../components/PlayerScoreTable"
import ScoreStats, { StatsSummary } from "../components/ScoreStats"
import ScoresToolbar from "../components/ScoresToolbar"
import {
  ScoreTableEntry,
  flatSongsResult,
  getChartHash,
  getLevelIndex,
  getScoreStats,
  matchesSongSearch,
} from "../models/aggregation"
import {
  categories,
  comboFlags,
  difficulties,
  levels,
  syncFlags,
  versions,
} from "../models/constants"
import { finaleScoresFields } from "../models/fragments"
import { finaleSongsDocument } from "../models/queries"

import layoutClasses from "../../common/components/PlayerLayout.module.css"
import classes from "../../dx_intl/pages/PlayerScores.module.css"

const finaleScoresDocument = graphql(
  `
    query finaleScores($nickname: String!) {
      finale_players(where: { nickname: { _eq: $nickname } }) {
        finale_scores {
          ...finaleScoresFields
        }
      }
    }
  `,
  [finaleScoresFields],
)

const orderings = [
  "index",
  "level",
  "score",
  "combo_flag",
  "sync_flag",
  "updated_at",
] as const
type Ordering = (typeof orderings)[number]

const orderingCollection = createListCollection({
  items: [
    { group: "譜面", value: "index", label: "預設" },
    { group: "譜面", value: "level", label: "樂曲等級" },
    { group: "成績單", value: "score", label: "成績" },
    { group: "成績單", value: "combo_flag", label: "Combo 標記" },
    { group: "成績單", value: "sync_flag", label: "Sync 標記" },
    { group: "成績單", value: "updated_at", label: "分數更新時間" },
  ],
  groupBy: (item) => item.group,
})

// Folders in the URL: `all`, `category-0`, `version-12` or `level13p`.
const getLevelQueryFragment = (level: string): string =>
  level.endsWith("+") ? `${level.slice(0, -1)}p` : level

const serializeFolder = (folder: Folder): string =>
  folder.key === "all"
    ? "all"
    : folder.key === "level"
      ? `level${getLevelQueryFragment(levels[folder.value])}`
      : `${folder.key}-${folder.value}`

const parseFolder = (value: string): Folder | null => {
  if (value === "all") return { key: "all" }
  if (value.startsWith("level")) {
    const index = levels.findIndex(
      (level) => getLevelQueryFragment(level) === value.slice("level".length),
    )
    return index < 0 ? null : { key: "level", value: index }
  }
  const match = /^(category|version)-(\d+)$/.exec(value)
  if (match == null) return null
  const index = Number(match[2])
  const key = match[1] as "category" | "version"
  const count = key === "category" ? categories.length : versions.length
  return index < count ? { key, value: index } : null
}

const DEFAULT_FOLDER: Folder = { key: "category", value: 0 }
const DEFAULT_DIFFICULTY = difficulties.indexOf("Master")

const folderParser = createParser<Folder>({
  parse: parseFolder,
  serialize: serializeFolder,
  eq: (a, b) => serializeFolder(a) === serializeFolder(b),
}).withDefault(DEFAULT_FOLDER)

const difficultyParser = createParser<number | "all">({
  parse: (value) => {
    if (value === "all") return value
    if (!/^\d+$/.test(value)) return null
    const difficulty = Number(value)
    return difficulty < difficulties.length ? difficulty : null
  },
  serialize: String,
}).withDefault(DEFAULT_DIFFICULTY)

const searchParser = createParser<string>({
  parse: (value) => (value.trim() === "" ? null : value),
  serialize: String,
}).withDefault("")

// `sort=updated_at` sorts ascending; a leading `-` sorts descending.
// Without it, charts keep the song order.
const sortParser = createParser<{ key: Ordering; desc: boolean }>({
  parse: (value) => {
    const desc = value.startsWith("-")
    const key = desc ? value.slice(1) : value
    return (orderings as readonly string[]).includes(key)
      ? { key: key as Ordering, desc }
      : null
  },
  serialize: ({ key, desc }) => `${desc ? "-" : ""}${key}`,
  eq: (a, b) => a.key === b.key && a.desc === b.desc,
})

const scoreQueryParsers = {
  folder: folderParser,
  difficulty: difficultyParser,
  search: searchParser,
  sort: sortParser,
}

const getFolderTitle = (folder: Folder): string => {
  switch (folder.key) {
    case "all":
      return "全曲"
    case "category":
      return categories[folder.value] ?? ""
    case "version":
      return versions[folder.value] ?? ""
    case "level":
      return `Lv ${levels[folder.value]}`
  }
}

const PlayerScores = memo(function PlayerScores({
  nickname,
  updatedAt,
  toolbarContainer,
}: {
  nickname: string
  // When the score table last changed, for the CSV's file name.
  updatedAt?: string | null
  toolbarContainer: HTMLDivElement | null
}) {
  const [scoresResult] = useQuery({
    query: finaleScoresDocument,
    variables: { nickname },
  })
  const [songsResult] = useQuery({ query: finaleSongsDocument })
  const flattedEntries = useMemo(
    () => flatSongsResult(songsResult.data),
    [songsResult],
  )
  const allEntries = useMemo(() => {
    if (scoresResult.data == null) return []
    const scores =
      readFragment(
        finaleScoresFields,
        scoresResult.data.finale_players[0]?.finale_scores ?? [],
      ) ?? []
    const scoresMap = new Map(
      scores.map((score) => [getChartHash(score), score]),
    )
    return flattedEntries.map<ScoreTableEntry>((entry, index) => {
      const score = scoresMap.get(entry.hash)
      return {
        index,
        ...entry,
        score: score?.score,
        combo_flag: comboFlags.indexOf(score?.combo_flag ?? ""),
        sync_flag: syncFlags.indexOf(score?.sync_flag ?? ""),
        updated_at: score?.start ?? undefined,
      }
    })
  }, [flattedEntries, scoresResult.data])

  const [scoreQuery, setScoreQuery] = useQueryStates(scoreQueryParsers)
  const { folder, search, sort } = scoreQuery
  const folderDifficulty =
    scoreQuery.difficulty === "all" ? null : scoreQuery.difficulty
  // Category and version folders show one difficulty (or every one);
  // a level folder already spans them.
  const difficultyFolderActive =
    folder.key === "category" || folder.key === "version"
  const ordering: Ordering = sort?.key ?? "index"
  const orderingDesc = sort?.desc ?? false
  // The default sort leaves the URL without `sort`.
  const setSort = (key: Ordering, desc: boolean) =>
    void setScoreQuery(
      { sort: key === "index" && !desc ? null : { key, desc } },
      { history: "replace" },
    )
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [includeInactive, setIncludeInactive] = useState(false)
  const [allSongs, setAllSongs] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [expandedHash, setExpandedHash] = useState<string | null>(null)

  const folderEntries = useMemo(
    () => allEntries.filter((entry) => includeInactive || entry.active),
    [allEntries, includeInactive],
  )
  const inFolder = useCallback(
    (entry: ScoreTableEntry) => {
      switch (folder.key) {
        case "all":
          return true
        case "level":
          return getLevelIndex(entry.level) === folder.value
        default:
          return (
            entry[folder.key] === folder.value &&
            (folderDifficulty == null || entry.difficulty === folderDifficulty)
          )
      }
    },
    [folder, folderDifficulty],
  )
  const filterFn = useCallback(
    (entry: ScoreTableEntry) =>
      inFolder(entry) && matchesSongSearch(entry, search),
    [inFolder, search],
  )
  const tableOrdering = useMemo(
    () => [{ key: ordering, desc: orderingDesc }],
    [ordering, orderingDesc],
  )
  // Folders spanning difficulties list a difficulty's charts together.
  const byDifficulty = folder.key === "level" || folderDifficulty == null
  const sortingFns = useMemo(
    () => ({
      index: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        byDifficulty && a.difficulty !== b.difficulty
          ? a.difficulty - b.difficulty
          : a.index - b.index,
      level: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        getLevelIndex(a.level) - getLevelIndex(b.level),
      updated_at: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        (a.updated_at != null ? Date.parse(a.updated_at) : 0) -
        (b.updated_at != null ? Date.parse(b.updated_at) : 0),
    }),
    [byDifficulty],
  )
  const table = useTable({
    data: allEntries,
    ordering: tableOrdering,
    includeInactive,
    sortingFns,
    filterFn,
  })

  const folderTitle = getFolderTitle(folder)
  const searchActive = search.trim() !== ""
  // Search stays in the folder; count the songs it finds outside, so the
  // user can widen it to every song.
  const hiddenSearchSongCount = useMemo(() => {
    if (!searchActive || folder.key === "all") return 0
    const shownSongs = new Set(table.entries.map((entry) => entry.song_id))
    const hiddenSongs = new Set<number>()
    for (const entry of folderEntries) {
      if (!shownSongs.has(entry.song_id) && matchesSongSearch(entry, search)) {
        hiddenSongs.add(entry.song_id)
      }
    }
    return hiddenSongs.size
  }, [folder.key, folderEntries, search, searchActive, table.entries])

  const statsUseAllSongs = folder.key === "all" || allSongs
  const statsEntries = statsUseAllSongs ? folderEntries : table.entries
  const stats = useMemo(() => getScoreStats(statsEntries), [statsEntries])

  // Phones keep sorting in the settings popover; a sort other than the
  // default is spelled out above the table, and opens the popover.
  const sortInPopover = useMediaQuery("(max-width: 720px)")
  const sortHint =
    sortInPopover && sort != null
      ? `依 ${
          orderingCollection.items.find((item) => item.value === ordering)
            ?.label ?? ordering
        } ${orderingDesc ? "降冪" : "升冪"}排序`
      : null

  // Every chart, whatever the folder, search or settings: one row each,
  // with the codes and their names, like the DX CSV.
  const downloadCSV = useCallback(async (): Promise<void> => {
    const papa = await import("papaparse")
    const updatedAtStr =
      updatedAt != null ? new Date(updatedAt).toISOString().split("T")[0] : ""
    const data = allEntries.map((entry) => ({
      category: entry.category,
      category_repr: categories[entry.category] ?? "",
      order: entry.order,
      title: entry.title,
      english_title: entry.english_title ?? "",
      active: entry.active ? "Y" : "N",
      version: entry.version,
      version_repr: versions[entry.version] ?? "",
      difficulty: entry.difficulty,
      difficulty_repr: difficulties[entry.difficulty] ?? "",
      level: entry.level,
      score: entry.score != null ? entry.score.toFixed(2) : "",
      combo_flag: comboFlags[entry.combo_flag] ?? "",
      sync_flag: syncFlags[entry.sync_flag] ?? "",
    }))
    saveAs(
      new Blob([String.fromCharCode(0xfeff), papa.unparse(data)], {
        type: "text/csv; charset=utf-8",
      }),
      `${nickname} - ${updatedAtStr}.csv`,
    )
  }, [allEntries, nickname, updatedAt])

  const handleChartToggle = useCallback((hash: string) => {
    setExpandedHash((current) => (current === hash ? null : hash))
  }, [])

  if (scoresResult.error != null || songsResult.error != null) {
    return <Alert severity="error">發生錯誤，請重試。</Alert>
  }
  if (scoresResult.data == null || songsResult.data == null) {
    return null
  }

  const toolbar = (
    <ScoresToolbar
      filterTitle={folderTitle}
      count={table.entries.length}
      folderEntries={folderEntries}
      folder={folder}
      folderDifficulty={folderDifficulty}
      onFolderChange={(nextFolder) =>
        void setScoreQuery({ folder: nextFolder })
      }
      search={search}
      onSearchChange={(nextSearch) =>
        void setScoreQuery(
          { search: nextSearch.trim() === "" ? null : nextSearch },
          { history: "replace" },
        )
      }
      orderingCollection={orderingCollection}
      ordering={ordering}
      orderingDesc={orderingDesc}
      onOrderingChange={(key) => setSort(key as Ordering, orderingDesc)}
      onOrderingDescChange={(desc) => setSort(ordering, desc)}
      settingsOpen={settingsOpen}
      onSettingsOpenChange={setSettingsOpen}
      includeInactive={includeInactive}
      onIncludeInactiveChange={setIncludeInactive}
      onDownloadCSV={() => void downloadCSV()}
    />
  )

  return (
    <>
      {toolbarContainer == null
        ? null
        : createPortal(toolbar, toolbarContainer)}
      <div
        className={clsx(
          layoutClasses["player-container"],
          classes["scores-layout"],
        )}
      >
        <div className={classes.sidebar}>
          <StatsSummary
            title={allSongs && folder.key !== "all" ? "全曲" : undefined}
            count={statsEntries.length}
            stats={stats}
            open={statsOpen}
            onOpenChange={setStatsOpen}
            controls="player-score-stats-panel"
          />
          <div
            id="player-score-stats-panel"
            className={classes["stats-panel"]}
            data-open={statsOpen || undefined}
          >
            <ScoreStats
              title={statsUseAllSongs ? "全曲" : folderTitle}
              count={statsEntries.length}
              stats={stats}
              allSongs={allSongs}
              onAllSongsChange={folder.key === "all" ? undefined : setAllSongs}
            />
          </div>
        </div>
        <div>
          <section
            aria-label="成績表"
            className={clsx("card", classes["table-card"])}
          >
            {difficultyFolderActive ||
            sortHint != null ||
            hiddenSearchSongCount > 0 ? (
              <div className={classes["table-caption"]}>
                {difficultyFolderActive ? (
                  <DifficultyFolders
                    difficulty={folderDifficulty}
                    onDifficultyChange={(difficulty) =>
                      void setScoreQuery({ difficulty: difficulty ?? "all" })
                    }
                  />
                ) : null}
                {sortHint != null ? (
                  <p className={classes["sort-hint"]}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setSettingsOpen(true)}
                    >
                      <IconSortVariant aria-hidden /> {sortHint}
                    </button>
                  </p>
                ) : null}
                {hiddenSearchSongCount > 0 ? (
                  <p className={classes["search-scope"]}>
                    {table.entries.length === 0
                      ? `「${folderTitle}」中找不到符合「${search.trim()}」的譜面，全曲中有 ${hiddenSearchSongCount} 首符合。`
                      : `「${folderTitle}」之外還有 ${hiddenSearchSongCount} 首符合「${search.trim()}」的歌曲。`}
                    <button
                      type="button"
                      onClick={() =>
                        void setScoreQuery({ folder: { key: "all" } })
                      }
                    >
                      <IconMagnify aria-hidden /> 在全曲中搜尋
                    </button>
                  </p>
                ) : null}
              </div>
            ) : null}
            {table.entries.length === 0 && hiddenSearchSongCount === 0 ? (
              <p className={classes["empty-table"]}>
                {searchActive
                  ? `找不到符合「${search.trim()}」的譜面。`
                  : "這個資料夾中沒有譜面。"}
              </p>
            ) : null}
            <PlayerScoreTable
              table={table.entries}
              showUpdatedAt={ordering === "updated_at"}
              expandedHash={expandedHash}
              onChartToggle={handleChartToggle}
            />
          </section>
        </div>
      </div>
    </>
  )
})

export default PlayerScores

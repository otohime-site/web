import { Dialog } from "@ark-ui/react/dialog"
import { Portal } from "@ark-ui/react/portal"
import { Select, createListCollection } from "@ark-ui/react/select"
import { Toggle } from "@ark-ui/react/toggle"
import clsx from "clsx"
import saveAs from "file-saver"
import { createMultiParser, createParser, useQueryStates } from "nuqs"
import {
  type CSSProperties,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { useQuery } from "urql"
import IconArrowDown from "~icons/mdi/arrow-down"
import IconArrowUp from "~icons/mdi/arrow-up"
import IconCheckCircle from "~icons/mdi/check-circle"
import IconClose from "~icons/mdi/close"
import IconFileDownload from "~icons/mdi/file-download"
import IconFolder from "~icons/mdi/folder"
import IconImage from "~icons/mdi/image"
import IconMagnify from "~icons/mdi/magnify"
import IconSortVariant from "~icons/mdi/sort-variant"

import { Alert } from "../../common/components/ui/Alert"
import { SelectContainer } from "../../common/components/ui/SelectContainer"
import { Switch } from "../../common/components/ui/Switch"
import { useTable } from "../../common/utils/table"
import { graphql, readFragment } from "../../graphql"
import AdvancedFilter from "../components/AdvancedFilter"
import { ComboFlag, DxStarFlag, SyncFlag } from "../components/Flags"
import Folders, { DifficultyFolders } from "../components/Folders"
import type { RatingImageInfo } from "../components/PlayerRatingCanvas"
import PlayerRatingImage from "../components/PlayerRatingImage"
import {
  PlayerScoreTable,
  getValueColumn,
} from "../components/PlayerScoreTable"
import {
  ESTIMATED_INTERNAL_LV,
  ScoreTableEntry,
  flatSongsResult,
  getChartHash,
  getDxScoreFields,
  getRating,
  getScoreStats,
  getVersionRewardProgress,
} from "../models/aggregation"
import {
  DX_STAR_BORDERS,
  type Difficulty,
  RANK_SCORES,
  RATING_NEW_COUNT,
  RATING_OLD_COUNT,
  categories,
  comboFlags,
  difficulties,
  difficultyShortNames,
  getClosestRatingTarget,
  levelCompareKey,
  levels,
  syncFlags,
  versionTitleExcludes,
  versions,
} from "../models/constants"
import {
  Condition,
  DEFAULT_FILTER,
  EMPTY_FILTER,
  INTERNAL_LV_MAX,
  INTERNAL_LV_MIN,
  SCORE_MAX,
  SCORE_MIN,
  ScoreFilter,
  ValuesConditionKey,
  filterEntry,
  filterEntryConditions,
  getConditionsTitle,
  getFilterTitle,
  isEffectiveCondition,
  matchesSongSearch,
  valueOptions,
} from "../models/filter"
import { dxIntlScoresFields } from "../models/fragments"
import { dxIntlSongsDocument } from "../models/queries"

import layoutClasses from "../../common/components/PlayerLayout.module.css"
import playerClasses from "./Player.module.css"
import classes from "./PlayerScores.module.css"

type FolderQuery =
  | "rating-new"
  | "rating-old"
  | "filters"
  | "all"
  | `category-${number}`
  | `version-${number}`
  | `level${LevelQueryFragment}`

type LevelQueryFragment<Level extends string = (typeof levels)[number]> =
  Level extends `${infer Value}+` ? `${Value}p` : Level

type FolderDifficulty = number | "all"

const orderings = [
  "index",
  "level",
  "internal_lv",
  "score",
  "rating",
  "combo_flag",
  "sync_flag",
  "dx_score",
  "updated_at",
  "sss_rate",
  "fc_rate",
  "ap_rate",
  "rating_group_average",
  "rating_group_difference",
] as const
type Ordering = (typeof orderings)[number]
const ratingGroupOrderings: readonly Ordering[] = [
  "rating_group_average",
  "rating_group_difference",
]

const dxIntlScoresDocument = graphql(
  `
    query dxIntlScores($nickname: String!) {
      dx_intl_players(where: { nickname: { _eq: $nickname } }) {
        dx_intl_scores {
          ...dxIntlScoresFields
        }
      }
    }
  `,
  [dxIntlScoresFields],
)

const dxIntlScorePerRatingGroupDocument = graphql(`
  query dxIntlPlayerScorePerRatingGroup($ratingTarget: Int!) {
    dx_intl_score_per_rating_group(
      where: { rating_target: { _eq: $ratingTarget } }
    ) {
      song_id
      deluxe
      difficulty
      average_score
    }
  }
`)

const DEFAULT_FOLDER: FolderQuery = "rating-new"
const DEFAULT_FOLDER_DIFFICULTY = difficulties.indexOf("Master")

const getLevelQueryFragment = (
  level: (typeof levels)[number],
): LevelQueryFragment =>
  (level.endsWith("+") ? `${level.slice(0, -1)}p` : level) as LevelQueryFragment

const getLevelIndex = (fragment: string): number =>
  levels.findIndex((level) => getLevelQueryFragment(level) === fragment)

const isFolderValue = (value: string): value is FolderQuery => {
  if (
    value === "rating-new" ||
    value === "rating-old" ||
    value === "filters" ||
    value === "all"
  ) {
    return true
  }
  if (value.startsWith("level")) {
    return levels.some(
      (level) => value === `level${getLevelQueryFragment(level)}`,
    )
  }
  const match = /^(category|version)-(\d+)$/.exec(value)
  if (match == null) return false
  const index = Number(match[2])
  switch (match[1]) {
    case "category":
      return valueOptions.category.some((option) => option.value === index)
    case "version":
      return index >= 0 && index < versions.length
    default:
      return false
  }
}

const folderParser = createParser<FolderQuery>({
  parse: (value) => (isFolderValue(value) ? value : null),
  serialize: String,
}).withDefault(DEFAULT_FOLDER)

const folderDifficultyParser = createParser<FolderDifficulty>({
  parse: (value) => {
    if (value === "all") return value
    if (!/^\d+$/.test(value)) return null
    const difficulty = Number(value)
    return Number.isInteger(difficulty) &&
      difficulty >= 0 &&
      difficulty < difficulties.length
      ? difficulty
      : null
  },
  serialize: String,
}).withDefault(DEFAULT_FOLDER_DIFFICULTY)

const valueConditionPrefixes: Record<ValuesConditionKey, string> = {
  category: "category",
  version: "version",
  deluxe: "variant",
  difficulty: "difficulty",
  combo_flag: "combo",
  sync_flag: "sync",
}

const deluxeFragments = ["std", "dx"] as const
const difficultyFragments = ["bsc", "adv", "exp", "mas", "rem"] as const

const getConditionValueFragment = (
  key: ValuesConditionKey,
  value: number,
): string => {
  switch (key) {
    case "category":
    case "version":
      return `${value}`
    case "deluxe":
      return deluxeFragments[value] ?? ""
    case "difficulty":
      return difficultyFragments[value] ?? ""
    case "combo_flag": {
      const flag = comboFlags[value]
      return flag === "" ? "none" : (flag?.replace("+", "p") ?? "")
    }
    case "sync_flag": {
      const flag = syncFlags[value]
      return flag === ""
        ? "none"
        : flag === "s"
          ? "sync"
          : (flag?.replace("+", "p") ?? "")
    }
  }
}

const getConditionValue = (
  key: ValuesConditionKey,
  fragment: string,
): number | null =>
  valueOptions[key].find(
    ({ value }) => getConditionValueFragment(key, value) === fragment,
  )?.value ?? null

const serializeCondition = (condition: Condition): string => {
  switch (condition.key) {
    case "level":
      return `level-${getLevelQueryFragment(levels[condition.range[0]])}~${getLevelQueryFragment(levels[condition.range[1]])}`
    case "internal_lv":
      return `internal-lv-${condition.range[0].toFixed(1)}~${condition.range[1].toFixed(1)}`
    case "score":
      return `score-${condition.range[0].toFixed(1)}~${condition.range[1].toFixed(1)}`
    default: {
      const separator = condition.key === "category" ? "" : "."
      const values = condition.values
        .map((value) => getConditionValueFragment(condition.key, value))
        .join(separator)
      return `${valueConditionPrefixes[condition.key]}-${values}`
    }
  }
}

const parseRange = <T,>(
  value: string,
  parseBound: (bound: string) => T | null,
): [T, T] | null => {
  const bounds = value.split("~")
  if (bounds.length !== 2) return null
  const start = parseBound(bounds[0])
  const end = parseBound(bounds[1])
  return start == null || end == null ? null : [start, end]
}

const parseValuesCondition = (
  key: ValuesConditionKey,
  value: string,
): Condition | null => {
  const fragments =
    value === "" ? [] : key === "category" ? [...value] : value.split(".")
  const values = fragments.map((fragment) => getConditionValue(key, fragment))
  if (values.some((item) => item == null)) return null
  return { key, values: [...new Set(values as number[])] }
}

const parseCondition = (value: string): Condition | null => {
  if (value.startsWith("level-")) {
    const range = parseRange(value.slice("level-".length), (bound) => {
      const index = getLevelIndex(bound)
      return index < 0 ? null : index
    })
    return range == null || range[0] > range[1] ? null : { key: "level", range }
  }
  if (value.startsWith("internal-lv-")) {
    const range = parseRange(value.slice("internal-lv-".length), (bound) => {
      if (!/^\d+\.\d$/.test(bound)) return null
      const internalLevel = Number(bound)
      return internalLevel >= INTERNAL_LV_MIN &&
        internalLevel <= INTERNAL_LV_MAX
        ? internalLevel
        : null
    })
    return range == null || range[0] > range[1]
      ? null
      : { key: "internal_lv", range }
  }
  if (value.startsWith("score-")) {
    const range = parseRange(value.slice("score-".length), (bound) => {
      if (!/^\d+(?:\.\d)?$/.test(bound)) return null
      const score = Number(bound)
      return score >= SCORE_MIN && score <= SCORE_MAX ? score : null
    })
    return range == null || range[0] > range[1] ? null : { key: "score", range }
  }
  for (const [key, prefix] of Object.entries(valueConditionPrefixes) as Array<
    [ValuesConditionKey, string]
  >) {
    if (value.startsWith(`${prefix}-`)) {
      return parseValuesCondition(key, value.slice(prefix.length + 1))
    }
  }
  return null
}

// Advanced conditions use one readable, repeatable query parameter each:
// filter=level-9p~14&filter=category-2345.
const conditionsParser = createMultiParser<Condition[]>({
  parse: (values) => {
    const conditions = new Map<Condition["key"], Condition>()
    for (const value of values) {
      const condition = parseCondition(value)
      if (condition != null) conditions.set(condition.key, condition)
    }
    return conditions.size === 0 ? null : [...conditions.values()]
  },
  serialize: (conditions) => conditions.map(serializeCondition),
  eq: (a, b) =>
    a.length === b.length &&
    a.every(
      (condition, index) =>
        serializeCondition(condition) === serializeCondition(b[index]),
    ),
}).withDefault([])

const searchParser = createParser<string>({
  parse: (value) => (value.trim() === "" ? null : value),
  serialize: String,
}).withDefault("")

interface SortQuery {
  key: Ordering
  desc: boolean
}

// `sort=updated_at` sorts ascending; a leading `-` sorts descending.
const sortParser = createParser<SortQuery>({
  parse: (value) => {
    const desc = value.startsWith("-")
    const key = desc ? value.slice(1) : value
    return (orderings as readonly string[]).includes(key)
      ? { key: key as Ordering, desc }
      : null
  },
  serialize: ({ key, desc }) => `${desc ? "-" : ""}${key}`,
  eq: (a, b) => a.key === b.key && a.desc === b.desc,
}).withDefault({ key: "index", desc: false })

const scoreQueryParsers = {
  folder: folderParser,
  filter: conditionsParser,
  difficulty: folderDifficultyParser,
  search: searchParser,
  sort: sortParser,
}

const getOrderingCollection = (ratingGroupTarget?: number) =>
  createListCollection({
    items: [
      { group: "譜面", value: "index", label: "預設" },
      { group: "譜面", value: "level", label: "樂曲等級" },
      { group: "譜面", value: "internal_lv", label: "譜面定數" },
      { group: "成績單", value: "score", label: "成績" },
      { group: "成績單", value: "rating", label: "Rating 分數" },
      { group: "成績單", value: "combo_flag", label: "Combo 標記" },
      { group: "成績單", value: "sync_flag", label: "Sync 標記" },
      { group: "成績單", value: "dx_score", label: "DX 分數" },
      { group: "成績單", value: "updated_at", label: "分數更新時間" },
      { group: "玩家統計", value: "sss_rate", label: "SSS Rate" },
      { group: "玩家統計", value: "fc_rate", label: "FC Rate" },
      { group: "玩家統計", value: "ap_rate", label: "AP Rate" },
      ...(ratingGroupTarget != null
        ? [
            {
              group: "玩家統計",
              value: "rating_group_average",
              label: `${ratingGroupTarget} 平均`,
            },
            {
              group: "玩家統計",
              value: "rating_group_difference",
              label: `${ratingGroupTarget} 平均差距`,
            },
          ]
        : []),
    ],
    groupBy: (item) => item.group,
  })

const getFolderFilter = (
  folder: FolderQuery,
  difficulty: number | null,
): ScoreFilter => {
  if (folder === "rating-new") return DEFAULT_FILTER
  if (folder === "rating-old") {
    return { ...EMPTY_FILTER, rating_latest: false }
  }
  if (folder.startsWith("level")) {
    const index = getLevelIndex(folder.slice("level".length))
    return { ...EMPTY_FILTER, level: index < 0 ? [] : [index] }
  }
  const match = /^(category|version)-(\d+)$/.exec(folder)
  if (match == null) return EMPTY_FILTER
  const value = Number(match[2])
  const difficultyFilter =
    (match[1] === "category" || match[1] === "version") && difficulty != null
      ? [difficulty]
      : []
  return {
    ...EMPTY_FILTER,
    [match[1]]: [value],
    difficulty: difficultyFilter,
  }
}

const getFolderQuery = (filter: ScoreFilter): FolderQuery => {
  if (filter.rating_latest != null) {
    return filter.rating_latest ? "rating-new" : "rating-old"
  }
  if (filter.category.length > 0) return `category-${filter.category[0]}`
  if (filter.version.length > 0) return `version-${filter.version[0]}`
  if (filter.level.length > 0) {
    const level = levels[filter.level[0]]
    return level == null
      ? DEFAULT_FOLDER
      : `level${getLevelQueryFragment(level)}`
  }
  return DEFAULT_FOLDER
}

interface PlayerScoresProps {
  nickname: string
  rating: number
  ratingLegacy: boolean
  updatedAt?: string | null
  toolbarContainer: HTMLDivElement | null
  // The rating image dialog is owner-only; only owners get the record
  // details needed to render it. The snapshot metadata is filled in here.
  ownsScoreTable: boolean
  ratingImage: Omit<RatingImageInfo, "updatedDate" | "versionName">
}

const PlayerScores = memo(function PlayerScores({
  nickname,
  rating,
  ratingLegacy,
  updatedAt,
  toolbarContainer,
  ownsScoreTable,
  ratingImage,
}: PlayerScoresProps) {
  const [scoresResult] = useQuery({
    query: dxIntlScoresDocument,
    variables: { nickname },
  })
  const [songsResult] = useQuery({ query: dxIntlSongsDocument })
  const ratingGroupTarget = getClosestRatingTarget(rating)
  const orderingCollection = useMemo(
    () => getOrderingCollection(ratingLegacy ? undefined : ratingGroupTarget),
    [ratingGroupTarget, ratingLegacy],
  )
  const [ratingGroupResult] = useQuery({
    query: dxIntlScorePerRatingGroupDocument,
    variables: { ratingTarget: ratingGroupTarget },
    pause: ratingLegacy,
  })
  const flattedEntries = useMemo(
    () => flatSongsResult(songsResult.data),
    [songsResult],
  )
  // Used to get rating in a reliable way during major version updates.
  const maxVersion = useMemo(
    () => Math.max(...flattedEntries.map((entry) => entry.version)),
    [flattedEntries],
  )
  // CiRCLE had two rating differences:
  // * "Latest songs" includes songs from the most recent two versions.
  // * All Perfect adds 1 point to Rating.
  const afterCircle = useMemo(() => maxVersion >= 25, [maxVersion])
  const { scoreTable: allEntries, chartInconsistency } = useMemo(() => {
    if (scoresResult.data == null) {
      return { scoreTable: [], chartInconsistency: false }
    }
    const scores =
      readFragment(
        dxIntlScoresFields,
        scoresResult.data.dx_intl_players[0]?.dx_intl_scores ?? [],
      ) ?? []
    const scoresMap = new Map(
      scores.map((score) => [getChartHash(score), score]),
    )
    const ratingGroupAverageMap = new Map(
      (ratingLegacy
        ? []
        : (ratingGroupResult.data?.dx_intl_score_per_rating_group ?? [])
      ).flatMap((entry) =>
        entry.song_id == null ||
        entry.deluxe == null ||
        entry.difficulty == null ||
        entry.average_score == null
          ? []
          : [
              [
                getChartHash({
                  song_id: entry.song_id,
                  deluxe: entry.deluxe,
                  difficulty: entry.difficulty,
                }),
                Number(entry.average_score),
              ] as const,
            ],
      ),
    )
    const scoreTable = flattedEntries.map<ScoreTableEntry>((entry, index) => {
      const score = scoresMap.get(entry.hash)
      const ratingGroupAverage = ratingGroupAverageMap.get(entry.hash)
      scoresMap.delete(entry.hash)
      return {
        index,
        ...entry,
        score: score?.score,
        combo_flag: comboFlags.indexOf(score?.combo_flag ?? ""),
        sync_flag: syncFlags.indexOf(score?.sync_flag ?? ""),
        ...getDxScoreFields({
          dx_score: score?.dx_score ?? undefined,
          max_dx_score: score?.max_dx_score ?? undefined,
        }),
        updated_at: score?.updated_at ?? undefined,
        rating_group_average: ratingGroupAverage,
        rating_group_difference:
          score?.score != null && ratingGroupAverage != null
            ? score.score - ratingGroupAverage
            : undefined,
        rating_latest: afterCircle
          ? entry.version >= maxVersion - 1
          : entry.version === maxVersion,
        rating: score?.score
          ? getRating(
              entry.internal_lv ?? ESTIMATED_INTERNAL_LV[entry.level],
              score.score,
              afterCircle &&
                (score.combo_flag === "ap" || score.combo_flag === "ap+"),
            )
          : 0,
        rating_listed: false,
        rating_used: false,
      }
    })
    const oldRanks = new Map(
      scoreTable
        .filter((entry) => !entry.rating_latest && entry.active)
        .sort((a, b) => b.rating - a.rating)
        .map((entry, index) => [entry.hash, index + 1]),
    )
    const newRanks = new Map(
      scoreTable
        .filter((entry) => entry.rating_latest && entry.active)
        .sort((a, b) => b.rating - a.rating)
        .map((entry, index) => [entry.hash, index + 1]),
    )
    scoreTable.forEach((entry) => {
      entry.old_rank = oldRanks.get(entry.hash)
      entry.new_rank = newRanks.get(entry.hash)
      entry.rating_listed =
        entry.rating > 0 &&
        ((entry.new_rank ?? Infinity) <= RATING_NEW_COUNT * 2 ||
          (entry.old_rank ?? Infinity) <= RATING_OLD_COUNT * 2)
      entry.rating_used =
        entry.rating > 0 &&
        ((entry.new_rank ?? Infinity) <= RATING_NEW_COUNT ||
          (entry.old_rank ?? Infinity) <= RATING_OLD_COUNT)
    })
    // Remaining scores indicate that the score and song data are out of sync.
    return { scoreTable, chartInconsistency: scoresMap.size > 0 }
  }, [
    afterCircle,
    flattedEntries,
    maxVersion,
    ratingGroupResult.data,
    ratingLegacy,
    scoresResult.data,
  ])

  const [scoreQuery, setScoreQuery] = useQueryStates(scoreQueryParsers)
  const {
    folder,
    filter: conditions,
    difficulty: difficultyQuery,
    search: songSearch,
    sort,
  } = scoreQuery
  const advanced = folder === "filters" || folder === "all"
  const showAll = folder === "all"
  const folderDifficulty = difficultyQuery === "all" ? null : difficultyQuery
  const filter = useMemo(
    () => getFolderFilter(folder, folderDifficulty),
    [folder, folderDifficulty],
  )

  // Rating group orderings are unavailable for legacy ratings, so a shared
  // URL carrying one falls back to the default ordering.
  const ordering: Ordering =
    ratingLegacy && ratingGroupOrderings.includes(sort.key) ? "index" : sort.key
  const orderingDesc = sort.desc
  const setOrdering = useCallback(
    (key: Ordering) =>
      void setScoreQuery(
        { sort: { key, desc: orderingDesc } },
        { history: "replace" },
      ),
    [orderingDesc, setScoreQuery],
  )
  const setOrderingDesc = useCallback(
    (desc: boolean) =>
      void setScoreQuery(
        { sort: { key: ordering, desc } },
        { history: "replace" },
      ),
    [ordering, setScoreQuery],
  )
  const [includeInactive, setIncludeInactive] = useState(false)
  const [showCover, setShowCover] = useState(true)
  const [allSongs, setAllSongs] = useState(false)
  const [expandedHash, setExpandedHash] = useState<string | null>(null)
  const [ratingImageOpen, setRatingImageOpen] = useState(false)
  const [foldersOpen, setFoldersOpen] = useState(false)

  // Old or hand-edited URLs can combine mutually exclusive states. Remove
  // stale conditions so normal folders and folder=all stay deterministic.
  useEffect(() => {
    if ((!advanced || showAll) && conditions.length > 0) {
      void setScoreQuery({ filter: null }, { history: "replace" })
    }
  }, [advanced, conditions.length, setScoreQuery, showAll])

  const hasEffectiveConditions = conditions.some(isEffectiveCondition)
  const conditionsActive = hasEffectiveConditions || showAll
  const ratingFolder = !advanced && filter.rating_latest != null
  const ratingCount = ratingFolder
    ? filter.rating_latest
      ? RATING_NEW_COUNT
      : RATING_OLD_COUNT
    : null
  const latestRatingVersions = [maxVersion - 1, maxVersion].map(
    (version) => versions[version] ?? `版本 ${version}`,
  )
  // The record details come from the parent; the snapshot metadata is derived
  // from data this page already has.
  const ratingImageInfo: RatingImageInfo = useMemo(
    () => ({
      ...ratingImage,
      updatedDate:
        updatedAt != null
          ? new Date(updatedAt).toISOString().split("T")[0]
          : undefined,
      versionName: Number.isFinite(maxVersion)
        ? (versions[maxVersion] ?? `版本 ${maxVersion}`)
        : undefined,
    }),
    [ratingImage, updatedAt, maxVersion],
  )
  const difficultyFolderActive =
    !advanced && (filter.category.length > 0 || filter.version.length > 0)

  const folderEntries = useMemo(
    () => allEntries.filter((entry) => includeInactive || entry.active),
    [allEntries, includeInactive],
  )
  const filterFn = useCallback(
    (entry: ScoreTableEntry) =>
      matchesSongSearch(entry, songSearch) &&
      (advanced
        ? showAll ||
          (conditionsActive && filterEntryConditions(entry, conditions))
        : filterEntry(entry, filter)),
    [advanced, conditions, conditionsActive, filter, showAll, songSearch],
  )
  const levelFiltered = advanced
    ? conditions.some(
        (condition) =>
          condition.key === "level" || condition.key === "internal_lv",
      )
    : filter.level.length > 0
  const tableOrdering = useMemo<
    Array<{ key: keyof ScoreTableEntry; desc: boolean }>
  >(
    () =>
      ratingFolder
        ? [
            { key: "old_rank", desc: false },
            { key: "new_rank", desc: false },
          ]
        : [{ key: ordering, desc: orderingDesc }],
    [ordering, orderingDesc, ratingFolder],
  )
  const sortingFns = useMemo(
    () => ({
      index: (a: ScoreTableEntry, b: ScoreTableEntry) => {
        if (levelFiltered) {
          const internalLvA = a.internal_lv ?? levelCompareKey[a.level]
          const internalLvB = b.internal_lv ?? levelCompareKey[b.level]
          return internalLvA !== internalLvB
            ? internalLvA - internalLvB
            : a.index !== b.index
              ? a.index - b.index
              : a.difficulty - b.difficulty
        }
        return a.index - b.index
      },
      level: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        levels.indexOf(a.level) - levels.indexOf(b.level),
      internal_lv: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        (a.internal_lv ?? levelCompareKey[a.level]) -
        (b.internal_lv ?? levelCompareKey[b.level]),
      // By the rate, as raw DX scores mostly follow the note count.
      // Charts without a DX score count as lowest, so they come last in
      // descending order and first in ascending order.
      dx_score: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        (a.dx_score_rate ?? -1) - (b.dx_score_rate ?? -1) ||
        (a.dx_score ?? -1) - (b.dx_score ?? -1),
      updated_at: (a: ScoreTableEntry, b: ScoreTableEntry) =>
        (a.updated_at != null ? Date.parse(a.updated_at) : 0) -
        (b.updated_at != null ? Date.parse(b.updated_at) : 0),
    }),
    [levelFiltered],
  )
  const table = useTable({
    data: allEntries,
    ordering: tableOrdering,
    includeInactive,
    sortingFns,
    filterFn,
  })

  const filterTitle = advanced
    ? showAll
      ? "全曲"
      : conditionsActive
        ? getConditionsTitle(conditions)
        : "未指定條件"
    : getFilterTitle(filter)
  const folderButtonTitle =
    filter.rating_latest == null
      ? filterTitle
      : `Rating 組成 (${filter.rating_latest ? "新曲" : "舊曲"})`
  // Search stays scoped to the current folder; count the matching songs that
  // the folder hides so the user can widen the search to every song.
  const searchActive = songSearch.trim() !== ""
  const hiddenSearchSongCount = useMemo(() => {
    if (!searchActive || showAll) return 0
    const shownSongs = new Set(table.entries.map((entry) => entry.song_id))
    const hiddenSongs = new Set<string>()
    for (const entry of allEntries) {
      if (
        (includeInactive || entry.active) &&
        !shownSongs.has(entry.song_id) &&
        matchesSongSearch(entry, songSearch)
      ) {
        hiddenSongs.add(entry.song_id)
      }
    }
    return hiddenSongs.size
  }, [
    allEntries,
    includeInactive,
    searchActive,
    showAll,
    songSearch,
    table.entries,
  ])
  const statsUseAllSongs = showAll || allSongs
  const statsEntries = useMemo(
    () =>
      (statsUseAllSongs ? allEntries : table.entries).filter(
        (entry) => includeInactive || entry.active,
      ),
    [allEntries, includeInactive, statsUseAllSongs, table.entries],
  )
  const stats = useMemo(() => getScoreStats(statsEntries), [statsEntries])
  // Version rewards span every Basic to Master chart of the version, so they
  // ignore the folder difficulty and the deleted-songs toggle.
  const rewardVersion =
    !advanced && folder.startsWith("version-")
      ? Number(folder.slice("version-".length))
      : null
  const versionRewards = useMemo(
    () =>
      rewardVersion == null
        ? []
        : getVersionRewardProgress(allEntries, rewardVersion),
    [allEntries, rewardVersion],
  )
  // Titles of the selected version's songs that never count for rewards.
  const rewardExcludedTitles = useMemo(
    () =>
      rewardVersion == null
        ? []
        : [
            ...new Set(
              allEntries
                .filter(
                  (entry) =>
                    (rewardVersion <= 1
                      ? entry.version <= 1
                      : entry.version === rewardVersion) &&
                    versionTitleExcludes.includes(entry.song_id),
                )
                .map((entry) => entry.title),
            ),
          ],
    [allEntries, rewardVersion],
  )
  const rewardNotices = [
    rewardVersion === maxVersion
      ? "此為最新版本，名牌將在下次版本更新時彙整發放。"
      : null,
    rewardVersion != null && rewardVersion <= 1
      ? `數字為兩版本合計，但表格只會顯示篩選的版本。`
      : null,
    rewardExcludedTitles.length > 0
      ? `${rewardExcludedTitles.map((title) => `《${title}》`).join("")}不算。`
      : null,
  ].filter((notice) => notice != null)

  const clearConditionsConfirmed = useCallback(
    (message: string) => conditions.length === 0 || window.confirm(message),
    [conditions.length],
  )
  const handleAdvancedChange = useCallback(
    (checked: boolean) => {
      if (checked) {
        void setScoreQuery({ folder: "filters" })
        return
      }
      if (
        !clearConditionsConfirmed(
          "切換回資料夾模式會清除所有進階篩選條件，確定繼續嗎？",
        )
      ) {
        return
      }
      void setScoreQuery({ folder: null, filter: null, difficulty: null })
    },
    [clearConditionsConfirmed, setScoreQuery],
  )
  const handleShowAllChange = useCallback(
    (checked: boolean) => {
      if (!checked) {
        void setScoreQuery({ folder: "filters" })
        return
      }
      if (
        !clearConditionsConfirmed(
          "顯示全部譜面會清除所有進階篩選條件，確定繼續嗎？",
        )
      ) {
        return
      }
      void setScoreQuery({ folder: "all", filter: null, difficulty: null })
    },
    [clearConditionsConfirmed, setScoreQuery],
  )
  const handleConditionsChange = useCallback(
    (nextConditions: Condition[]) => {
      void setScoreQuery({
        folder: "filters",
        filter: nextConditions.length > 0 ? nextConditions : null,
      })
    },
    [setScoreQuery],
  )
  const handleFolderChange = useCallback(
    (nextFilter: ScoreFilter) => {
      void setScoreQuery({
        folder: getFolderQuery(nextFilter),
        filter: null,
      })
      // Picking a folder is the whole interaction in non-advanced mode.
      setFoldersOpen(false)
    },
    [setScoreQuery],
  )
  const handleFolderDifficultyChange = useCallback(
    (difficulty: number | null) => {
      void setScoreQuery({ difficulty: difficulty ?? "all" })
    },
    [setScoreQuery],
  )
  const handleChartToggle = useCallback((hash: string) => {
    setExpandedHash((current) => (current === hash ? null : hash))
  }, [])

  const downloadCSV = useCallback(async (): Promise<void> => {
    const papa = await import("papaparse")
    const updatedAtStr =
      updatedAt != null ? new Date(updatedAt).toISOString().split("T")[0] : ""
    const filename = `${nickname} - ${updatedAtStr}.csv`
    const data = allEntries.map((entry) => ({
      category: entry.category,
      category_repr: categories[entry.category] ?? "",
      order: entry.order,
      title: entry.title,
      deluxe: entry.deluxe ? "DX" : "STD",
      active: entry.active ? "Y" : "N",
      version: entry.version,
      version_repr: versions[entry.version] ?? "",
      difficulty: entry.difficulty,
      difficulty_repr: difficulties[entry.difficulty] ?? "",
      level: entry.level,
      internal_lv:
        entry.internal_lv != null ? entry.internal_lv.toFixed(1) : "",
      score: entry.score != null ? entry.score.toFixed(4) : "",
      combo_flag: comboFlags[entry.combo_flag],
      sync_flag: syncFlags[entry.sync_flag],
      dx_score: entry.dx_score?.toString() ?? "",
      max_dx_score: entry.max_dx_score?.toString() ?? "",
      rating: entry.rating.toString(),
    }))
    const csvText = papa.unparse(data)
    saveAs(
      new Blob([String.fromCharCode(0xfeff), csvText], {
        type: "text/csv; charset=utf-8",
      }),
      filename,
    )
  }, [allEntries, nickname, updatedAt])

  if (scoresResult.error != null || songsResult.error != null) {
    return <Alert severity="error">發生錯誤，請重試。</Alert>
  }
  if (scoresResult.data == null || songsResult.data == null) {
    return null
  }

  const toolbar = (
    <>
      <div
        role="group"
        aria-label="篩選與排序"
        className={playerClasses["filter-controls"]}
      >
        <Dialog.Root
          lazyMount
          unmountOnExit
          open={foldersOpen}
          onOpenChange={({ open }) => setFoldersOpen(open)}
        >
          <Dialog.Trigger asChild>
            <button className={playerClasses["folders-trigger"]}>
              <IconFolder />
              <span className={playerClasses["filter-label"]}>篩選</span>
              <span
                className={playerClasses["filter-summary"]}
                title={folderButtonTitle}
              >
                {folderButtonTitle}
              </span>
              <span
                className={playerClasses["filter-count"]}
                title={`${table.entries.length} 譜面`}
              >
                {table.entries.length}
              </span>
            </button>
          </Dialog.Trigger>
          <Portal>
            <Dialog.Backdrop />
            <Dialog.Positioner>
              <Dialog.Content className={playerClasses["folders-dialog"]}>
                <div className={playerClasses["folders-dialog-header"]}>
                  <Dialog.Title>
                    {advanced ? "進階篩選" : "資料夾篩選"}
                  </Dialog.Title>
                  <Switch
                    checked={advanced}
                    onCheckedChange={({ checked }) =>
                      handleAdvancedChange(checked)
                    }
                  >
                    進階模式
                  </Switch>
                  <Dialog.CloseTrigger asChild>
                    <button aria-label="關閉">
                      <IconClose />
                    </button>
                  </Dialog.CloseTrigger>
                </div>
                {advanced ? (
                  <AdvancedFilter
                    conditions={conditions}
                    hasEffectiveConditions={hasEffectiveConditions}
                    showAll={showAll}
                    onConditionsChange={handleConditionsChange}
                    onShowAllChange={handleShowAllChange}
                  />
                ) : (
                  <Folders
                    entries={folderEntries}
                    filter={filter}
                    difficulty={folderDifficulty}
                    maxVersion={maxVersion}
                    onFilterChange={handleFolderChange}
                  />
                )}
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
        {!ratingFolder ? (
          <div className={playerClasses["sort-control"]}>
            <IconSortVariant className={playerClasses["sort-icon"]} />
            <SelectContainer
              label="排序"
              collection={orderingCollection}
              value={[ordering]}
              onValueChange={(event) =>
                setOrdering(event.items[0].value as Ordering)
              }
            >
              {orderingCollection.group().map(([type, group]) => (
                <Select.ItemGroup key={type}>
                  <Select.ItemGroupLabel>{type}</Select.ItemGroupLabel>
                  {group.map((item) => (
                    <Select.Item key={item.value} item={item}>
                      <Select.ItemText>{item.label}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.ItemGroup>
              ))}
            </SelectContainer>
            <Toggle.Root
              className={playerClasses["sort-direction"]}
              pressed={orderingDesc}
              onPressedChange={setOrderingDesc}
              aria-label={`排序方向：${orderingDesc ? "降冪" : "升冪"}`}
              title={orderingDesc ? "目前為降冪排序" : "目前為升冪排序"}
            >
              {orderingDesc ? <IconArrowDown /> : <IconArrowUp />}
              <span>{orderingDesc ? "降冪" : "升冪"}</span>
            </Toggle.Root>
          </div>
        ) : null}
      </div>
      <div
        role="group"
        aria-label="匯出"
        className={`${playerClasses["toolbar-actions"]} ${playerClasses["hide-condensed"]}`}
      >
        <button className={playerClasses["csv-button"]} onClick={downloadCSV}>
          <IconFileDownload /> 下載 CSV
        </button>
        {ownsScoreTable ? (
          <button onClick={() => setRatingImageOpen(true)}>
            <IconImage /> Rating 圖片
          </button>
        ) : null}
      </div>
    </>
  )

  return (
    <>
      {maxVersion > versions.length - 1 || chartInconsistency ? (
        <Alert severity="error">
          成績單目前有同步狀況，請試圖重新整理頁面。
        </Alert>
      ) : null}
      {toolbarContainer == null
        ? null
        : createPortal(toolbar, toolbarContainer)}
      {ownsScoreTable ? (
        <PlayerRatingImage
          open={ratingImageOpen}
          onOpenChange={setRatingImageOpen}
          scoreTable={allEntries}
          nickname={nickname}
          info={ratingImageInfo}
        />
      ) : null}
      <div
        className={clsx(
          layoutClasses["player-container"],
          classes["scores-layout"],
        )}
      >
        <div>
          <section
            aria-label="搜尋與顯示設定"
            className={classes["sidebar-tools"]}
          >
            <label className={classes["song-search"]}>
              <IconMagnify aria-hidden />
              <input
                type="search"
                aria-label="搜尋歌曲名稱或演出者"
                placeholder="搜尋歌曲名稱或演出者"
                value={songSearch}
                onChange={(event) => {
                  const search = event.currentTarget.value
                  void setScoreQuery(
                    { search: search.trim() === "" ? null : search },
                    { history: "replace" },
                  )
                }}
              />
            </label>
            <div className={classes["view-settings"]}>
              <Switch
                checked={includeInactive}
                onCheckedChange={({ checked }) => setIncludeInactive(checked)}
              >
                顯示已刪除樂曲
              </Switch>
              <Switch
                checked={showCover}
                onCheckedChange={({ checked }) => setShowCover(checked)}
              >
                顯示封面
              </Switch>
            </div>
          </section>
          {difficultyFolderActive ? (
            <section
              aria-label="分類／版本難易度"
              className={classes["difficulty-folders"]}
            >
              <DifficultyFolders
                difficulty={folderDifficulty}
                onDifficultyChange={handleFolderDifficultyChange}
              />
            </section>
          ) : ratingCount != null ? (
            <section
              aria-label="Rating 組成說明"
              className={classes["rating-notice"]}
            >
              <Alert severity="info">
                {`採計前 ${ratingCount} / 顯示前 ${ratingCount * 2}；「新曲」為近兩代曲目（${latestRatingVersions.join("、")}）`}
              </Alert>
            </section>
          ) : null}
          <section
            aria-labelledby="player-score-stats-title"
            className={classes["score-stats-block"]}
          >
            <div className={classes["stats-header"]}>
              <strong id="player-score-stats-title">
                {statsUseAllSongs ? "全曲" : filterTitle} ({statsEntries.length}
                )
              </strong>
              {showAll ? null : (
                <Switch
                  checked={allSongs}
                  onCheckedChange={({ checked }) => setAllSongs(checked)}
                >
                  全曲統計
                </Switch>
              )}
            </div>
            <div className={classes["stats-groups"]}>
              <section className={classes["stats-group"]}>
                <h3>達成率</h3>
                <ul className={classes["stats-list"]}>
                  {stats.scoreStats.map((count, index) =>
                    index !== 1 && index !== 2 ? (
                      <li key={RANK_SCORES[index][1]}>
                        <span className={classes["rank-label"]}>
                          {RANK_SCORES[index][1]}
                        </span>
                        <span>{count}</span>
                      </li>
                    ) : null,
                  )}
                </ul>
              </section>
              <section className={classes["stats-group"]}>
                <h3>Combo</h3>
                <ul className={classes["stats-list"]}>
                  {stats.comboStats.map((count, index) =>
                    index !== 0 ? (
                      <li key={comboFlags[index]}>
                        <ComboFlag flag={comboFlags[index]} />
                        <span>{count}</span>
                      </li>
                    ) : null,
                  )}
                </ul>
              </section>
              <section className={classes["stats-group"]}>
                <h3>Sync</h3>
                <ul className={classes["stats-list"]}>
                  {stats.syncStats.map((count, index) =>
                    index !== 0 ? (
                      <li key={syncFlags[index]}>
                        <SyncFlag flag={syncFlags[index]} />
                        <span>{count}</span>
                      </li>
                    ) : null,
                  )}
                </ul>
              </section>
              <section className={classes["stats-group"]}>
                <h3>DX</h3>
                <ul className={classes["stats-list"]}>
                  {DX_STAR_BORDERS.map((border, index) => (
                    <li key={border}>
                      <DxStarFlag star={index + 1} />
                      <span>{stats.dxStarStats[index]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </section>
          {rewardVersion != null && versionRewards.length > 0 ? (
            <section
              aria-labelledby="player-version-rewards-title"
              className={clsx(
                classes["score-stats-block"],
                classes["reward-block"],
              )}
            >
              <div className={classes["stats-header"]}>
                <strong id="player-version-rewards-title">
                  {rewardVersion <= 1
                    ? "maimai / maimai PLUS"
                    : versions[rewardVersion]}{" "}
                  版本牌進度
                </strong>
              </div>
              <p>點選對應難易度的區塊可以切換難易度。</p>
              {rewardNotices.length > 0 ? (
                <Alert severity="info">
                  {rewardNotices.map((notice) => (
                    <p key={notice}>{notice}</p>
                  ))}
                </Alert>
              ) : null}
              <ul className={classes["reward-list"]}>
                {versionRewards.map(
                  ({ key, title, achieved, total, difficulties: progress }) => {
                    const complete = achieved === total
                    return (
                      <li key={key} data-complete={complete ? "" : undefined}>
                        <span className={classes["reward-title"]}>{title}</span>
                        <span className={classes["reward-flag"]}>
                          {key === "sss" ? (
                            <span className={classes["rank-label"]}>SSS</span>
                          ) : key === "fdx" ? (
                            <SyncFlag flag="fdx" />
                          ) : (
                            <ComboFlag flag={key} />
                          )}
                        </span>
                        <span
                          className={classes["reward-bar"]}
                          role="group"
                          aria-label={title}
                        >
                          {progress.map((item, difficulty) => {
                            if (item.total === 0) return null
                            const label = `${difficultyShortNames[difficulty]} ${item.achieved}/${item.total}${item.achieved < item.total ? ` · 剩 ${item.total - item.achieved}` : " ✔"}`
                            return (
                              <button
                                key={difficulties[difficulty]}
                                type="button"
                                className={
                                  classes[
                                    `reward-segment-${difficulty as Exclude<Difficulty, 4>}`
                                  ]
                                }
                                style={
                                  {
                                    flexGrow: item.total,
                                    "--progress": `${(item.achieved / item.total) * 100}%`,
                                  } as CSSProperties
                                }
                                data-tooltip={label}
                                aria-label={`${label}，切換至 ${difficulties[difficulty]}`}
                                aria-pressed={folderDifficulty === difficulty}
                                onClick={() =>
                                  handleFolderDifficultyChange(difficulty)
                                }
                              />
                            )
                          })}
                        </span>
                        <span className={classes["reward-count"]}>
                          {complete ? (
                            <>
                              <IconCheckCircle aria-hidden />
                              達成
                            </>
                          ) : (
                            <>
                              {achieved}
                              <small>/{total}</small>
                            </>
                          )}
                        </span>
                      </li>
                    )
                  },
                )}
              </ul>
            </section>
          ) : null}
        </div>
        <div>
          {hiddenSearchSongCount > 0 ? (
            <section
              aria-label="搜尋範圍提示"
              className={classes["search-scope-notice"]}
            >
              <Alert severity="info">
                <p>
                  {table.entries.length === 0
                    ? `「${filterTitle}」中找不到符合「${songSearch.trim()}」的譜面，全曲中有 ${hiddenSearchSongCount} 首符合。`
                    : `「${filterTitle}」之外還有 ${hiddenSearchSongCount} 首符合「${songSearch.trim()}」的歌曲。`}
                </p>
                <button type="button" onClick={() => handleShowAllChange(true)}>
                  <IconMagnify aria-hidden /> 在全曲中搜尋
                </button>
              </Alert>
            </section>
          ) : null}
          <PlayerScoreTable
            table={table.entries}
            showCover={showCover}
            afterCircle={afterCircle}
            ratingGroupTarget={ratingLegacy ? undefined : ratingGroupTarget}
            valueColumn={ratingFolder ? "rating" : getValueColumn(ordering)}
            expandedHash={expandedHash}
            onChartToggle={handleChartToggle}
          />
        </div>
      </div>
    </>
  )
})

export default PlayerScores

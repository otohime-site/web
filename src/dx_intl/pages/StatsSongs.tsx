import { Dialog } from "@ark-ui/react/dialog"
import { Popover } from "@ark-ui/react/popover"
import { Portal } from "@ark-ui/react/portal"
import clsx from "clsx"
import { createParser, useQueryStates } from "nuqs"
import { useCallback, useMemo, useState } from "react"
import { useQuery } from "urql"
import { Link } from "wouter"
import IconClose from "~icons/mdi/close"
import IconFolder from "~icons/mdi/folder"
import IconMagnify from "~icons/mdi/magnify"
import IconTune from "~icons/mdi/tune-variant"

import { PageMeta } from "../../common/components/PageMeta"
import { QueryResult } from "../../common/components/QueryResult"
import { Switch } from "../../common/components/ui/Switch"
import Folders from "../components/Folders"
import Variant from "../components/Variant"
import { flatSongsResult, getCoverUrl } from "../models/aggregation"
import {
  type Difficulty,
  categories,
  difficultyShortNames,
  versions,
} from "../models/constants"
import {
  ScoreFilter,
  filterEntry,
  getFilterTitle,
  matchesSongSearch,
} from "../models/filter"
import {
  FolderQuery,
  getFolderFilter,
  getFolderQuery,
  isFolderValue,
} from "../models/folders"
import { dxIntlSongs } from "../models/queries.graphql"
import { songStatsHref } from "../models/songStats"

import folderClasses from "../components/Folders.module.css"
import playerClasses from "./Player.module.css"
import classes from "./StatsSongs.module.css"

type ChartEntry = ReturnType<typeof flatSongsResult>[number]

// Each variant has its own version and levels.
interface SongVariant {
  key: string
  song_id: string
  href: string
  title: string
  artist: ChartEntry["artist"]
  category: number
  version: number
  deluxe: boolean
  active: boolean
  charts: ChartEntry[]
}

const DEFAULT_FOLDER: FolderQuery = "all"

// The rating folders and advanced filters only make sense with scores.
const songsFolderParser = createParser<FolderQuery>({
  parse: (value) =>
    isFolderValue(value) && !value.startsWith("rating-") && value !== "filters"
      ? value
      : null,
  serialize: String,
}).withDefault(DEFAULT_FOLDER)

const searchParser = createParser<string>({
  parse: (value) => (value.trim() === "" ? null : value),
  serialize: String,
}).withDefault("")

const songsQueryParsers = {
  folder: songsFolderParser,
  search: searchParser,
}

const getVariantKey = (entry: Pick<ChartEntry, "song_id" | "deluxe">) =>
  `${entry.song_id}_${entry.deluxe ? "dx" : "std"}`

const groupVariants = (entries: ChartEntry[]): SongVariant[] => {
  const standardSongs = new Set(
    entries.filter((entry) => !entry.deluxe).map((entry) => entry.song_id),
  )
  const variants = new Map<string, SongVariant>()
  for (const entry of entries) {
    const key = getVariantKey(entry)
    const variant = variants.get(key)
    if (variant != null) {
      variant.charts.push(entry)
      continue
    }
    variants.set(key, {
      key,
      song_id: entry.song_id,
      href: songStatsHref(
        entry.song_id.substring(0, 8),
        entry.deluxe && standardSongs.has(entry.song_id),
      ),
      title: entry.title,
      artist: entry.artist,
      category: entry.category,
      version: entry.version,
      deluxe: entry.deluxe,
      active: entry.active,
      charts: [entry],
    })
  }
  return [...variants.values()]
}

const SongCard = ({
  variant,
  filter,
}: {
  variant: SongVariant
  filter: ScoreFilter
}) => {
  // Level folders pick charts rather than songs; dim the other charts.
  const levelFolder = filter.level.length > 0
  return (
    <Link
      className={clsx(
        "card",
        classes.card,
        !variant.active && classes.inactive,
      )}
      href={variant.href}
    >
      <div className={classes.header}>
        <img
          className={classes.cover}
          src={getCoverUrl(variant.song_id)}
          alt=""
          loading="lazy"
          decoding="async"
        />
        <div className={classes.info}>
          <span className={classes.title} title={variant.title}>
            {variant.title}
          </span>
          <span className={classes.artist} title={variant.artist ?? undefined}>
            {variant.artist}
          </span>
          <span className={classes.meta}>
            <Variant deluxe={variant.deluxe} />
            <span>{categories[variant.category]}</span>
            <span>{versions[variant.version]}</span>
          </span>
        </div>
      </div>
      <span className={classes.charts}>
        {variant.charts.map((chart) => (
          <span
            key={chart.difficulty}
            className={clsx(
              classes.chart,
              folderClasses[`difficulty-${chart.difficulty as Difficulty}`],
              levelFolder && !filterEntry(chart, filter) && classes.dimmed,
            )}
          >
            <span className={classes.difficulty}>
              {difficultyShortNames[chart.difficulty]}
            </span>
            <span
              className={clsx(
                classes.level,
                chart.internal_lv == null && classes.estimated,
              )}
            >
              {chart.internal_lv?.toFixed(1) ?? chart.level}
            </span>
          </span>
        ))}
      </span>
    </Link>
  )
}

const StatsSongs = () => {
  const [songsResult] = useQuery({ query: dxIntlSongs })
  const [{ folder, search }, setSongsQuery] = useQueryStates(songsQueryParsers)
  const [includeInactive, setIncludeInactive] = useState(false)
  const [foldersOpen, setFoldersOpen] = useState(false)

  const allCharts = useMemo(
    () => flatSongsResult(songsResult.data),
    [songsResult.data],
  )
  const charts = useMemo(
    () => allCharts.filter((entry) => includeInactive || entry.active),
    [allCharts, includeInactive],
  )
  const variants = useMemo(() => groupVariants(allCharts), [allCharts])
  const maxVersion = useMemo(
    () => Math.max(...charts.map((entry) => entry.version)),
    [charts],
  )
  const filter = useMemo(() => getFolderFilter(folder, null), [folder])
  const listedVariants = useMemo(
    () =>
      variants.filter(
        (variant) =>
          (includeInactive || variant.active) &&
          matchesSongSearch(variant, search) &&
          variant.charts.some((chart) => filterEntry(chart, filter)),
      ),
    [filter, includeInactive, search, variants],
  )
  const filterTitle = getFilterTitle(filter)

  const handleFolderChange = useCallback(
    (nextFilter: ScoreFilter) => {
      void setSongsQuery({
        folder: getFolderQuery(nextFilter, DEFAULT_FOLDER),
      })
      setFoldersOpen(false)
    },
    [setSongsQuery],
  )

  return (
    <>
      <PageMeta
        canonicalPath="/dxi/s"
        description="瀏覽 maimai DX 國際版所有樂曲的分類、版本與各難易度譜面定數，並查看各譜面的玩家統計。"
        title="樂曲列表 - maimai DX 樂曲統計 - Otohime"
      />
      <div className={clsx(playerClasses["scores-toolbar"], classes.toolbar)}>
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
                title={filterTitle}
              >
                {filterTitle}
              </span>
              <span
                className={playerClasses["filter-count"]}
                title={`${listedVariants.length} 樂曲`}
              >
                {listedVariants.length}
              </span>
            </button>
          </Dialog.Trigger>
          <Portal>
            <Dialog.Backdrop />
            <Dialog.Positioner>
              <Dialog.Content className={playerClasses["folders-dialog"]}>
                <div className={playerClasses["folders-dialog-header"]}>
                  <Dialog.Title>資料夾篩選</Dialog.Title>
                  <button
                    disabled={folder === DEFAULT_FOLDER}
                    onClick={() => {
                      void setSongsQuery({ folder: null })
                      setFoldersOpen(false)
                    }}
                  >
                    全曲
                  </button>
                  <Dialog.CloseTrigger asChild>
                    <button aria-label="關閉">
                      <IconClose />
                    </button>
                  </Dialog.CloseTrigger>
                </div>
                <Folders
                  entries={charts}
                  filter={filter}
                  difficulty={null}
                  maxVersion={maxVersion}
                  ratingFolders={false}
                  getCountKey={getVariantKey}
                  onFilterChange={handleFolderChange}
                />
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
        <div className={playerClasses["toolbar-tools"]}>
          {/* On narrow screens it shrinks to its icon until focused or
              filled, as on the scores page. */}
          <label
            className={playerClasses["song-search"]}
            data-filled={search.trim() !== "" || undefined}
          >
            <IconMagnify aria-hidden />
            <input
              type="search"
              aria-label="搜尋歌曲名稱或演出者"
              placeholder="搜尋歌曲名稱或演出者"
              value={search}
              onChange={(event) => {
                const nextSearch = event.currentTarget.value
                void setSongsQuery(
                  { search: nextSearch.trim() === "" ? null : nextSearch },
                  { history: "replace" },
                )
              }}
            />
          </label>
          <Popover.Root positioning={{ placement: "bottom-end" }}>
            <Popover.Trigger
              className={playerClasses["icon-button"]}
              aria-label="顯示設定"
              title="顯示設定"
            >
              <IconTune aria-hidden />
            </Popover.Trigger>
            <Portal>
              <Popover.Positioner>
                <Popover.Content className={playerClasses["settings-popover"]}>
                  <Popover.Title className={playerClasses["popover-title"]}>
                    顯示設定
                  </Popover.Title>
                  <Switch
                    checked={includeInactive}
                    onCheckedChange={({ checked }) =>
                      setIncludeInactive(checked)
                    }
                  >
                    顯示已刪除樂曲
                  </Switch>
                </Popover.Content>
              </Popover.Positioner>
            </Portal>
          </Popover.Root>
        </div>
      </div>
      <QueryResult result={songsResult}>
        <ul className={classes.cards}>
          {listedVariants.map((variant) => (
            <li key={variant.key}>
              <SongCard variant={variant} filter={filter} />
            </li>
          ))}
        </ul>
      </QueryResult>
    </>
  )
}

export default StatsSongs

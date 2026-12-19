import clsx from "clsx"
import IconChevronDown from "~icons/mdi/chevron-down"

import { Switch } from "../../common/components/ui/Switch"
import { getScoreStats } from "../models/aggregation"
import {
  DX_STAR_BORDERS,
  RANK_SCORES,
  comboFlags,
  syncFlags,
} from "../models/constants"
import { ComboFlag, DxStarFlag, SyncFlag } from "./Flags"

import classes from "./ScoreStats.module.css"

interface ScoreStatsProps {
  // What the counts cover: the folder's title, or 全曲.
  title: string
  count: number
  stats: ReturnType<typeof getScoreStats>
  allSongs: boolean
  // Leave out to hide the 全曲統計 switch (when the table already shows
  // every song).
  onAllSongsChange?: (allSongs: boolean) => void
}

interface StatsSummaryProps {
  // Only when the counts cover something else than the filter button
  // above already names, such as 全曲.
  title?: string
  count: number
  stats: ReturnType<typeof getScoreStats>
  open: boolean
  onOpenChange: (open: boolean) => void
  // The id of the stats panel this strip opens.
  controls: string
}

// The share of a folder's charts a tier needs to stand for the folder.
const SUMMARY_SHARE = 0.25

// The highest of the tiers (indexes into counts, lowest first) that at
// least SUMMARY_SHARE of the charts reach; the lowest tier when none does.
const pickTier = (counts: number[], tiers: number[], total: number) =>
  tiers.findLast((i) => counts[i] > 0 && counts[i] >= total * SUMMARY_SHARE) ??
  tiers[0]

// The tiers ScoreStats lists: every rank but AA and AAA, every flag but none.
const rankTiers = RANK_SCORES.map((_, i) => i).filter((i) => i !== 1 && i !== 2)
const comboTiers = comboFlags.map((_, i) => i).slice(1)
const syncTiers = syncFlags.map((_, i) => i).slice(1)
const dxStarTiers = DX_STAR_BORDERS.map((_, i) => i)

// One line standing in for the stats cards on narrow screens; tapping it
// opens them. Each category shows the tier that fits the folder: SSS+ when
// enough charts have it, a lower rank when not. Phones drop the DX count
// when a title takes its room.
export const StatsSummary = ({
  title,
  count,
  stats,
  open,
  onOpenChange,
  controls,
}: StatsSummaryProps) => {
  const rank = pickTier(stats.scoreStats, rankTiers, count)
  const combo = pickTier(stats.comboStats, comboTiers, count)
  const sync = pickTier(stats.syncStats, syncTiers, count)
  const dxStar = pickTier(stats.dxStarStats, dxStarTiers, count)
  return (
    <button
      type="button"
      className={clsx("card", classes["stats-summary"])}
      aria-expanded={open}
      aria-controls={controls}
      onClick={() => onOpenChange(!open)}
    >
      {title == null ? null : (
        <strong>
          <span>{title}</span> ({count})
        </strong>
      )}
      <span className={classes["summary-counts"]}>
        <span>
          <span className={classes["rank-label"]}>
            {RANK_SCORES[rank].rank}
          </span>
          <span>{stats.scoreStats[rank]}</span>
        </span>
        <span>
          <ComboFlag flag={comboFlags[combo]} />
          <span>{stats.comboStats[combo]}</span>
        </span>
        <span>
          <SyncFlag flag={syncFlags[sync]} />
          <span>{stats.syncStats[sync]}</span>
        </span>
        <span data-extra>
          <DxStarFlag star={dxStar + 1} />
          <span>{stats.dxStarStats[dxStar]}</span>
        </span>
      </span>
      <span className={classes["summary-toggle"]}>
        <span data-label>{open ? "收合統計" : "全部統計"}</span>
        <IconChevronDown aria-hidden />
      </span>
    </button>
  )
}

// Rank, combo, sync and DX star counts for the scores in view.
const ScoreStats = ({
  title,
  count,
  stats,
  allSongs,
  onAllSongsChange,
}: ScoreStatsProps) => (
  <section
    aria-labelledby="player-score-stats-title"
    className={clsx("card", classes["score-stats-block"])}
  >
    <div className={classes["stats-header"]}>
      <strong id="player-score-stats-title">
        {title} ({count})
      </strong>
      {onAllSongsChange == null ? null : (
        <Switch
          checked={allSongs}
          onCheckedChange={({ checked }) => onAllSongsChange(checked)}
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
              <li key={RANK_SCORES[index].rank}>
                <span className={classes["rank-label"]}>
                  {RANK_SCORES[index].rank}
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
)

export default ScoreStats

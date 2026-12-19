import clsx from "clsx"
import IconChevronDown from "~icons/mdi/chevron-down"

import { Switch } from "../../common/components/ui/Switch"
import { getScoreStats } from "../models/aggregation"
import { RANK_SCORES, comboFlags } from "../models/constants"
import { ComboFlag, SyncFlag } from "./Flags"

import classes from "../../dx_intl/components/ScoreStats.module.css"

type Stats = ReturnType<typeof getScoreStats>

// The flags the combo stats count, in index order of `comboStats`.
const comboStatFlags = comboFlags.slice(1)

// The share of a folder's charts a tier needs to stand for the folder.
const SUMMARY_SHARE = 0.25

// The highest tier that at least SUMMARY_SHARE of the charts reach; the
// lowest tier when none does.
const pickTier = (counts: number[], total: number) => {
  const index = counts.findLastIndex(
    (count) => count > 0 && count >= total * SUMMARY_SHARE,
  )
  return index < 0 ? 0 : index
}

// One line standing in for the stats card on narrow screens; tapping it
// opens the card.
export const StatsSummary = ({
  title,
  count,
  stats,
  open,
  onOpenChange,
  controls,
}: {
  // Only when the counts cover something else than the filter button
  // above already names, such as 全曲.
  title?: string
  count: number
  stats: Stats
  open: boolean
  onOpenChange: (open: boolean) => void
  controls: string
}) => {
  const rank = pickTier(stats.scoreStats, count)
  const combo = pickTier(stats.comboStats, count)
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
          <ComboFlag flag={comboStatFlags[combo]} />
          <span>{stats.comboStats[combo]}</span>
        </span>
        <span>
          <SyncFlag flag="100" />
          <span>{stats.syncStats[0]}</span>
        </span>
      </span>
      <span className={classes["summary-toggle"]}>
        <span data-label>{open ? "收合統計" : "全部統計"}</span>
        <IconChevronDown aria-hidden />
      </span>
    </button>
  )
}

// Rank, combo and sync counts for the scores in view: each counts the
// charts at that tier or better.
const ScoreStats = ({
  title,
  count,
  stats,
  allSongs,
  onAllSongsChange,
}: {
  title: string
  count: number
  stats: Stats
  allSongs: boolean
  // Leave out to hide the 全曲統計 switch.
  onAllSongsChange?: (allSongs: boolean) => void
}) => (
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
          {RANK_SCORES.map(({ rank: name }, index) => (
            <li key={name}>
              <span className={classes["rank-label"]}>{name}</span>
              <span>{stats.scoreStats[index]}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className={classes["stats-group"]}>
        <h3>Combo</h3>
        <ul className={classes["stats-list"]}>
          {comboStatFlags.map((flag, index) => (
            <li key={flag}>
              <ComboFlag flag={flag} />
              <span>{stats.comboStats[index]}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className={classes["stats-group"]}>
        <h3>Sync</h3>
        <ul className={classes["stats-list"]}>
          <li>
            <SyncFlag flag="100" />
            <span>{stats.syncStats[0]}</span>
          </li>
        </ul>
      </section>
    </div>
  </section>
)

export default ScoreStats

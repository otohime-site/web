import clsx from "clsx"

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
)

export default ScoreStats

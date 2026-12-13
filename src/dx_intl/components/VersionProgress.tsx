import clsx from "clsx"
import { type CSSProperties, useMemo } from "react"
import IconCheckCircle from "~icons/mdi/check-circle"

import { Alert } from "../../common/components/ui/Alert"
import {
  ScoreTableEntry,
  getVersionRewardProgress,
} from "../models/aggregation"
import {
  type Difficulty,
  difficulties,
  difficultyShortNames,
  versionTitleExcludes,
  versions,
} from "../models/constants"
import { ComboFlag, SyncFlag } from "./Flags"

import classes from "./ScoreStats.module.css"

interface VersionProgressProps {
  // Every chart, whatever the folder, difficulty or deleted-songs toggle
  // shows: rewards span every Basic to Master chart of the version.
  entries: ScoreTableEntry[]
  version: number
  maxVersion: number
  // The folder difficulty: its segment shows as pressed.
  difficulty: number | null
  onDifficultyChange: (difficulty: number) => void
}

// Progress toward the version's 将 / 極 / 神 / 舞舞 plates, one bar per plate
// with a segment per difficulty. Renders nothing for a version without one.
const VersionProgress = ({
  entries,
  version,
  maxVersion,
  difficulty: selectedDifficulty,
  onDifficultyChange,
}: VersionProgressProps) => {
  const rewards = useMemo(
    () => getVersionRewardProgress(entries, version),
    [entries, version],
  )
  // Titles of the version's songs that never count for rewards.
  const excludedTitles = useMemo(
    () => [
      ...new Set(
        entries
          .filter(
            (entry) =>
              (version <= 1 ? entry.version <= 1 : entry.version === version) &&
              versionTitleExcludes.includes(entry.song_id),
          )
          .map((entry) => entry.title),
      ),
    ],
    [entries, version],
  )
  if (rewards.length === 0) return null

  const notices = [
    version === maxVersion
      ? "此為最新版本，名牌將在下次版本更新時彙整發放。"
      : null,
    version <= 1 ? `數字為兩版本合計，但表格只會顯示篩選的版本。` : null,
    excludedTitles.length > 0
      ? `${excludedTitles.map((title) => `《${title}》`).join("")}不算。`
      : null,
  ].filter((notice) => notice != null)

  return (
    <section
      aria-labelledby="player-version-rewards-title"
      className={clsx("card", classes["score-stats-block"])}
    >
      <div className={classes["stats-header"]}>
        <strong id="player-version-rewards-title">
          {version <= 1 ? "maimai / maimai PLUS" : versions[version]} 版本牌進度
        </strong>
      </div>
      <p>點選對應難易度的區塊可以切換難易度。</p>
      {notices.length > 0 ? (
        <Alert severity="info">
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </Alert>
      ) : null}
      <ul className={classes["reward-list"]}>
        {rewards.map(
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
                        aria-pressed={selectedDifficulty === difficulty}
                        onClick={() => onDifficultyChange(difficulty)}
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
  )
}

export default VersionProgress

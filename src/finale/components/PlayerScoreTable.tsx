import clsx from "clsx"
import { Fragment, memo } from "react"

import { formatDate, formatNumericDate } from "../../common/utils/datetime"
import { ScoreTableEntry } from "../models/aggregation"
import {
  type Difficulty,
  categories,
  comboFlags,
  difficulties,
  syncFlags,
  versions,
} from "../models/constants"
import { ComboFlag, SyncFlag } from "./Flags"

import dxClasses from "../../dx_intl/components/PlayerScoreTable.module.css"
import classes from "./PlayerScoreTable.module.css"

// What the open row adds: the English title, where the song comes from
// and when the score last changed.
const ChartDetail = ({ entry }: { entry: ScoreTableEntry }) => (
  <div className={classes.detail}>
    <div className={classes["detail-titles"]}>
      {entry.english_title ? (
        <p className={classes["english-title"]} lang="en">
          {entry.english_title}
        </p>
      ) : null}
      <p className={classes["detail-meta"]}>
        {categories[entry.category]} / {versions[entry.version]} /{" "}
        <span
          className={classes[`difficulty-${entry.difficulty as Difficulty}`]}
        >
          {difficulties[entry.difficulty]} {entry.level}
        </span>
      </p>
    </div>
    {entry.updated_at != null ? (
      <p className={classes["detail-updated"]}>
        更新於{" "}
        <time dateTime={entry.updated_at}>
          {formatDate(new Date(entry.updated_at))}
        </time>
      </p>
    ) : null}
  </div>
)

const PlayerScoreTableBase = ({
  table,
  showUpdatedAt,
  expandedHash,
  onChartToggle,
}: {
  table: ScoreTableEntry[]
  // Sorting by update time shows the date in a column of its own.
  showUpdatedAt: boolean
  expandedHash: string | null
  onChartToggle: (hash: string) => void
}) => {
  const columns = showUpdatedAt ? 5 : 4
  return (
    <table
      className={clsx(
        dxClasses.table,
        dxClasses["no-cover"],
        classes.table,
        showUpdatedAt && dxClasses["date-value"],
      )}
    >
      <colgroup>
        <col className={dxClasses["col-title"]} />
        <col className={dxClasses["col-difficulty"]} />
        <col className={dxClasses["col-score"]} />
        <col className={dxClasses["col-flags"]} />
        {showUpdatedAt ? <col className={dxClasses["col-value"]} /> : null}
      </colgroup>
      {table.length > 0 ? (
        <thead>
          <tr>
            <th scope="col">樂曲</th>
            <th scope="col">譜面</th>
            <th scope="col" className={dxClasses["col-score"]}>
              達成率
            </th>
            <th scope="col" className={dxClasses["col-flags"]}>
              標記
            </th>
            {showUpdatedAt ? (
              <th scope="col" className={dxClasses["col-value"]}>
                <span>更新日期</span>
              </th>
            ) : null}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {table.map((entry) => {
          const expanded = entry.hash === expandedHash
          return (
            <Fragment key={entry.hash}>
              <tr
                className={clsx(
                  !entry.active && dxClasses.inactive,
                  expanded && dxClasses.expanded,
                )}
                data-expanded={expanded || undefined}
                onClick={() => onChartToggle(entry.hash)}
              >
                <td className={dxClasses["col-title"]}>{entry.title}</td>
                <td
                  className={clsx(
                    dxClasses["col-difficulty"],
                    classes[`difficulty-${entry.difficulty as Difficulty}`],
                    entry.level.includes("+")
                      ? dxClasses.plus
                      : dxClasses["non-plus"],
                  )}
                  title={difficulties[entry.difficulty]}
                >
                  {entry.level}
                </td>
                <td className={dxClasses["col-score"]}>
                  {entry.score != null ? `${entry.score.toFixed(2)}%` : ""}
                </td>
                <td className={dxClasses["col-flags"]}>
                  <ComboFlag flag={comboFlags[entry.combo_flag] ?? ""} />
                  <SyncFlag flag={syncFlags[entry.sync_flag] ?? ""} />
                </td>
                {showUpdatedAt ? (
                  <td className={dxClasses["col-value"]}>
                    {entry.updated_at != null ? (
                      <time
                        dateTime={entry.updated_at}
                        title={formatDate(new Date(entry.updated_at))}
                      >
                        {formatNumericDate(new Date(entry.updated_at))}
                      </time>
                    ) : (
                      "—"
                    )}
                  </td>
                ) : null}
              </tr>
              {expanded ? (
                <tr className={dxClasses["detail-row"]} data-detail>
                  <td colSpan={columns}>
                    <ChartDetail entry={entry} />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

// Memoized: unrelated page state (the condensing top bar) skips the table.
export const PlayerScoreTable = memo(PlayerScoreTableBase)

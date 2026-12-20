import clsx from "clsx"
import { useMemo } from "react"

import { FolderGroup, FolderOption } from "../../dx_intl/components/Folders"
import { ScoreTableEntry, getLevelIndex } from "../models/aggregation"
import {
  categories,
  type Difficulty,
  difficultyShortNames,
  levels,
  versions,
} from "../models/constants"

import styles from "../../dx_intl/components/Folders.module.css"
import tableClasses from "./PlayerScoreTable.module.css"

// A folder: every chart, a category, a version or a level.
export type Folder =
  | { key: "all" }
  | { key: "category" | "version" | "level"; value: number }

// Difficulty chips, EASY to Re:MASTER, and 全部.
export const DifficultyFolders = ({
  difficulty,
  onDifficultyChange,
  className,
}: {
  difficulty: number | null
  onDifficultyChange: (difficulty: number | null) => void
  className?: string
}) => {
  const options: FolderOption[] = [
    { value: "all", label: "全部", className: tableClasses["chip-all"] },
    ...difficultyShortNames.map((label, value) => ({
      value: `${value}`,
      label,
      className: tableClasses[`chip-${value as Difficulty}`],
    })),
  ]
  return (
    <FolderGroup
      values={[difficulty == null ? "all" : `${difficulty}`]}
      options={options}
      onChange={(values) => {
        const next = values[0] ?? "all"
        onDifficultyChange(next === "all" ? null : parseInt(next, 10))
      }}
      className={clsx(
        styles.difficultyGroup,
        tableClasses["difficulty-chips"],
        className,
      )}
    />
  )
}

// The folder dialog's content. Category and version counts follow the
// chosen difficulty; level counts cover every difficulty.
const Folders = ({
  entries,
  folder,
  difficulty,
  onFolderChange,
}: {
  entries: ScoreTableEntry[]
  folder: Folder
  difficulty: number | null
  onFolderChange: (folder: Folder) => void
}) => {
  const { categoryOptions, versionOptions, levelOptions } = useMemo(() => {
    const categoryCounts = Array.from({ length: categories.length }, () => 0)
    const versionCounts = Array.from({ length: versions.length }, () => 0)
    const levelCounts = Array.from({ length: levels.length }, () => 0)
    for (const entry of entries) {
      const levelIndex = getLevelIndex(entry.level)
      if (levelIndex >= 0) levelCounts[levelIndex]++
      if (difficulty != null && entry.difficulty !== difficulty) continue
      categoryCounts[entry.category]++
      versionCounts[entry.version]++
    }
    return {
      categoryOptions: categories.map((label, value) => ({
        value: `${value}`,
        label,
        tag: `${categoryCounts[value]}`,
      })),
      versionOptions: versions.map((label, value) => ({
        value: `${value}`,
        label,
        tag: `${versionCounts[value]}`,
      })),
      // Levels without charts (none in FiNALE so far) are left out.
      levelOptions: levels.flatMap((level, value) =>
        levelCounts[value] > 0
          ? [
              {
                value: `${value}`,
                label: `Lv ${level}`,
                tag: `${levelCounts[value]}`,
              },
            ]
          : [],
      ),
    }
  }, [entries, difficulty])

  const valuesFor = (key: "category" | "version" | "level") =>
    folder.key === key ? [`${folder.value}`] : []
  const change =
    (key: "category" | "version" | "level") => (values: string[]) => {
      if (values[0] != null) {
        onFolderChange({ key, value: parseInt(values[0], 10) })
      }
    }

  return (
    <div className={styles.folders}>
      <FolderGroup
        values={folder.key === "all" ? ["all"] : []}
        options={[{ value: "all", label: "全曲", tag: `${entries.length}` }]}
        onChange={() => onFolderChange({ key: "all" })}
        className={styles.ratingGroup}
      />
      <h4>分類</h4>
      <FolderGroup
        values={valuesFor("category")}
        options={categoryOptions}
        onChange={change("category")}
      />
      <h4>版本</h4>
      <FolderGroup
        values={valuesFor("version")}
        options={versionOptions}
        onChange={change("version")}
      />
      <h4>等級</h4>
      <FolderGroup
        values={valuesFor("level")}
        options={levelOptions}
        onChange={change("level")}
        className={styles.levelGroup}
      />
    </div>
  )
}

export default Folders

import { Dialog } from "@ark-ui/react/dialog"
import { Portal } from "@ark-ui/react/portal"
import { type ListCollection, Select } from "@ark-ui/react/select"
import { Toggle } from "@ark-ui/react/toggle"
import { useState } from "react"
import IconArrowDown from "~icons/mdi/arrow-down"
import IconArrowUp from "~icons/mdi/arrow-up"
import IconClose from "~icons/mdi/close"
import IconFileDownload from "~icons/mdi/file-download"
import IconFolder from "~icons/mdi/folder"
import IconImage from "~icons/mdi/image"
import IconSortVariant from "~icons/mdi/sort-variant"

import { SelectContainer } from "../../common/components/ui/SelectContainer"
import { Switch } from "../../common/components/ui/Switch"
import { ScoreTableEntry } from "../models/aggregation"
import { Condition, ScoreFilter } from "../models/filter"
import AdvancedFilter from "./AdvancedFilter"
import Folders from "./Folders"

import playerClasses from "../pages/Player.module.css"

export interface OrderingItem {
  group: string
  value: string
  label: string
}

interface ScoresToolbarProps {
  // The filter button: what the table shows, and how many charts.
  filterTitle: string
  count: number

  // The filter dialog: folders, or advanced conditions.
  advanced: boolean
  onAdvancedChange: (advanced: boolean) => void
  folderEntries: ScoreTableEntry[]
  filter: ScoreFilter
  folderDifficulty: number | null
  maxVersion: number
  onFolderChange: (filter: ScoreFilter) => void
  conditions: Condition[]
  hasEffectiveConditions: boolean
  showAll: boolean
  onConditionsChange: (conditions: Condition[]) => void
  onShowAllChange: (showAll: boolean) => void

  // Sorting; hidden where the folder fixes the order (Rating folders).
  sortable: boolean
  orderingCollection: ListCollection<OrderingItem>
  ordering: string
  orderingDesc: boolean
  onOrderingChange: (ordering: string) => void
  onOrderingDescChange: (desc: boolean) => void

  onDownloadCSV: () => void
  // Owner only: leave out to hide the Rating 圖片 button.
  onOpenRatingImage?: () => void
}

// The scores page's controls, portaled into the player page's sticky bar.
const ScoresToolbar = ({
  filterTitle,
  count,
  advanced,
  onAdvancedChange,
  folderEntries,
  filter,
  folderDifficulty,
  maxVersion,
  onFolderChange,
  conditions,
  hasEffectiveConditions,
  showAll,
  onConditionsChange,
  onShowAllChange,
  sortable,
  orderingCollection,
  ordering,
  orderingDesc,
  onOrderingChange,
  onOrderingDescChange,
  onDownloadCSV,
  onOpenRatingImage,
}: ScoresToolbarProps) => {
  const [foldersOpen, setFoldersOpen] = useState(false)

  return (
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
                title={filterTitle}
              >
                {filterTitle}
              </span>
              <span
                className={playerClasses["filter-count"]}
                title={`${count} 譜面`}
              >
                {count}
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
                    onCheckedChange={({ checked }) => onAdvancedChange(checked)}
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
                    onConditionsChange={onConditionsChange}
                    onShowAllChange={onShowAllChange}
                  />
                ) : (
                  <Folders
                    entries={folderEntries}
                    filter={filter}
                    difficulty={folderDifficulty}
                    maxVersion={maxVersion}
                    onFilterChange={(nextFilter) => {
                      onFolderChange(nextFilter)
                      // Picking a folder is the whole interaction in
                      // non-advanced mode.
                      setFoldersOpen(false)
                    }}
                  />
                )}
              </Dialog.Content>
            </Dialog.Positioner>
          </Portal>
        </Dialog.Root>
        {sortable ? (
          <div className={playerClasses["sort-control"]}>
            <IconSortVariant className={playerClasses["sort-icon"]} />
            <SelectContainer
              label="排序"
              collection={orderingCollection}
              value={[ordering]}
              onValueChange={(event) => onOrderingChange(event.items[0].value)}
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
              onPressedChange={onOrderingDescChange}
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
        <button className={playerClasses["csv-button"]} onClick={onDownloadCSV}>
          <IconFileDownload /> 下載 CSV
        </button>
        {onOpenRatingImage != null ? (
          <button onClick={onOpenRatingImage}>
            <IconImage /> Rating 圖片
          </button>
        ) : null}
      </div>
    </>
  )
}

export default ScoresToolbar

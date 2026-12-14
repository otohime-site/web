import { Dialog } from "@ark-ui/react/dialog"
import { Menu } from "@ark-ui/react/menu"
import { Popover } from "@ark-ui/react/popover"
import { Portal } from "@ark-ui/react/portal"
import { type ListCollection, Select } from "@ark-ui/react/select"
import { Toggle } from "@ark-ui/react/toggle"
import { useRef, useState } from "react"
import IconArrowDown from "~icons/mdi/arrow-down"
import IconArrowUp from "~icons/mdi/arrow-up"
import IconClose from "~icons/mdi/close"
import IconDownload from "~icons/mdi/download"
import IconFolder from "~icons/mdi/folder"
import IconMagnify from "~icons/mdi/magnify"
import IconSortVariant from "~icons/mdi/sort-variant"
import IconTune from "~icons/mdi/tune-variant"

import { SelectContainer } from "../../common/components/ui/SelectContainer"
import { Switch } from "../../common/components/ui/Switch"
import { useMediaQuery } from "../../common/utils/browser"
import { ScoreTableEntry } from "../models/aggregation"
import { Condition, ScoreFilter } from "../models/filter"
import AdvancedFilter from "./AdvancedFilter"
import Folders from "./Folders"
import ScoresTour from "./ScoresTour"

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

  // Song search, within the folder.
  search: string
  onSearchChange: (search: string) => void

  // Sorting.
  orderingCollection: ListCollection<OrderingItem>
  ordering: string
  orderingDesc: boolean
  onOrderingChange: (ordering: string) => void
  onOrderingDescChange: (desc: boolean) => void

  // View settings, behind the settings icon. Open state is the page's, so
  // the table caption can open the popover too.
  settingsOpen: boolean
  onSettingsOpenChange: (open: boolean) => void
  showCover: boolean
  onShowCoverChange: (showCover: boolean) => void
  includeInactive: boolean
  onIncludeInactiveChange: (includeInactive: boolean) => void

  onDownloadCSV: () => void
  // Owner only: with it, the download icon opens a menu that also offers
  // the Rating image.
  onOpenRatingImage?: () => void
}

// The scores page's controls, portaled into the player page's sticky bar:
// everything that changes the table, in one row.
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
  search,
  onSearchChange,
  orderingCollection,
  ordering,
  orderingDesc,
  onOrderingChange,
  onOrderingDescChange,
  settingsOpen,
  onSettingsOpenChange,
  showCover,
  onShowCoverChange,
  includeInactive,
  onIncludeInactiveChange,
  onDownloadCSV,
  onOpenRatingImage,
}: ScoresToolbarProps) => {
  // Phones keep sorting in the settings popover (the row has no room), so
  // there the trigger reads as sorting first, with the sort control's icon.
  const sortInPopover = useMediaQuery("(max-width: 720px)")
  const settingsLabel = sortInPopover ? "排序與顯示" : "顯示設定"
  const [foldersOpen, setFoldersOpen] = useState(false)
  // The first-visit tour points at these.
  const foldersRef = useRef<HTMLButtonElement>(null)
  const toolsRef = useRef<HTMLDivElement>(null)

  const sortControl = (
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
  )

  return (
    <div className={playerClasses["scores-toolbar"]}>
      <Dialog.Root
        lazyMount
        unmountOnExit
        open={foldersOpen}
        onOpenChange={({ open }) => setFoldersOpen(open)}
      >
        <Dialog.Trigger asChild>
          <button ref={foldersRef} className={playerClasses["folders-trigger"]}>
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

      {/* Everything else shares the right side: search, sort, settings
          and download. */}
      <div ref={toolsRef} className={playerClasses["toolbar-tools"]}>
        {/* On phones it shrinks to its icon until focused or filled. */}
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
            onChange={(event) => onSearchChange(event.currentTarget.value)}
          />
        </label>

        <div className={playerClasses["sort-inline"]}>{sortControl}</div>

        <div className={playerClasses["toolbar-icons"]}>
          <Popover.Root
            positioning={{ placement: "bottom-end" }}
            open={settingsOpen}
            onOpenChange={({ open }) => onSettingsOpenChange(open)}
          >
            <Popover.Trigger
              className={playerClasses["icon-button"]}
              aria-label={settingsLabel}
              title={settingsLabel}
            >
              {sortInPopover ? (
                <IconSortVariant aria-hidden />
              ) : (
                <IconTune aria-hidden />
              )}
            </Popover.Trigger>
            <Portal>
              <Popover.Positioner>
                <Popover.Content className={playerClasses["settings-popover"]}>
                  <Popover.Title className={playerClasses["popover-title"]}>
                    {settingsLabel}
                  </Popover.Title>
                  {/* On phones sorting lives here rather than in the row. */}
                  <div className={playerClasses["sort-in-popover"]}>
                    {sortControl}
                  </div>
                  <Switch
                    checked={showCover}
                    onCheckedChange={({ checked }) =>
                      onShowCoverChange(checked)
                    }
                  >
                    顯示封面
                  </Switch>
                  <Switch
                    checked={includeInactive}
                    onCheckedChange={({ checked }) =>
                      onIncludeInactiveChange(checked)
                    }
                  >
                    顯示已刪除樂曲
                  </Switch>
                </Popover.Content>
              </Popover.Positioner>
            </Portal>
          </Popover.Root>

          {onOpenRatingImage == null ? (
            <button
              className={playerClasses["icon-button"]}
              aria-label="下載 CSV"
              title="下載 CSV"
              onClick={onDownloadCSV}
            >
              <IconDownload aria-hidden />
            </button>
          ) : (
            <Menu.Root
              positioning={{ placement: "bottom-end" }}
              onSelect={({ value }) => {
                if (value === "csv") onDownloadCSV()
                if (value === "rating-image") onOpenRatingImage()
              }}
            >
              <Menu.Trigger
                className={playerClasses["icon-button"]}
                aria-label="下載"
                title="下載"
              >
                <IconDownload aria-hidden />
              </Menu.Trigger>
              <Portal>
                <Menu.Positioner>
                  <Menu.Content className={playerClasses["download-menu"]}>
                    <Menu.Item value="csv">下載 CSV</Menu.Item>
                    <Menu.Item value="rating-image">Rating 圖片</Menu.Item>
                  </Menu.Content>
                </Menu.Positioner>
              </Portal>
            </Menu.Root>
          )}
        </div>
      </div>
      <ScoresTour foldersRef={foldersRef} toolsRef={toolsRef} />
    </div>
  )
}

export default ScoresToolbar

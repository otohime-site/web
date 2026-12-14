import { Portal } from "@ark-ui/react/portal"
import { Tour, useTour } from "@ark-ui/react/tour"
import { type RefObject, useEffect } from "react"

import playerClasses from "../pages/Player.module.css"

// Bump the version to show a changed tour once more to everyone.
const STORAGE_KEY = "otohime:scores-tour"
const STORAGE_VERSION = "1"

// Storage can be unavailable (privacy modes, blocked cookies). Then the
// tour stays hidden rather than coming back on every visit.
const hasSeenTour = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === STORAGE_VERSION
  } catch {
    return true
  }
}

const markTourSeen = () => {
  try {
    localStorage.setItem(STORAGE_KEY, STORAGE_VERSION)
  } catch {
    // Nothing to remember it in; it is hidden for this page view anyway.
  }
}

// The score table's first row, as an example of a chart to click; with no
// rows, the table card itself.
const getFirstChartRow = () =>
  document.querySelector<HTMLElement>(
    "#player-score-table tbody > tr:first-child",
  ) ?? document.getElementById("player-score-table")

const nextActions: Tour.StepAction[] = [
  { label: "略過", action: "dismiss" },
  { label: "下一步", action: "next", attrs: { className: "primary" } },
]

interface ScoresTourProps {
  foldersRef: RefObject<HTMLElement | null>
  // Search, sort, settings and download, as one group.
  toolsRef: RefObject<HTMLElement | null>
}

// A first-visit tour of the scores page, one step at a time: the page
// dims, the step's target stays lit, and a bubble beside it explains it.
const ScoresTour = ({ foldersRef, toolsRef }: ScoresTourProps) => {
  const tour = useTour({
    steps: [
      {
        id: "folders",
        type: "tooltip",
        target: () => foldersRef.current,
        placement: "bottom",
        title: "篩選",
        description: (
          <ul>
            <li>
              提供<strong>資料夾</strong>，從 Rating
              組成與特定分類、版本、等級中選擇歌單。
            </li>
            <li>
              <strong>進階模式</strong>可以自訂條件或顯示所有樂曲。
            </li>
          </ul>
        ),
        actions: nextActions,
      },
      {
        id: "tools",
        type: "tooltip",
        target: () => toolsRef.current,
        placement: "bottom",
        title: "搜尋、排序、顯示設定與下載",
        description: (
          <ul>
            <li>
              小螢幕時，<strong>排序</strong>會收進顯示設定。
            </li>
            <li>
              <strong>顯示設定：</strong>是否顯示封面跟刪除曲。
            </li>
            <li>
              <strong>下載：</strong>提供完整成績 CSV 跟 Rating
              圖片（需登入自己的成績單）。
            </li>
          </ul>
        ),
        actions: nextActions,
      },
      {
        id: "chart",
        type: "tooltip",
        target: getFirstChartRow,
        placement: "bottom",
        title: "樂曲詳細",
        description: "點擊樂曲時會出現詳細統計。",
        actions: [
          {
            label: "知道了",
            action: "dismiss",
            attrs: { className: "primary" },
          },
        ],
      },
    ],
    // The page under the dim cannot be clicked; only the buttons (and Esc)
    // end the tour.
    preventInteraction: true,
    closeOnInteractOutside: false,
    spotlightOffset: { x: 4, y: 4 },
    spotlightRadius: 8,
    translations: {
      progressText: ({ current, total }) => `${current + 1} / ${total}`,
    },
    onStatusChange: ({ status }) => {
      if (
        status === "dismissed" ||
        status === "skipped" ||
        status === "completed"
      ) {
        markTourSeen()
      }
    },
  })

  const { start } = tour
  useEffect(() => {
    if (!hasSeenTour()) start()
  }, [start])

  return (
    <Tour.Root tour={tour}>
      <Portal>
        <Tour.Backdrop className={playerClasses["tour-backdrop"]} />
        <Tour.Spotlight className={playerClasses["tour-spotlight"]} />
        <Tour.Positioner className={playerClasses["tour-positioner"]}>
          <Tour.Content className={playerClasses["tour-popover"]}>
            <Tour.Arrow />
            <Tour.Title className={playerClasses["tour-title"]} />
            <Tour.Description className={playerClasses["tour-body"]} />
            <div className={playerClasses["tour-footer"]}>
              <Tour.ProgressText className={playerClasses["tour-step"]} />
              <Tour.Actions>
                {(actions) =>
                  actions.map((action) => (
                    <Tour.ActionTrigger key={action.label} action={action}>
                      {action.label}
                    </Tour.ActionTrigger>
                  ))
                }
              </Tour.Actions>
            </div>
          </Tour.Content>
        </Tour.Positioner>
      </Portal>
    </Tour.Root>
  )
}

export default ScoresTour

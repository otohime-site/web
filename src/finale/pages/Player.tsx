import { Tabs } from "@ark-ui/react/tabs"
import clsx from "clsx"
import { Suspense, lazy, useCallback, useRef, useState } from "react"
import { useMutation, useQuery } from "urql"
import { Params, Redirect, Route, Switch, useLocation } from "wouter"
import IconArchive from "~icons/mdi/archive-outline"
import IconClipboardText from "~icons/mdi/clipboard-text-outline"
import MdiDeleteAlert from "~icons/mdi/delete-alert"
import IconHistory from "~icons/mdi/history"
import IconLock from "~icons/mdi/lock"
import IconPublic from "~icons/mdi/public"

import { PageMeta } from "../../common/components/PageMeta"
import { Alert } from "../../common/components/ui/Alert"
import { useUser } from "../../common/contexts"
import NotFound from "../../common/pages/NotFound"
import { formatDateTime, formatNumericDate } from "../../common/utils/datetime"
import { graphql, readFragment } from "../../graphql"
import Record from "../components/Record"
import { finaleRecordsFields } from "../models/fragments"
import { finalePlayersEditableDocument } from "../models/queries"
import PlayerScores from "./PlayerScores"

import classes from "../../dx_intl/pages/Player.module.css"
import finaleClasses from "./Player.module.css"

// History pulls in Observable Plot; keep it in its own chunk.
const PlayerHistory = lazy(async () => await import("./PlayerHistory"))

const playerTabRoutes = {
  scores: "/",
  history: "/history",
} as const
type PlayerTab = keyof typeof playerTabRoutes

const finaleRecordDocument = graphql(
  `
    query finaleRecord($nickname: String!) {
      finale_players(where: { nickname: { _eq: $nickname } }) {
        id
        updated_at
        private
        finale_record {
          ...finaleRecordsFields
        }
      }
    }
  `,
  [finaleRecordsFields],
)

const deleteFinalePlayerDocument = graphql(`
  mutation deleteFinalePlayer($pk: Int!) {
    delete_finale_players_by_pk(id: $pk) {
      id
    }
  }
`)

// The FiNALE player page, laid out like the DX one: a sticky top bar with
// the player's card and the 成績單 / 歷史紀錄 tabs.
const Player = ({ params }: { params: Params }) => {
  const { user, pending } = useUser()
  const nickname = params.nickname ?? ""
  const playerPath = `/fin/p/${encodeURIComponent(nickname)}`
  const [location, navigate] = useLocation()
  const activeTab: PlayerTab = location.startsWith("/history")
    ? "history"
    : "scores"
  const isHistoryPage = activeTab === "history"
  const [editableResult] = useQuery({
    query: finalePlayersEditableDocument,
    variables: { userId: user?.uid ?? "", nickname },
    pause: user == null,
  })
  // Private score tables are visible to their owner only, so wait for the
  // sign-in state before asking.
  const [recordResult] = useQuery({
    query: finaleRecordDocument,
    variables: { nickname },
    pause: pending,
  })
  const [, deletePlayer] = useMutation(deleteFinalePlayerDocument)

  const [scoresToolbar, setScoresToolbar] = useState<HTMLDivElement | null>(
    null,
  )
  // The top bar condenses once the sentinel above it scrolls under the
  // sticky app header.
  const [condensed, setCondensed] = useState(false)
  const sentinelObserverRef = useRef<IntersectionObserver | null>(null)
  const sentinelRef = useCallback((sentinel: HTMLDivElement | null) => {
    sentinelObserverRef.current?.disconnect()
    sentinelObserverRef.current = null
    if (sentinel == null) return
    const headerHeight =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--app-header-height")
        .trim() || "48px"
    const observer = new IntersectionObserver(
      (entries) => setCondensed(!entries[entries.length - 1].isIntersecting),
      { rootMargin: `-${headerHeight} 0px 0px 0px` },
    )
    observer.observe(sentinel)
    sentinelObserverRef.current = observer
  }, [])
  // Sticky descendants offset below the bar through this variable.
  const topBarObserverRef = useRef<ResizeObserver | null>(null)
  const topBarRef = useCallback((bar: HTMLElement | null) => {
    topBarObserverRef.current?.disconnect()
    topBarObserverRef.current = null
    if (bar == null) {
      document.documentElement.style.removeProperty("--player-top-bar-height")
      return
    }
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        "--player-top-bar-height",
        `${bar.offsetHeight}px`,
      )
    })
    observer.observe(bar)
    topBarObserverRef.current = observer
  }, [])

  if (!/^\/(?:history(?:\/[^/]+)?)?$/.test(location)) {
    return <NotFound />
  }
  if (recordResult.error != null) {
    return (
      <>
        <PageMeta noIndex />
        <Alert severity="error">發生錯誤，請重試。</Alert>
      </>
    )
  }
  if (recordResult.data == null) {
    return null
  }
  const player = recordResult.data.finale_players[0]
  if (player == null) {
    return (
      <>
        <PageMeta noIndex />
        <Alert severity="warning">成績單不存在或為私人成績單。</Alert>
      </>
    )
  }
  const record = readFragment(finaleRecordsFields, player.finale_record)
  const cardName = record?.card_name ?? nickname
  const ownsScoreTable =
    editableResult.error == null &&
    (editableResult.data?.finale_players?.length ?? 0) > 0

  const handleDeletePlayer = async (): Promise<void> => {
    if (
      prompt(`
是否確定要移除成績單？成績單與你在網站上的歷史紀錄將被移除。
此動作無法復原！

如果您已經確定了，請在下面重新輸入你的成績單暱稱（${nickname}）。`) !== nickname
    ) {
      return
    }
    await deletePlayer({ pk: player.id })
    navigate("~/")
  }

  return (
    <>
      <PageMeta
        canonicalPath={isHistoryPage ? `${playerPath}/history` : playerPath}
        description={
          isHistoryPage
            ? `查看 ${cardName} 的舊版 maimai 成績單歷史紀錄。`
            : `查看 ${cardName} 的舊版 maimai 成績單。`
        }
        noIndex={player.private || isHistoryPage}
        title={
          isHistoryPage
            ? `成績單歷史紀錄 - ${cardName} - 舊版 maimai 成績單 - Otohime`
            : `${cardName} - 舊版 maimai 成績單 - Otohime`
        }
      />
      <Tabs.Root
        className={classes.tabs}
        value={activeTab}
        onValueChange={({ value }) =>
          navigate(playerTabRoutes[value as PlayerTab])
        }
      >
        <div
          ref={sentinelRef}
          aria-hidden
          className={classes["top-bar-sentinel"]}
        />
        <header
          ref={topBarRef}
          className={classes["top-bar"]}
          data-condensed={condensed ? "" : undefined}
        >
          <div className={classes["top-bar-info"]}>
            <div className={clsx(!condensed && "card", classes["player-card"])}>
              {record != null ? (
                <Record record={record} condensed={condensed} />
              ) : null}
              <div
                className={`${classes["player-meta"]} ${classes["hide-condensed"]}`}
              >
                <div className={classes["player-identity"]}>
                  {player.private ? (
                    <IconLock
                      aria-label="私人成績單"
                      role="img"
                      title="私人成績單"
                    />
                  ) : (
                    <IconPublic
                      aria-label="公開成績單"
                      role="img"
                      title="公開成績單"
                    />
                  )}
                  <span>{nickname}</span>
                </div>
                <span className={classes["updated-at"]}>
                  {player.updated_at != null ? (
                    <time
                      dateTime={player.updated_at}
                      title={formatDateTime(new Date(player.updated_at))}
                    >
                      {formatNumericDate(new Date(player.updated_at))} 更新
                    </time>
                  ) : (
                    "尚未更新"
                  )}
                </span>
                {ownsScoreTable ? (
                  <button
                    className={classes["edit-button"]}
                    onClick={() => void handleDeletePlayer()}
                  >
                    <MdiDeleteAlert /> 刪除
                  </button>
                ) : null}
              </div>
              {/* FiNALE score tables came over from Semiquaver, the site's
                  name back then, and can no longer be uploaded to. */}
              <p
                className={`${finaleClasses["era-note"]} ${classes["hide-condensed"]}`}
              >
                <IconArchive aria-hidden />
                這是 maimai FiNALE 時期的成績單，當時網站稱為 Semiquaver。
              </p>
            </div>
            <div className={classes["player-toolbar"]}>
              <Tabs.List
                aria-label="成績單頁面"
                className={classes["tabs-list"]}
              >
                <Tabs.Trigger value="scores" className={classes["tab-trigger"]}>
                  <IconClipboardText /> 成績單
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="history"
                  className={classes["tab-trigger"]}
                >
                  <IconHistory /> 歷史紀錄
                </Tabs.Trigger>
                <Tabs.Indicator className={classes["tabs-indicator"]} />
              </Tabs.List>
            </div>
          </div>
          {activeTab === "scores" && record != null ? (
            <div
              ref={setScoresToolbar}
              aria-label="成績單選項"
              className={classes["top-bar-controls"]}
            />
          ) : null}
        </header>
        <Tabs.Content value={activeTab} className={classes["tab-content"]}>
          {activeTab === "scores" ? (
            record == null ? (
              <Alert severity="warning">
                沒有成績可以顯示。可能是還沒有上傳成績。
              </Alert>
            ) : (
              <PlayerScores
                nickname={nickname}
                updatedAt={player.updated_at}
                toolbarContainer={scoresToolbar}
              />
            )
          ) : (
            <Switch>
              <Route path="/history/:hash?">
                {(routeParams) => (
                  <Suspense fallback={<></>}>
                    <PlayerHistory
                      params={{ nickname, hash: routeParams.hash }}
                    />
                  </Suspense>
                )}
              </Route>
              <Route>
                <Redirect to="/" replace />
              </Route>
            </Switch>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </>
  )
}

export default Player

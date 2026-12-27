import clsx from "clsx"
import { type PropsWithChildren, type ReactNode, useState } from "react"
import IconCheck from "~icons/mdi/check"
import IconChevron from "~icons/mdi/chevron-down"
import IconOpenInNew from "~icons/mdi/open-in-new"

import NewPlayerForm from "../../dx_intl/components/NewPlayerForm"
import UserPlayers from "../../dx_intl/components/UserPlayers"
import type { playersForUser } from "../../dx_intl/components/UserPlayers.graphql"
import type { ResultOf } from "../../graphql"
import { isMobile } from "../utils/browser"
import Token from "./Token"
import { LinkButton } from "./ui/Button"

import classes from "./SetupGuide.module.css"

const DX_NET_URL = "https://maimaidx-eng.com/maimai-mobile/"

// Whether the bookmark was added cannot be detected, so the user tells. It is
// kept per user and browser, as each browser needs its own bookmark. Without
// storage, it is asked again on the next visit.
const STORAGE_KEY = "otohime:bookmark-added"

const loadBookmarkAdded = (userId: string): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === userId
  } catch {
    return false
  }
}

const saveBookmarkAdded = (userId: string) => {
  try {
    localStorage.setItem(STORAGE_KEY, userId)
  } catch {
    // Remembered for this page view only.
  }
}

const Step = ({
  number,
  title,
  state,
  children,
}: PropsWithChildren<{
  number: number
  title: string
  state: "done" | "current" | "upcoming"
}>) => {
  const heading = (
    <>
      <span className={classes.marker} aria-hidden>
        {state === "done" ? <IconCheck /> : number}
      </span>
      <span>
        {title}
        {state === "done" ? (
          <span className={classes["visually-hidden"]}>（已完成）</span>
        ) : null}
      </span>
    </>
  )
  return (
    <li
      className={clsx("card", classes.step)}
      data-state={state}
      aria-current={state === "current" ? "step" : undefined}
    >
      {state === "done" ? (
        // Can be opened again, for example to copy the bookmark once more.
        <details>
          <summary className={classes.heading}>
            {heading}
            <IconChevron className={classes.chevron} aria-hidden />
          </summary>
          <div className={classes.content}>{children}</div>
        </details>
      ) : (
        <>
          <h3 className={classes.heading}>{heading}</h3>
          {state === "current" ? (
            <div className={classes.content}>{children}</div>
          ) : null}
        </>
      )}
    </li>
  )
}

/** Leads a new user to the first upload, one step at a time. */
const SetupGuide = ({
  userId,
  data,
  onPlayerCreated,
}: {
  userId: string
  data: ResultOf<typeof playersForUser>
  onPlayerCreated: () => void
}) => {
  const [bookmarkAdded, setBookmarkAdded] = useState(() =>
    loadBookmarkAdded(userId),
  )
  const hasPlayer = data.dx_intl_players.length > 0
  const currentStep = !hasPlayer ? 1 : !bookmarkAdded ? 2 : 3
  const step = (number: number, title: string, content: ReactNode) => (
    <Step
      number={number}
      title={title}
      state={
        number < currentStep
          ? "done"
          : number === currentStep
            ? "current"
            : "upcoming"
      }
    >
      {content}
    </Step>
  )

  return (
    <div className={classes.guide}>
      <h2>開始使用 Otohime</h2>
      <p className={classes.lead}>完成三個步驟，就能看到你的成績單。</p>
      <ol className={classes.steps}>
        {step(
          1,
          "建立成績單",
          hasPlayer ? (
            <UserPlayers data={{ ...data, finale_players: [] }} />
          ) : (
            <NewPlayerForm onCreated={onPlayerCreated} />
          ),
        )}
        {step(
          2,
          "加入更新書籤",
          <>
            <Token isSetup />
            {bookmarkAdded ? null : (
              <button
                type="button"
                className={clsx("primary", classes.next)}
                onClick={() => {
                  saveBookmarkAdded(userId)
                  setBookmarkAdded(true)
                }}
              >
                我加好了
              </button>
            )}
          </>,
        )}
        {step(
          3,
          "上傳成績",
          <>
            <p>
              登入 maimai DX NET 後，點一下剛才加入的書籤，再照著畫面上傳成績。
            </p>
            <a
              className="btn primary"
              href={DX_NET_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconOpenInNew /> 前往 maimai DX NET
            </a>
            {isMobile ? (
              <p className={classes.hint}>
                有些瀏覽器（例如 Android
                Chrome）需要從網址列搜尋「Otohime」才能觸發書籤。
              </p>
            ) : null}
            <p className={classes.hint}>上傳完成後，回到這裡就會看到成績單。</p>
          </>,
        )}
      </ol>
      {data.finale_players.length > 0 ? (
        <section className={clsx("card", classes.legacy)}>
          <h3>舊版 maimai 成績單</h3>
          <UserPlayers data={{ ...data, dx_intl_players: [] }} />
        </section>
      ) : null}
      <p className={classes.transfer}>
        已經有舊帳號？
        <LinkButton href="~/settings">轉移成績單</LinkButton>
      </p>
    </div>
  )
}

export default SetupGuide

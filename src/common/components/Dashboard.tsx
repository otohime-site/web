import clsx from "clsx"
import { useEffect, useEffectEvent, useState } from "react"
import { useQuery } from "urql"
import IconAdd from "~icons/mdi/add"

import UserPlayers from "../../dx_intl/components/UserPlayers"
import { playersForUser } from "../../dx_intl/components/UserPlayers.graphql"
import { dxIntlPlayersFields } from "../../dx_intl/models/fragments.graphql"
import PlayerForm from "../../dx_intl/pages/PlayerForm"
import { readFragment } from "../../graphql"
import SetupGuide from "./SetupGuide"
import Token from "./Token"
import { Alert } from "./ui/Alert"
import { LinkButton } from "./ui/Button"

import classes from "./Dashboard.module.css"

/** The home page of a signed-in user. */
const Dashboard = ({ userId }: { userId: string }) => {
  const [{ data, error }, refetch] = useQuery({
    query: playersForUser,
    variables: { userId },
    requestPolicy: "cache-and-network",
  })
  const reload = () => refetch({ requestPolicy: "network-only" })

  // Scores are uploaded in another tab, so look again when this one is back.
  const onVisible = useEffectEvent(reload)
  useEffect(() => {
    const listener = () => {
      if (document.visibilityState === "visible") onVisible()
    }
    document.addEventListener("visibilitychange", listener)
    return () => document.removeEventListener("visibilitychange", listener)
  }, [])

  const players = readFragment(dxIntlPlayersFields, data?.dx_intl_players ?? [])
  const uploaded = players.find((p) => p.dx_intl_record != null)
  const needsSetup = data != null && uploaded == null
  // Remembered to tell when the first upload arrives while the guide is open.
  const [hadGuide, setHadGuide] = useState(false)
  if (needsSetup && !hadGuide) setHadGuide(true)

  // Refetching keeps the data, so the page does not blink.
  if (data == null) {
    return error != null ? (
      <Alert severity="error">發生問題，請重試。</Alert>
    ) : null
  }
  if (needsSetup) {
    return <SetupGuide userId={userId} data={data} onPlayerCreated={reload} />
  }
  return (
    <div className={classes.my}>
      {hadGuide && uploaded != null ? (
        <div className={classes.uploaded}>
          <Alert severity="info">
            <p>上傳完成！之後只要到 maimai DX NET 點一下書籤，就能更新成績。</p>
            <p>
              <LinkButton
                href={`~/dxi/p/${uploaded.nickname}`}
                className="primary"
              >
                檢視成績單
              </LinkButton>
            </p>
          </Alert>
        </div>
      ) : null}
      <article className={clsx("card", classes["my-players"])}>
        <h4>我的成績單</h4>
        <UserPlayers data={data} />
        <PlayerForm
          params={{}}
          onSaved={reload}
          trigger={
            <button className="primary">
              <IconAdd />
              新增成績單
            </button>
          }
        />
      </article>
      <aside className={clsx("card", classes["update-link"])}>
        <h4>更新書籤</h4>
        <Token />
      </aside>
    </div>
  )
}

export default Dashboard

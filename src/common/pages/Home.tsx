import clsx from "clsx"
import { useState } from "react"
import IconAdd from "~icons/mdi/add"

import DxUserPlayers from "../../dx_intl/components/UserPlayers"
import PlayerForm from "../../dx_intl/pages/PlayerForm"
import { PageMeta, SITE_DESCRIPTION } from "../components/PageMeta"
import Token from "../components/Token"
import { LinkButton } from "../components/ui/Button"
import { useUser } from "../contexts"

import classes from "./Home.module.css"

const HomeComponent = () => {
  const { user, pending } = useUser()
  const [playersRevision, setPlayersRevision] = useState(0)
  if (pending) {
    // Neither the landing page nor the dashboard is right until the sign-in
    // state is known; showing the landing page to a returning user would
    // flash it away a moment later.
    return (
      <PageMeta
        canonicalPath="/"
        description={SITE_DESCRIPTION}
        title="Otohime: maimai DX 國際版成績單集計網站"
      />
    )
  }
  if (user == null) {
    return (
      <>
        <PageMeta
          canonicalPath="/"
          description={SITE_DESCRIPTION}
          title="Otohime: maimai DX 國際版成績單集計網站"
        />
        <div className={classes.hero}>
          <h1>Otohime 是適用於 maimai 國際版的成績單系統。</h1>
          <p>
            完整方便的成績瀏覽介面、豐富的統計資訊，紀錄遊玩點滴、思考進步途徑。
          </p>
          <p>期望能成為您遊玩的好夥伴。</p>
          <p className={classes.actions}>
            <LinkButton href="~/dxi/p/koinu" className="primary">
              成績單範例
            </LinkButton>
            <LinkButton href="~/dxi/s">玩家統計</LinkButton>
          </p>
        </div>
        <div className={classes.features}>
          <section className="card">
            <h2>方便更新</h2>
            <p>
              Otohime 的書籤連結可在電腦與手機、平板瀏覽器上使用，隨時更新。
            </p>
          </section>
          <section className="card">
            <h2>紀錄點滴</h2>
            <p>
              提供完整的成績單資料夾篩選、B50
              圖片匯出、歷史成績等功能，一路陪伴你的遊玩歷程。
            </p>
          </section>
          <section className="card">
            <h2>完整統計</h2>
            <p>
              提供各曲目的 Clear 狀況統計、各 Rating
              的熱門採計曲、各版本難易度別的最難達成排名等項目，方便攻略特定成就。
            </p>
          </section>
        </div>
        <section className={classes["getting-started"]}>
          <h2>如何開始？</h2>
          <ol>
            <li>以 Google 帳號登入。</li>
            <li>建立成績單後，產生書籤並加入到手機或電腦等裝置。</li>
            <li>登入官方 DXNET、點一下書籤，成績就會同步到 Otohime。</li>
          </ol>
        </section>
      </>
    )
  }
  return (
    <div className={classes.my}>
      <PageMeta
        canonicalPath="/"
        description={SITE_DESCRIPTION}
        title="首頁 - Otohime"
      />
      <article className={clsx("card", classes["my-players"])}>
        <h4>我的成績單</h4>
        <DxUserPlayers key={playersRevision} />
        <PlayerForm
          params={{}}
          onSaved={() => setPlayersRevision((revision) => revision + 1)}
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
export default HomeComponent

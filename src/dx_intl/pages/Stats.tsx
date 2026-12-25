import clsx from "clsx"
import { Link, Params, Redirect, Route, Switch, useRoute } from "wouter"

import NotFound from "../../common/pages/NotFound"
import { songStatsHref } from "../models/songStats"
import StatsOverview from "./StatsOverview"
import StatsRatingTarget from "./StatsRatingTarget"
import StatsSong from "./StatsSong"
import StatsSongs from "./StatsSongs"

import classes from "./Stats.module.css"

const LegacySongStatsRedirect = ({ params }: { params: Params }) => (
  <Redirect
    to={songStatsHref(
      params.songId ?? "",
      params.variant === "dx",
      params.difficulty,
    )}
    replace
  />
)

const Stats = () => {
  // Routes are relative to /dxi: the overview is the root, the song list is
  // /s and song pages live at /s/:songId, so anything else under /s is the
  // song section.
  const [overviewActive] = useRoute("/")
  const [ratingTargetActive] = useRoute("/s/rt/*?")
  const songStatsActive = !overviewActive && !ratingTargetActive

  return (
    <div className={classes.layout}>
      <aside className={clsx("card", classes.sidebar)}>
        <h3>玩家統計</h3>
        <nav aria-label="統計頁面">
          <Link
            href="~/dxi"
            className={overviewActive ? classes.active : undefined}
          >
            統計總覽
          </Link>
          <Link
            href="~/dxi/s"
            className={songStatsActive ? classes.active : undefined}
          >
            樂曲統計
          </Link>
          <Link
            href="~/dxi/s/rt/14000"
            className={ratingTargetActive ? classes.active : undefined}
          >
            Rating 目標
          </Link>
        </nav>
      </aside>
      <div className={classes.content}>
        <Switch>
          <Route path="/" component={StatsOverview} />
          <Route path="/s" component={StatsSongs} />
          <Route path="/s/rt/:rating" component={StatsRatingTarget} />
          <Route
            path="/s/:songId/:variant/:difficulty?"
            component={LegacySongStatsRedirect}
          />
          <Route path="/s/:songId" component={StatsSong} />
          <Route component={NotFound} />
        </Switch>
      </div>
    </div>
  )
}

export default Stats

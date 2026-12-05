import { Route, Switch, useLocation } from "wouter"

import { PageMeta } from "../common/components/PageMeta"
import NotFound from "../common/pages/NotFound"
import Player from "./pages/Player"
import PlayerForm from "./pages/PlayerForm"
import Stats from "./pages/Stats"

const NewPlayerDialog = () => {
  const [, navigate] = useLocation()

  return (
    <>
      <PageMeta
        canonicalPath="/dxi/p/new"
        noIndex
        title="新增成績單 - Otohime"
      />
      <PlayerForm
        params={{}}
        open
        onOpenChange={(open) => {
          if (!open) navigate("~/", { replace: true })
        }}
      />
    </>
  )
}

const DxIntl = () => (
  <Switch>
    <Route path="/p/new" component={NewPlayerDialog} />
    {/* The player routes (scores/edit/history/image) nest under the
          shared player layout with the sticky top bar. */}
    <Route path="/p/:nickname" nest component={Player} />
    {/* The stats overview is the /dxi root; the song list and song pages
          live under /s. Both share the stats sidebar layout. */}
    <Route path="/" component={Stats} />
    <Route path="/s/*?" component={Stats} />
    <Route component={NotFound} />
  </Switch>
)
export default DxIntl

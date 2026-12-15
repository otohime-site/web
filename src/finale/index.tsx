import { Route, Switch } from "wouter"

import NotFound from "../common/pages/NotFound"
import Player from "./pages/Player"

const Finale = () => (
  <Switch>
    {/* The scores and history tabs nest under the shared player layout. */}
    <Route path="/p/:nickname" nest component={Player} />
    <Route component={NotFound} />
  </Switch>
)

export default Finale

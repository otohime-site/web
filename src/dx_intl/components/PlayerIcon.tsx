import { useState } from "react"

import { getIconUrl } from "../models/icon"

import classes from "./PlayerIcon.module.css"

/** The player's DX NET icon. Purely decorative, so it hides if it fails. */
const PlayerIcon = ({ icon }: { icon: string }) => {
  const [failedIcon, setFailedIcon] = useState<string>()
  if (failedIcon === icon) return null
  return (
    <img
      className={classes.icon}
      src={getIconUrl(icon)}
      alt=""
      width={64}
      height={64}
      // Do not tell DX NET which site the visitor is on.
      referrerPolicy="no-referrer"
      onError={() => setFailedIcon(icon)}
    />
  )
}

export default PlayerIcon

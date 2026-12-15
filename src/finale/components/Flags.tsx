import clsx from "clsx"

import {
  comboFlagLabels,
  comboFlags,
  syncFlagLabels,
  syncFlags,
} from "../models/constants"

import classes from "./Flag.module.css"

// FiNALE's own flags in its lettering: silver and gold FC, AP, AP+ and
// sync 100. No flag keeps the flag's space, so columns stay aligned.
const comboFlagNames = {
  "": "",
  fc_silver: "FC",
  fc_gold: "FC",
  ap: "AP",
  ap_plus: "AP+",
} as const

export const ComboFlag = ({ flag }: { flag: (typeof comboFlags)[number] }) => (
  <span
    className={clsx(
      classes.flag,
      flag === "fc_silver" && classes["flag-fc-silver"],
      flag === "fc_gold" && classes["flag-fc-gold"],
      flag === "ap" && classes["flag-ap"],
      flag === "ap_plus" && classes["flag-ap-plus"],
    )}
    title={comboFlagLabels[flag] || undefined}
    aria-label={comboFlagLabels[flag] || undefined}
    aria-hidden={flag === "" || undefined}
    role={flag === "" ? undefined : "img"}
  >
    {comboFlagNames[flag]}
  </span>
)

export const SyncFlag = ({ flag }: { flag: (typeof syncFlags)[number] }) => (
  <span
    className={clsx(classes.flag, flag === "100" && classes["flag-100"])}
    title={syncFlagLabels[flag] || undefined}
    aria-label={syncFlagLabels[flag] || undefined}
    aria-hidden={flag === "" || undefined}
    role={flag === "" ? undefined : "img"}
  >
    {flag}
  </span>
)

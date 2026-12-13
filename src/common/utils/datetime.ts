const relativeUnits = {
  year: 86400000 * 365,
  month: 86400000 * 30,
  day: 86400000,
  hour: 3600000,
  minute: 60000,
  second: 1000,
}

const dtf = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
})
const df = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "long",
  day: "numeric",
})
const numericDf = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
const monthDf = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "long",
})
const timeDf = new Intl.DateTimeFormat("zh-TW", {
  hour: "numeric",
  minute: "numeric",
})
const weekdayNarrowDf = new Intl.DateTimeFormat("zh-TW", {
  weekday: "narrow",
})
const rtf = new Intl.RelativeTimeFormat("zh-TW", { style: "short" })

export const formatDate = (input: Date): string => {
  return df.format(input)
}
export const formatNumericDate = (input: Date): string => {
  return numericDf.format(input)
}
export const formatDateTime = (input: Date): string => {
  return dtf.format(input)
}

export const formatMonth = (input: Date): string => {
  return monthDf.format(input)
}
export const formatTime = (input: Date): string => {
  return timeDf.format(input)
}
export const formatWeekdayNarrow = (input: Date): string => {
  return weekdayNarrowDf.format(input)
}

export const formatRelative = (input: Date): string => {
  const now = new Date()
  const delta = input.getTime() - now.getTime()
  const absDelta = Math.abs(delta)
  const unit =
    (Object.keys(relativeUnits) as Array<keyof typeof relativeUnits>).find(
      (u) => {
        return absDelta > relativeUnits[u]
      },
    ) ?? "second"
  const val =
    delta > 0
      ? Math.floor(delta / relativeUnits[unit])
      : Math.ceil(delta / relativeUnits[unit])
  return rtf.format(val, unit)
}

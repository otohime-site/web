const ICON_BASE_URL = "https://assets.otohi.me/dxi/icon/"

export const getIconUrl = (icon: string): string =>
  `${ICON_BASE_URL}${icon}.png`

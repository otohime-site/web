// FIXME: Temporary workaround. Load player icons straight from the production
// DX NET, which serves them without a login, but may block or move them at any
// time. Switch to our own copies once the server provides them:
// https://assets.otohi.me/dxi/icon/<name>.png
const ICON_BASE_URL = "https://maimaidx-eng.com/maimai-mobile/img/Icon/"

export const getIconUrl = (icon: string): string =>
  `${ICON_BASE_URL}${icon}.png`

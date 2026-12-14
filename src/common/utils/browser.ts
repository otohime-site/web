import { useSyncExternalStore } from "react"

// Phones and tablets get different flows in a few places: they cannot drag the
// bookmarklet link to a bookmark bar, and their browsers (in-app browsers such
// as LINE in particular) tend to block the sign-in popup, so they sign in with
// a full-page redirect instead. iPadOS 13+ reports itself as Macintosh, hence
// the extra touch-points check.
export const isMobile =
  /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

// Whether a media query matches now, kept current as the window changes.
// For what CSS cannot switch, such as a label or a title attribute.
export const useMediaQuery = (query: string): boolean =>
  useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener("change", onChange)
      return () => list.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
  )

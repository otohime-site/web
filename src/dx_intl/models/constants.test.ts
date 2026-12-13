import { describe, expect, test } from "vitest"

import { getClosestRatingTarget, versionReleases, versions } from "./constants"

describe("getClosestRatingTarget", () => {
  test.each([
    [14874, 14750],
    [14875, 15000],
    [15000, 15000],
    [15124, 15000],
    [15125, 15250],
  ])("maps rating %i to group %i", (rating, target) => {
    expect(getClosestRatingTarget(rating)).toBe(target)
  })

  test.each([
    [13000, 14000],
    [16710, 16500],
  ])("clamps out-of-range rating %i to group %i", (rating, target) => {
    expect(getClosestRatingTarget(rating)).toBe(target)
  })
})

describe("versionReleases", () => {
  test("follows the version order", () => {
    const order = versionReleases.map(({ version }) =>
      versions.indexOf(version),
    )
    expect(order).toEqual([...order].sort((a, b) => a - b))
    const starts = versionReleases.map(({ start }) => start.getTime())
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
  })

  test("starts at the 06:00 (UTC+8) reset", () => {
    for (const { start } of versionReleases) {
      expect(start.getUTCHours()).toBe(22)
      expect(start.getUTCMinutes()).toBe(0)
    }
  })
})

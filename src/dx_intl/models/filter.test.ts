import { describe, expect, it } from "vitest"

import { ScoreTableEntry } from "./aggregation"
import {
  Condition,
  SCORE_MAX,
  SCORE_MIN,
  defaultCondition,
  filterEntryConditions,
  getConditionsTitle,
  isEffectiveCondition,
  matchesSongSearch,
} from "./filter"

const entry = (score?: number): ScoreTableEntry =>
  ({
    title: "World's end loneliness",
    artist: "打打だいず",
    score,
  }) as ScoreTableEntry

describe("score advanced condition", () => {
  it("starts with the 97–99% score range", () => {
    const condition = defaultCondition("score")
    expect(condition).toEqual({ key: "score", range: [97, 99] })
    expect(isEffectiveCondition(condition)).toBe(true)
  })

  it("treats the full range as effective", () => {
    expect(
      isEffectiveCondition({ key: "score", range: [SCORE_MIN, SCORE_MAX] }),
    ).toBe(true)
  })

  it("matches inclusive score bounds and treats unplayed charts as 0", () => {
    const conditions: Condition[] = [{ key: "score", range: [100, 100.5] }]
    expect(filterEntryConditions(entry(100), conditions)).toBe(true)
    expect(filterEntryConditions(entry(100.5), conditions)).toBe(true)
    expect(filterEntryConditions(entry(99.9999), conditions)).toBe(false)
    expect(filterEntryConditions(entry(), conditions)).toBe(false)

    const zeroConditions: Condition[] = [{ key: "score", range: [0, 0] }]
    expect(filterEntryConditions(entry(), zeroConditions)).toBe(true)
  })

  it("describes the selected percentage range", () => {
    expect(getConditionsTitle([{ key: "score", range: [100, 100.5] }])).toBe(
      "成績 100.0%〜100.5%",
    )
  })
})

describe("DX score advanced condition", () => {
  it("defaults to the five-star range", () => {
    const condition = defaultCondition("dx_score")
    expect(condition).toEqual({ key: "dx_score", range: [97, 100] })
    expect(getConditionsTitle([condition])).toBe("DX 分數 97.0%〜100.0%")
  })

  it("matches the displayed percentage inclusively alongside achievement", () => {
    const conditions: Condition[] = [
      { key: "dx_score", range: [95, 96.9] },
      { key: "score", range: [100, 101] },
    ]
    const matches = (rate: number, score = 100) =>
      filterEntryConditions(
        { ...entry(score), dx_score_rate: rate },
        conditions,
      )
    expect(matches(0.9499)).toBe(false)
    expect(matches(0.95)).toBe(true)
    expect(matches(0.9696)).toBe(true)
    expect(matches(0.97)).toBe(false)
    expect(matches(0.95, 99)).toBe(false)
  })

  it("allows floating-point noise at both DX percentage bounds", () => {
    const conditions: Condition[] = [
      { key: "dx_score", range: [95 + 1e-12, 96.9 - 1e-12] },
    ]
    for (const dx_score_rate of [0.95, 0.969]) {
      expect(
        filterEntryConditions({ ...entry(), dx_score_rate }, conditions),
      ).toBe(true)
    }
  })

  it("keeps zero scores but excludes missing rates even at full range", () => {
    const condition: Condition = { key: "dx_score", range: [0, 100] }
    expect(isEffectiveCondition(condition)).toBe(true)
    expect(filterEntryConditions(entry(), [condition])).toBe(false)
    expect(
      filterEntryConditions({ ...entry(), dx_score_rate: 0 }, [condition]),
    ).toBe(true)
  })
})

describe("song search", () => {
  it("searches title and artist case-insensitively", () => {
    expect(matchesSongSearch(entry(), "LONELINESS")).toBe(true)
    expect(matchesSongSearch(entry(), "打打だいず")).toBe(true)
    expect(matchesSongSearch(entry(), "missing")).toBe(false)
  })

  it("allows terms to match across title and artist", () => {
    expect(matchesSongSearch(entry(), "world 打打")).toBe(true)
    expect(matchesSongSearch(entry(), "  ")).toBe(true)
  })
})

import { expect, test } from "vitest"

import { songStatsHref } from "./songStats"

test.each([
  [false, undefined, ""],
  [false, "3", ""],
  [true, undefined, "?variant=dx"],
  [true, "3", "?variant=dx"],
  [false, "0", "?difficulty=0"],
  [true, "4", "?variant=dx&difficulty=4"],
  [true, "5", "?variant=dx"],
  [false, "invalid", ""],
])(
  "song stats link for deluxe=%s, difficulty=%s",
  (deluxe, difficulty, query) => {
    expect(songStatsHref("472cec1c", deluxe, difficulty)).toBe(
      `~/dxi/s/472cec1c${query}`,
    )
  },
)

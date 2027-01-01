import { describe, expect, it } from "vitest"

import {
  type Candidate,
  chooseDestination,
  countMatches,
  orderCandidates,
  isBindingConflict,
  pickCandidate,
  pickClearPlayerId,
} from "./friendCode"

const candidate = (
  player_id: number,
  status: Candidate["status"],
  stored: number,
): Candidate => ({ player_id, status, stored, shared: stored, lower: 0 })

describe("pickCandidate", () => {
  it("prefers the first match over an empty player", () => {
    const candidates = [
      candidate(1, "match", 2000),
      candidate(2, "match", 1500),
      candidate(3, "not_enough_data", 0),
    ]
    expect(pickCandidate(candidates)?.player_id).toBe(1)
  })

  it("picks the only empty player when nothing matches", () => {
    const candidates = [
      candidate(1, "no_match", 2000),
      candidate(2, "not_enough_data", 50),
      candidate(3, "not_enough_data", 0),
    ]
    expect(pickCandidate(candidates)?.player_id).toBe(3)
  })

  it("picks nothing when it is unclear", () => {
    expect(pickCandidate([])).toBeUndefined()
    expect(pickCandidate([candidate(1, "no_match", 2000)])).toBeUndefined()
    expect(
      pickCandidate([
        candidate(1, "not_enough_data", 0),
        candidate(2, "not_enough_data", 0),
      ]),
    ).toBeUndefined()
  })
})

describe("pickClearPlayerId", () => {
  const player = (id: number, card_name?: string) => ({
    id,
    dx_intl_record: card_name == null ? null : { card_name },
  })
  const players = [player(1, "A"), player(2, "B"), player(3, "B"), player(4)]

  it("uses the linked player whatever its card name", () => {
    expect(
      pickClearPlayerId({
        players,
        boundPlayerId: 2,
        hasFriendCode: true,
        cardName: "A",
      }),
    ).toBe(2)
  })

  it("asks when the friend code is not linked yet", () => {
    expect(
      pickClearPlayerId({ players, hasFriendCode: true, cardName: "A" }),
    ).toBeUndefined()
  })

  it("needs exactly one card name match without a friend code", () => {
    const pick = (cardName: string) =>
      pickClearPlayerId({ players, hasFriendCode: false, cardName })
    expect(pick("A")).toBe(1)
    expect(pick("B")).toBeUndefined()
    expect(pick("C")).toBeUndefined()
  })
})

describe("orderCandidates", () => {
  const blank = candidate(3, "not_enough_data", 0)
  const old = candidate(1, "no_match", 2000)
  const other = candidate(2, "not_enough_data", 50)

  it("puts a single suggested blank sheet above mismatches", () => {
    expect(orderCandidates([old, other, blank])).toEqual([blank, old, other])
  })

  it("preserves the ranking when a sheet matches or several are empty", () => {
    const matched = [candidate(4, "match", 500), old, blank]
    const ambiguous = [old, blank, candidate(5, "not_enough_data", 0)]
    expect(orderCandidates(matched)).toEqual(matched)
    expect(orderCandidates(ambiguous)).toEqual(ambiguous)
  })
})

describe("chooseDestination", () => {
  const input = {
    players: [
      { id: 1, dx_intl_record: { card_name: "A" } },
      { id: 2, dx_intl_record: null },
    ],
    hasFriendCode: true,
    cardName: "A",
  }
  const blank = candidate(2, "not_enough_data", 0)
  const mismatch = candidate(1, "no_match", 1000)

  it("confirms an existing link even when the card name changed", () => {
    expect(chooseDestination({ ...input, boundPlayerId: 2 })).toEqual({
      name: "confirming",
      playerId: 2,
    })
  })

  it("reviews the only eligible blank or matching sheet", () => {
    for (const sheet of [blank, candidate(1, "match", 1000)]) {
      expect(chooseDestination({ ...input, candidates: [sheet] })).toEqual({
        name: "review",
        playerId: sheet.player_id,
      })
    }
  })

  it("never skips a choice just because there is a recommendation", () => {
    expect(
      chooseDestination({ ...input, candidates: [mismatch, blank] }),
    ).toEqual({ name: "choosing" })
  })

  it("keeps the picker for unavailable, uncertain or mismatched sheets", () => {
    for (const candidates of [
      [],
      [mismatch],
      [candidate(1, "not_enough_data", 50)],
    ]) {
      expect(chooseDestination({ ...input, candidates })).toEqual({
        name: "choosing",
      })
    }
  })

  it("only confirms a unique name when the friend code is missing", () => {
    const fallback = { ...input, hasFriendCode: false }
    expect(chooseDestination(fallback)).toEqual({
      name: "confirming",
      playerId: 1,
    })
    expect(
      chooseDestination({
        ...fallback,
        players: [
          input.players[0],
          { id: 2, dx_intl_record: { card_name: "A" } },
        ],
      }),
    ).toEqual({ name: "choosing" })
  })
})

describe("countMatches", () => {
  it("leaves out charts with a higher stored score", () => {
    expect(countMatches({ shared: 248, lower: 2 })).toBe(246)
    expect(countMatches({ shared: 248, lower: 248 })).toBe(0)
  })
})

describe("isBindingConflict", () => {
  it("tells conflicts from other errors", () => {
    const error = (...messages: string[]) => ({
      graphQLErrors: messages.map((message) => ({ message })),
    })
    expect(isBindingConflict(error("friend_code_used"))).toBe(true)
    expect(isBindingConflict(error("player_already_bound"))).toBe(true)
    expect(isBindingConflict(error("bad_player"))).toBe(true)
    expect(isBindingConflict(error("internal_error"))).toBe(false)
    expect(isBindingConflict(error())).toBe(false)
  })
})

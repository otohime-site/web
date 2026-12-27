import { describe, expect, it } from "vitest"

import { type Candidate, isBindingConflict, pickCandidate } from "./friendCode"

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

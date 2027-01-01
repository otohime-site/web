import type { ResultOf } from "../../graphql"
import type { rankCandidates } from "../pages/DxIntl.graphql"

export type Candidate = ResultOf<
  typeof rankCandidates
>["dxIntlRankCandidates"][number]

/**
 * A suggested match or empty sheet. Only skip the picker for a sole eligible sheet.
 * `candidates` come from the server, best match first.
 */
export const pickCandidate = (
  candidates: Candidate[],
): Candidate | undefined => {
  const match = candidates.find((c) => c.status === "match")
  if (match != null) return match
  // A new user has just created an empty player for the first import.
  const empty = candidates.filter((c) => c.stored === 0)
  return empty.length === 1 ? empty[0] : undefined
}

/**
 * Stored charts that fit the DX NET player: played there too, and not with a
 * higher stored score, as best scores never go down.
 */
export const countMatches = ({
  shared,
  lower,
}: Pick<Candidate, "shared" | "lower">): number => shared - lower

interface PlayerSelection {
  players: { id: number; dx_intl_record: { card_name: string } | null }[]
  boundPlayerId?: number
  hasFriendCode: boolean
  cardName: string
}

/**
 * The player to suggest without a choice: the linked one or, if the friend code
 * could not be read, the only one with the same card name.
 */
export const pickClearPlayerId = ({
  players,
  boundPlayerId,
  hasFriendCode,
  cardName,
}: PlayerSelection): number | undefined => {
  if (boundPlayerId != null) return boundPlayerId
  if (hasFriendCode) return undefined
  const matches = players.filter(
    (p) => p.dx_intl_record?.card_name === cardName,
  )
  return matches.length === 1 ? matches[0].id : undefined
}

/** Keep the server order except for a single suggested blank sheet. */
export const orderCandidates = (candidates: Candidate[]): Candidate[] => {
  const suggested = pickCandidate(candidates)
  if (!suggested || suggested === candidates[0]) return candidates
  return [suggested, ...candidates.filter((c) => c !== suggested)]
}

type Destination =
  | { name: "choosing" }
  | { name: "confirming" | "review"; playerId: number }

export const chooseDestination = (
  input: PlayerSelection & { candidates?: Candidate[] },
): Destination => {
  const playerId = pickClearPlayerId(input)
  if (playerId != null) return { name: "confirming", playerId }
  if (input.candidates?.length === 1) {
    const suggested = pickCandidate(input.candidates)
    if (suggested) return { name: "review", playerId: suggested.player_id }
  }
  return { name: "choosing" }
}

const BINDING_CONFLICTS = [
  "friend_code_used",
  "player_already_bound",
  "bad_player",
]

/**
 * Whether binding failed because the player and the friend code do not belong
 * together (anymore), so that uploading could overwrite another player's
 * scores. Anything else is a network or server problem.
 */
export const isBindingConflict = (error: {
  graphQLErrors: { message: string }[]
}): boolean =>
  error.graphQLErrors.some((e) => BINDING_CONFLICTS.includes(e.message))

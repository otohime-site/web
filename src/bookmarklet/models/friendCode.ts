import type { ResultOf } from "../../graphql"
import type { rankCandidates } from "../pages/DxIntl.graphql"

export type Candidate = ResultOf<
  typeof rankCandidates
>["dxIntlRankCandidates"][number]

/**
 * The player to preselect for a DX NET account that is not linked yet.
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

const BINDING_CONFLICTS = [
  "friend_code_used",
  "player_already_bound",
  "bad_player",
]

/**
 * Whether binding failed because the player and the friend code do not belong
 * together (anymore), so that uploading could overwrite another account's
 * scores. Anything else is a network or server problem.
 */
export const isBindingConflict = (error: {
  graphQLErrors: { message: string }[]
}): boolean =>
  error.graphQLErrors.some((e) => BINDING_CONFLICTS.includes(e.message))

import { createSerializer, parseAsStringLiteral, createParser } from "nuqs"

import { difficulties } from "./constants"

export const songStatsParsers = {
  variant: parseAsStringLiteral(["std", "dx"]).withDefault("std"),
  difficulty: createParser({
    parse: (value) => {
      const index = Number(value)
      return String(index) === value && difficulties[index] != null
        ? index
        : null
    },
    serialize: String,
  }).withDefault(3), // MASTER
}

const serializeSongStats = createSerializer(songStatsParsers)

export const songStatsHref = (
  songId: string,
  deluxe: boolean,
  difficulty?: string,
) =>
  serializeSongStats(`~/dxi/s/${encodeURIComponent(songId)}`, {
    variant: deluxe ? "dx" : "std",
    difficulty:
      difficulty == null ? null : songStatsParsers.difficulty.parse(difficulty),
  })

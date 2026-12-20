// Writes schema.graphql: what the app can reach through Hasura, i.e. the
// `user` role's schema plus whatever only the bookmarklet's `importer` role
// adds (its record/score upload mutations). `anonymous` is a subset of `user`,
// so it adds nothing.
//
// Usage: node scripts/generate-schema.ts (needs the dev Hasura on :8580)

import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import {
  type DefinitionNode,
  type DocumentNode,
  Kind,
  buildASTSchema,
  parse,
  printSchema,
} from "graphql"

const endpoint = "http://localhost:8580/v1/graphql"
const adminSecret = "development-hasura-secret"
const roles = ["user", "importer"] as const

const root = resolve(import.meta.dirname, "..")
const gqlTada = join(root, "node_modules/.bin/gql-tada")

const introspect = (role: string, dir: string): DocumentNode => {
  const output = join(dir, `${role}.graphql`)
  execFileSync(
    gqlTada,
    [
      "generate",
      "schema",
      endpoint,
      "--header",
      `X-Hasura-Admin-Secret: ${adminSecret}`,
      "--header",
      `X-Hasura-Role: ${role}`,
      "--output",
      output,
    ],
    { stdio: "inherit" },
  )
  return parse(readFileSync(output, "utf8"))
}

const nameOf = (def: DefinitionNode): string | undefined =>
  "name" in def && def.name != null ? def.name.value : undefined

// Adds the types, fields, input fields and enum values of `extra` that `base`
// lacks. Definitions both sides have are expected to agree, so only missing
// members are copied.
const merge = (base: DocumentNode, extra: DocumentNode): DocumentNode => {
  const definitions = [...base.definitions]
  const index = new Map(definitions.map((def, i) => [nameOf(def), i]))
  for (const def of extra.definitions) {
    const name = nameOf(def)
    const i = index.get(name)
    if (name === undefined || i === undefined) {
      if (name !== undefined) index.set(name, definitions.length)
      if (def.kind !== Kind.SCHEMA_DEFINITION) definitions.push(def)
      continue
    }
    const current = definitions[i]
    if (
      (def.kind === Kind.OBJECT_TYPE_DEFINITION &&
        current.kind === Kind.OBJECT_TYPE_DEFINITION) ||
      (def.kind === Kind.INPUT_OBJECT_TYPE_DEFINITION &&
        current.kind === Kind.INPUT_OBJECT_TYPE_DEFINITION)
    ) {
      const have = new Set(current.fields?.map((f) => f.name.value))
      const added = (def.fields ?? []).filter((f) => !have.has(f.name.value))
      if (added.length > 0) {
        definitions[i] = {
          ...current,
          fields: [...(current.fields ?? []), ...added],
        } as typeof current
      }
    } else if (
      def.kind === Kind.ENUM_TYPE_DEFINITION &&
      current.kind === Kind.ENUM_TYPE_DEFINITION
    ) {
      const have = new Set(current.values?.map((v) => v.name.value))
      const added = (def.values ?? []).filter((v) => !have.has(v.name.value))
      if (added.length > 0) {
        definitions[i] = {
          ...current,
          values: [...(current.values ?? []), ...added],
        }
      }
    }
  }
  return { ...base, definitions }
}

const dir = mkdtempSync(join(tmpdir(), "otohime-schema-"))
try {
  const [base, ...rest] = roles.map((role) => introspect(role, dir))
  const merged = rest.reduce(merge, base)
  // Round-trip through a built schema so invalid merges fail here, and the
  // output is printed the same way gql.tada prints a single schema.
  writeFileSync(
    join(root, "schema.graphql"),
    printSchema(buildASTSchema(merged)) + "\n",
  )
  console.log(`Wrote schema.graphql (${roles.join(" + ")})`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}

import { resolve } from "node:path"

import { resolveGraphQLModule, transform } from "@gql.tada/content-mapper"
import { type Plugin, transformWithOxc } from "vite"

const tsconfig = resolve(import.meta.dirname, "../tsconfig.app.json")

// TypeScript only type-checks .graphql files through the content mapper and
// never emits them, so turn each one into the same module TypeScript sees.
export const graphqlFiles = (): Plugin => ({
  name: "graphql-files",
  async transform(source, id) {
    if (!id.endsWith(".graphql")) return
    const { text } = transform(source, {
      fileName: id,
      // The mapper's `module` option, without an extension: Vite only maps
      // .js to .ts inside TypeScript files.
      graphqlModule: resolveGraphQLModule(tsconfig, id, "./src/graphql"),
    })
    const result = await transformWithOxc(text, `${id}.ts`, { lang: "ts" })
    return { code: result.code, map: result.map, moduleType: "js" }
  },
})

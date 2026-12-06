import { resolve } from "path"

import react from "@vitejs/plugin-react"
import { visualizer } from "rollup-plugin-visualizer"
import icons from "unplugin-icons/vite"
import { defineConfig } from "vite"

import { graphqlFiles } from "./vite/graphql-files.ts"

export default defineConfig({
  plugins: [
    react(),
    graphqlFiles(),
    icons({ compiler: "jsx", jsx: "react" }),
    visualizer({ filename: "stats-go.html" }),
  ],
  build: {
    // Using library mode will result in large bundle
    // https://stackoverflow.com/questions/73713323/
    rollupOptions: {
      input: resolve(import.meta.dirname, "src/bookmarklet/entry.tsx"),
      output: {
        format: "iife",
        dir: resolve(import.meta.dirname, "dist"),
        entryFileNames: "ryugujo.js",
      },
    },
  },
})

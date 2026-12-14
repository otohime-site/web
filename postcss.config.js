import OpenProps from "open-props"
import postcssJitProps from "postcss-jit-props"
import postcssNesting from "postcss-nesting"
import postcssPresetEnv from "postcss-preset-env"

export default {
  plugins: [
    postcssJitProps(OpenProps),
    postcssNesting(),
    postcssPresetEnv({
      browsers: ">0.2% and not dead",
      features: {
        // Lightning CSS (Vite's minifier) lowers light-dark() instead. This
        // plugin numbers its toggle variables per file, and re-declares
        // var()-based :root tokens on `:root *`, so toggles from different
        // files collide in browsers without native light-dark().
        "light-dark-function": false,
      },
    }),
  ],
}

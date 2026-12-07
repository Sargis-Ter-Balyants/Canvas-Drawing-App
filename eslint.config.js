import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/", "test-results/", "playwright-report/", "node_modules/"],
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    ...js.configs.recommended,
    rules: { ...js.configs.recommended.rules, "no-undef": "off" },
  },
  ...tseslint.configs.recommended,
);

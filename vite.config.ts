import tailwindcss from "@tailwindcss/vite";
import { voidReact } from "@void/react/plugin";
import { voidPlugin } from "void";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [voidPlugin(), voidReact({ react: { compiler: true } }), tailwindcss()],
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: {
      include: ["lib/**/*.ts"],
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
  lint: {
    ignorePatterns: ["dist/**", "void.lock.json"],
    // Playwright fixtures without dependencies are declared as `async ({}, use) => …`.
    rules: { "no-empty-pattern": ["warn", { allowObjectPatternsAsParameters: true }] },
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    indent: "tab",
    ignorePatterns: ["dist/**", "void.lock.json"],
  },
});

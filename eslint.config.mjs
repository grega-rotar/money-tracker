import expoConfig from "eslint-config-expo/flat.js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.expo/**",
      "**/coverage/**",
      "apps/api/drizzle/**",
      "**/expo-env.d.ts",
    ],
  },
  // Mobile app: Expo's recommended rules (React, hooks, import resolution).
  ...expoConfig.map((c) => ({ ...c, files: c.files ?? ["apps/mobile/**/*.{js,jsx,ts,tsx}"] })),
  {
    files: ["apps/mobile/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.jest } },
  },
  // Design rule (PRD playful redesign FR-1): colours come from lib/theme.ts tokens only.
  {
    files: ["apps/mobile/{app,components,lib}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "apps/mobile/components/brand/**", "apps/mobile/lib/theme.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Literal[value=/^#[0-9a-fA-F]{3,8}$/]", message: "Use a colour token from lib/theme.ts" },
      ],
    },
  },
  // API and shared core: strict TypeScript rules.
  ...tseslint.configs.recommended.map((c) => ({
    ...c,
    files: ["apps/api/**/*.ts", "packages/**/*.ts"],
  })),
  {
    files: ["apps/api/**/*.ts", "packages/**/*.ts"],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["**/*.cjs", "**/metro.config.js", "**/babel.config.js"],
    languageOptions: { globals: { ...globals.node }, sourceType: "commonjs" },
  },
];

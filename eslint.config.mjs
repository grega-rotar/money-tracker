import expoConfig from "eslint-config-expo/flat.js";
import globals from "globals";
import tseslint from "typescript-eslint";

/** FR-6: AI is marked by `<AiMark />`, never the Ionicons sparkles glyph. */
const noSparkles = { selector: 'Literal[value="sparkles"]', message: "Use <AiMark /> for AI" };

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
  // Design rules (PRD playful redesign FR-1, FR-6). Both share `no-restricted-syntax`, and a
  // later config replaces an earlier one's options, so the narrower block repeats the AI rule.
  {
    files: ["apps/mobile/{app,components,lib}/**/*.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", noSparkles] },
  },
  {
    files: ["apps/mobile/{app,components,lib}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "apps/mobile/components/brand/**", "apps/mobile/lib/theme.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Literal[value=/^#[0-9a-fA-F]{3,8}$/]", message: "Use a colour token from lib/theme.ts" },
        noSparkles,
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

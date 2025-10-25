// eslint.config.js - ESLint 9 flat config for frontend-docs CLI tool

import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist", "node_modules", "eslint.config.js"],
  },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,js}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.node },
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: "module",
        project: "./tsconfig.test.json", // Includes both src and tests
      },
    },
    rules: {
      // TypeScript rules aligned with frontend project
      "@typescript-eslint/no-empty-interface": "off",
      "@typescript-eslint/no-empty-object-type": "off",

      // Allow any type with comment explanation requirement
      "@typescript-eslint/no-explicit-any": [
        "warn",
        {
          "ignoreRestArgs": true
        }
      ],

      // Turn off unused vars for now to focus on critical issues
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          "argsIgnorePattern": "^_",
          "varsIgnorePattern": "^_",
          "caughtErrorsIgnorePattern": "^_"
        }
      ],
    },
  }
);
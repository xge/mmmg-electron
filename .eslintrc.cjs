/* eslint-env node */
require("@rushstack/eslint-patch/modern-module-resolution");

module.exports = {
  root: true,
  env: {
    browser: true,
    commonjs: true,
    es6: true,
    node: true
  },
  extends: [
    "plugin:vue/vue3-recommended",
    "@vue/eslint-config-typescript/recommended",
    "@vue/eslint-config-prettier/skip-formatting",
    "prettier"
  ],
  rules: {
    "@typescript-eslint/ban-ts-comment": ["error", {"ts-ignore": "allow-with-description"}],
    "@typescript-eslint/explicit-function-return-type": "error",
    "@typescript-eslint/explicit-module-boundary-types": "off",
    "@typescript-eslint/no-empty-function": ["error", {allow: ["arrowFunctions"]}],
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-non-null-assertion": "off",
    "@typescript-eslint/no-var-requires": "off",
    "@typescript-eslint/no-unused-vars": "warn",
    "vue/require-default-prop": "off",
    "vue/multi-word-component-names": "off",
    "prettier/prettier": "warn"
  },
  overrides: [
    {
      files: ["*.vue"],
      rules: {
        "vue/no-deprecated-slot-attribute": "off"
      }
    }
  ]
};

const nextCoreWebVitals = require("eslint-config-next/core-web-vitals");

module.exports = [
  ...nextCoreWebVitals,
  {
    ignores: ["node_modules/**", ".next/**"],
  },
];

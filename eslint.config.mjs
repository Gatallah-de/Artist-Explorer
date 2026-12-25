import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", ".cache/**", "mockups/**", "test-results/**", "playwright-report/**", "next-env.d.ts"] },
  ...next,
  ...typescript,
  {
    rules: {
      // Answers from MusicBrainz and the others have no types of their own
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
];

export default config;

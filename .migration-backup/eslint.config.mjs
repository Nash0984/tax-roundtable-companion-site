import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // The site uses plain <a> links on purpose: every page is plain HTML that works without
      // Next.js's client-side router, including the demo copy, which has no router at all.
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  {
    // src/browser holds plain browser scripts, not React components, so Next.js's router is not there.
    files: ["src/browser/**/*.ts"],
    rules: { "@next/next/no-location-assign-relative-destination": "off" },
  },
  {
    ignores: [".next/**", "out/**", "dist/**", "coverage/**", "public/*.js", "next-env.d.ts"],
  },
];

export default eslintConfig;

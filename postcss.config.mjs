import browsers from "next/dist/shared/lib/modern-browserslist-target.js";

// Keep Next's defaults except for rounding (width > 700px) up to 701px.
// Fractional viewports must match the same ranges as window.matchMedia.
const config = {
  plugins: {
    "next/dist/compiled/postcss-flexbugs-fixes": {},
    "next/dist/compiled/postcss-preset-env": {
      browsers,
      autoprefixer: { flexbox: "no-2009" },
      stage: 3,
      features: { "custom-properties": false, "media-query-ranges": false },
    },
  },
};

export default config;

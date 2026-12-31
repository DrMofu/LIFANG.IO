import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Only versioned production requests can be reused across releases.
function fingertrickAsset(name: string) {
  const bytes = readFileSync(join(__dirname, "public", "fingertricks", name));
  const version = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
  return { name, version, url: `${name}?v=${version}` };
}

const motion = fingertrickAsset("classic-v2.bin.br");
const glove = fingertrickAsset("glove-v2.bin.br");
const assets = [motion, glove];
// A zero quality value explicitly disables the coding.
function accepts(encoding: "br" | "gzip") {
  return {
    type: "header" as const, key: "accept-encoding",
    value: String.raw`(?:.*,\s*)?${encoding}(?:\s*;\s*q=(?:1(?:\.0*)?|0\.\d{0,2}[1-9]\d{0,2}))?\s*(?:,.*)?`,
  };
}
const acceptsBr = accepts("br");
const production = process.env.NODE_ENV === "production";

// Keep the original titles as permanent aliases even when the article is renamed.
const legacyArticles = [
  { id: 1, slug: "basic-cube-notation", zh: "认识魔方公式", en: "Understanding Cube Notation" },
  { id: 2, slug: "beginner-layer-by-layer", zh: "层先法教程（校对中，未完成）" },
  { id: 3, slug: "pll-six-sticker-recognition", zh: "PLL 六格观察法", en: "Six-Sticker PLL Recognition" },
];

// Keep filesystem access out of the request path.
const tutorials = join(__dirname, "src/content/tutorials");
const englishTutorials = readdirSync(tutorials, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => JSON.parse(readFileSync(join(tutorials, entry.name, "metadata.json"), "utf8")))
  .filter(article => !article.draft && article.locales.en)
  .map(article => article.slug);

const searchLocales = ["zh", "en"] as const;
const searchPath = (locale: string) => `/search/index.${locale}.json`;
const searchHeaders: { source: string; headers: { key: string; value: string }[] }[] = [];

// Load the same server-side TypeScript readers as the site, once per production build.
async function buildSearchFiles() {
  const { createJiti } = await import("jiti");
  const load = createJiti(__filename, {
    alias: { "@": join(__dirname, "src"), "server-only": require.resolve("next/dist/compiled/server-only/empty") },
  });
  const { buildSearch }: typeof import("./src/lib/search/build") = load("./src/lib/search/build");
  mkdirSync(join(__dirname, "public/search"), { recursive: true });
  for (const locale of searchLocales) {
    const source = searchPath(locale);
    const body = JSON.stringify(await buildSearch(locale));
    const output = join(__dirname, "public", source);
    if (!existsSync(output) || readFileSync(output, "utf8") !== body) writeFileSync(output, body);
    const tag = createHash("sha256").update(body).digest("hex");
    searchHeaders.push({ source, headers: [
      { key: "Cache-Control", value: "public, no-cache" },
      { key: "ETag", value: `W/"${tag}"` },
      { key: "Vary", value: "Accept-Encoding" },
    ] });
  }
}

const nextConfig: NextConfig = {
  env: {
    ENGLISH_TUTORIALS: englishTutorials.join(","),
    FINGERTRICK_MOTION: production ? motion.url : motion.name,
    FINGERTRICK_GLOVE: production ? glove.url : glove.name,
  },
  async headers() {
    return [...searchHeaders, ...assets.flatMap(({ name, version }) => {
      const source = `/fingertricks/${name}`;
      const gzip = source.replace(/\.br$/, ".gz");
      return [
        { source, headers: [{ key: "Vary", value: "Accept-Encoding" }] },
        { source, has: [acceptsBr], headers: [
          { key: "Content-Type", value: "application/octet-stream" },
          { key: "Content-Encoding", value: "br" },
        ] },
        { source, has: [accepts("gzip")], missing: [acceptsBr],
          headers: [{ key: "Content-Encoding", value: "gzip" }] },
        ...(production ? [source, gzip].map(path => ({
          source: path,
          has: [{ type: "query" as const, key: "v", value: version }],
          headers: [{ key: "Cache-Control", value: "public, max-age=604800, immutable" }],
        })) : []),
      ];
    })];
  },
  async rewrites() {
    return {
      beforeFiles: [...(production ? [] : searchLocales.map(locale => ({
        source: searchPath(locale), destination: `/search/preview/${locale}`,
      }))), ...assets.map(({ name }) => ({
        source: `/fingertricks/${name}`,
        missing: [acceptsBr],
        destination: `/fingertricks/${name.replace(/\.br$/, ".gz")}`,
      }))],
      afterFiles: [],
      fallback: [],
    };
  },
  turbopack: {},
  images: {
    localPatterns: [
      { pathname: "**", search: "" },
      { pathname: "/articles/*/cover" },
    ],
  },
  async redirects() {
    return legacyArticles.flatMap(({ id, slug, zh, en }) => {
      const destination = `/articles/${slug}`;
      return [
        { source: `/articles/${id}`, destination, permanent: true },
        { source: `/articles/${encodeURIComponent(zh)}`, destination, permanent: true },
        ...(en ? [{ source: `/articles/${encodeURIComponent(en)}`, destination: `/en${destination}`, permanent: true }] : []),
      ];
    });
  },
  webpack(config) {
    // Invalidate cached CSS when the media query transform changes.
    if (config.cache?.type === "filesystem") {
      config.cache.buildDependencies.postcss = [join(__dirname, "postcss.config.mjs")];
    }
    // cubing/search intentionally uses runtime module resolution and a Worker fallback graph.
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      {
        module: /node_modules[\\/]cubing[\\/].*chunk-YLS2ZYML\.js$/,
        message: /Critical dependency: the request of a dependency is an expression/,
      },
      /Circular dependency between chunks with runtime \(\d+, (?:webpack|webpack-runtime)\)/,
    ];

    return config;
  },
};

// Ship the small WOFF2 subsets in the initial, content-hashed CSS. No font
// request or client-side readiness gate is needed after the first paint.
function buildFontStylesheet() {
  // Regenerate the UI subsets with tools/font-subsets/build.py when the source fonts change.
  const faces = [
    ["Inter", "400 900", "inter-ui"],
    ["JetBrains Mono", "600", "jetbrains-mono-ui-600"],
    ["LiFang Timer", "700", "lifang-timer"],
    ["LiFang Timer", "800", "lifang-timer-800"],
  ];
  const css = faces.map(([family, weight, file]) => {
    const data = readFileSync(join(__dirname, "public", "fonts", `${file}.woff2`), "base64");
    return `@font-face{font-family:"${family}";font-weight:${weight};font-display:block;src:url("data:font/woff2;base64,${data}") format("woff2")}`;
  }).join("\n");
  const output = join(__dirname, "src", "styles", "fonts.generated.css");
  if (!existsSync(output) || readFileSync(output, "utf8") !== css) writeFileSync(output, css);
}

buildFontStylesheet();

export default async function config(phase: string) {
  if (phase === PHASE_PRODUCTION_BUILD) await buildSearchFiles();
  return nextConfig;
}

import type { NextConfig } from "next";

// Keep the original titles as permanent aliases even when the article is renamed.
const legacyArticles = [
  { id: 1, slug: "basic-cube-notation", zh: "认识魔方公式", en: "Understanding Cube Notation" },
  { id: 2, slug: "beginner-layer-by-layer", zh: "层先法教程（校对中，未完成）" },
  { id: 3, slug: "pll-six-sticker-recognition", zh: "PLL 六格观察法", en: "Six-Sticker PLL Recognition" },
];

const nextConfig: NextConfig = {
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

export default nextConfig;

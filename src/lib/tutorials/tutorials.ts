import "server-only";

import { promises as fs } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { LANGUAGE_TAGS, localizedPath, SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/i18n";

const TUTORIALS_ROOT = path.join(process.cwd(), "src", "content", "tutorials");
const ARTICLE_ID_PATTERN = /^[1-9]\d*$/;

type TutorialLocaleMetadata = {
  title: string;
  description: string;
  searchTitle?: string;
  searchDescription?: string;
  contentFile: string;
  cover: string;
};

type TutorialMetadata = {
  id: number;
  slug: string;
  draft?: boolean;
  noIndex?: boolean;
  order: number;
  defaultLocale: string;
  locales: Record<string, TutorialLocaleMetadata>;
};

export type TutorialSummary = TutorialLocaleMetadata & {
  id: number;
  slug: string;
  availableLocales: Locale[];
  noIndex: boolean;
  coverUrl: string;
  href: string;
};

export type TutorialArticle = TutorialSummary & {
  markdown: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeFileName(value: string) {
  return path.basename(value) === value && !value.includes("..") && !value.includes("/") && !value.includes("\\");
}

function parseMetadata(value: unknown, directoryName: string): TutorialMetadata {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    !Number.isInteger(value.id) ||
    value.id < 1 ||
    value.slug !== directoryName
  ) {
    throw new Error(`Invalid tutorial metadata in ${directoryName}`);
  }

  const { draft, noIndex, order, defaultLocale, locales } = value;
  if (
    (draft !== undefined && typeof draft !== "boolean") ||
    (noIndex !== undefined && typeof noIndex !== "boolean") ||
    typeof order !== "number" ||
    typeof defaultLocale !== "string" ||
    !isRecord(locales)
  ) {
    throw new Error(`Incomplete tutorial metadata in ${directoryName}`);
  }

  for (const [locale, entry] of Object.entries(locales)) {
    if (
      !isRecord(entry) ||
      typeof entry.title !== "string" ||
      typeof entry.description !== "string" ||
      (entry.searchTitle !== undefined && typeof entry.searchTitle !== "string") ||
      (entry.searchDescription !== undefined && typeof entry.searchDescription !== "string") ||
      typeof entry.contentFile !== "string" ||
      !isSafeFileName(entry.contentFile) ||
      typeof entry.cover !== "string" ||
      !isSafeFileName(entry.cover)
    ) {
      throw new Error(`Invalid ${locale} tutorial content metadata in ${directoryName}`);
    }
  }

  return value as TutorialMetadata;
}

async function readMetadata(directoryName: string) {
  const metadataPath = path.join(TUTORIALS_ROOT, directoryName, "metadata.json");
  const source = await fs.readFile(metadataPath, "utf8");
  const metadata: unknown = JSON.parse(source);
  // Legacy articles keep locale metadata inline. A localized folder owns its article and cover.
  const folders: string[] = [];
  if (isRecord(metadata) && isRecord(metadata.locales)) {
    const locales = metadata.locales;
    await Promise.all(Object.entries(locales).map(async ([language, entry]) => {
      if (typeof entry !== "string") return;
      if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(language) || entry !== language + "/metadata.json") {
        throw new Error(`Invalid locale file for ${directoryName}/${language}`);
      }
      const file = path.join(TUTORIALS_ROOT, directoryName, language, "metadata.json");
      locales[language] = JSON.parse(await fs.readFile(file, "utf8"));
      folders.push(language);
    }));
  }
  const parsed = parseMetadata(metadata, directoryName);
  for (const language of folders) {
    const entry = parsed.locales[language];
    entry.contentFile = path.join(language, entry.contentFile);
    entry.cover = path.join(language, entry.cover);
  }
  return parsed;
}

function availableLocales(metadata: TutorialMetadata) {
  return SUPPORTED_LOCALES.filter((locale) => Boolean(metadata.locales[LANGUAGE_TAGS[locale]]));
}

function toSummary(metadata: TutorialMetadata, locale: Locale): TutorialSummary {
  const language = LANGUAGE_TAGS[locale];
  return {
    id: metadata.id,
    slug: metadata.slug,
    availableLocales: availableLocales(metadata),
    noIndex: metadata.noIndex === true,
    ...metadata.locales[language],
    coverUrl: `/articles/${metadata.id}/cover?locale=${language}&v=3`,
    href: localizedPath(`/articles/${metadata.slug}`, locale),
  };
}

const readAllMetadata = cache(async function readAllMetadata() {
  const entries = await fs.readdir(TUTORIALS_ROOT, { withFileTypes: true });
  const metadata = await Promise.all(
    entries.filter((entry) => entry.isDirectory()).map((entry) => readMetadata(entry.name)),
  );

  const ids = new Set<number>();
  for (const item of metadata) {
    if (ids.has(item.id)) throw new Error(`Duplicate tutorial id ${item.id}`);
    ids.add(item.id);
  }

  return metadata.filter((item) => !item.draft).sort((a, b) => a.order - b.order);
});

async function findVisibleMetadataById(articleId: string) {
  if (!ARTICLE_ID_PATTERN.test(articleId)) return null;
  const id = Number(articleId);
  const metadata = (await readAllMetadata()).find((item) => item.id === id);
  return metadata ?? null;
}

export async function getUntranslatedTutorialPaths() {
  return (await readAllMetadata())
    .filter((item) => availableLocales(item).length === 1)
    .map((item) => `/articles/${item.slug}`);
}

export const getTutorials = cache(async function getTutorials(locale: Locale) {
  return (await readAllMetadata())
    .filter((item) => item.locales[LANGUAGE_TAGS[locale]])
    .map((item) => toSummary(item, locale));
});

export const getTutorial = cache(async function getTutorial(
  slug: string,
  locale: Locale,
): Promise<TutorialArticle | null> {
  const summary = (await getTutorials(locale)).find((item) => item.slug === slug);
  if (!summary) return null;
  const markdown = await fs.readFile(
    path.join(TUTORIALS_ROOT, summary.slug, summary.contentFile),
    "utf8",
  );
  return { ...summary, markdown };
});

export async function getTutorialCover(articleId: string, locale: string | null) {
  try {
    const metadata = await findVisibleMetadataById(articleId);
    if (!metadata) return null;
    const cover = metadata.locales[locale ?? metadata.defaultLocale]?.cover;
    if (!cover) return null;
    return await fs.readFile(path.join(TUTORIALS_ROOT, metadata.slug, cover));
  } catch (error) {
    if (isMissingFileError(error)) return null;
    throw error;
  }
}

function isMissingFileError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

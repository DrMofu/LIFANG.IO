import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppFooter, AppTopbar } from "@/components/shell/app-shell";
import { TutorialMarkdown } from "@/components/tutorials/tutorial-markdown";
import { TutorialTableOfContents } from "@/components/tutorials/tutorial-table-of-contents";
import { LANGUAGE_TAGS, localizedPath, type Locale } from "@/lib/i18n/i18n";
import { localizedMetadata, siteUrl } from "@/lib/seo";
import { JsonLd } from "@/components/json-ld";
import { getTutorial, getTutorials } from "@/lib/tutorials/tutorials";
import { getTutorialHeadings } from "@/lib/tutorials/tutorial-headings";

export type ArticlePageProps = { params: Promise<{ id: string }> };

export async function articleParams(locale: Locale) {
  return (await getTutorials(locale)).map(({ slug }) => ({ id: slug }));
}

export async function articleMetadata({ params }: ArticlePageProps, locale: Locale): Promise<Metadata> {
  const tutorial = await getTutorial((await params).id, locale);
  if (!tutorial) notFound();

  const shareTitle = tutorial.searchTitle ?? tutorial.title;
  return localizedMetadata({
    path: `/articles/${tutorial.slug}`,
    locale,
    title: tutorial.title,
    shareTitle: locale === "zh" ? `${shareTitle}｜立方` : `${shareTitle} | LiFang.io`,
    description: tutorial.searchDescription ?? tutorial.description,
    cover: tutorial.coverUrl,
    locales: tutorial.availableLocales,
    noIndex: tutorial.noIndex,
  });
}

export async function TutorialArticlePage({ params, locale }: ArticlePageProps & { locale: Locale }) {
  const tutorial = await getTutorial((await params).id, locale);
  if (!tutorial) notFound();
  const headings = getTutorialHeadings(tutorial.markdown);
  const copy = locale === "en"
    ? { back: "Back to tutorials", tableOfContents: "On this page" }
    : { back: "返回教程", tableOfContents: "文章目录" };

  return (
    <div className="app tutorial-app">
      {!tutorial.noIndex && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: tutorial.title,
          description: tutorial.searchDescription ?? tutorial.description,
          inLanguage: LANGUAGE_TAGS[locale],
          mainEntityOfPage: siteUrl(tutorial.href),
          image: siteUrl(tutorial.coverUrl),
        }} />
      )}
      <AppTopbar />
      <main className="tutorial-scroll">
        <div className="tutorial-article-layout">
          <TutorialTableOfContents headings={headings} label={copy.tableOfContents} />

          <article className="tutorial-article">
            <Link href={localizedPath("/articles", locale)} className="tutorial-back-link">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="m12.5 4-6 6 6 6" />
              </svg>
              {copy.back}
            </Link>

            <div className="tutorial-article-surface">
              <header className="tutorial-article-header">
                <h1>{tutorial.title}</h1>
                <p>{tutorial.description}</p>
              </header>

              <TutorialMarkdown markdown={tutorial.markdown} />
            </div>
          </article>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}

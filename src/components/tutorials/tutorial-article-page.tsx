import type { Metadata } from "next";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { notFound } from "next/navigation";
import { AppFooter, AppTopbar } from "@/components/shell/app-shell";
import { TutorialMarkdown } from "@/components/tutorials/tutorial-markdown";
import { TutorialPllRecognition } from "@/components/tutorials/tutorial-pll-recognition";
import { TutorialTableOfContents } from "@/components/tutorials/tutorial-table-of-contents";
import { LANGUAGE_TAGS, localizedPath, type Locale } from "@/lib/i18n/i18n";
import { localizedMetadata, siteUrl } from "@/lib/seo";
import { JsonLd } from "@/components/json-ld";
import { getTutorial, getTutorials } from "@/lib/tutorials/tutorials";
import { index, pllUi, pllCasePath, pllCaseSlug, pllGuideSlug } from "@/lib/tutorials/pll-recognition";
import { pllCaseCopy } from "@/lib/tutorials/pll-recognition-seo";
import { getTutorialHeadings } from "@/lib/tutorials/tutorial-headings";

export type ArticlePageProps = { params: Promise<{ id: string; caseSlug?: string }> };

export async function articleParams(locale: Locale) {
  return (await getTutorials(locale)).map(({ slug }) => ({ id: slug }));
}

async function resolveArticle(params: ArticlePageProps["params"], locale: Locale) {
  const { id, caseSlug } = await params;
  const tutorial = await getTutorial(id, locale);
  if (!tutorial) notFound();
  const isPllGuide = tutorial.slug === pllGuideSlug;
  const item = caseSlug && isPllGuide ? index.find(item => pllCaseSlug(item.id) === caseSlug) : undefined;
  if (caseSlug && !item) notFound();
  const copy = item && pllCaseCopy(item.id, locale);
  const path = item ? pllCasePath(item.id) : "/articles/" + tutorial.slug;
  const headline = copy?.title ?? tutorial.searchTitle ?? tutorial.title;
  const description = copy?.description ?? tutorial.searchDescription ?? tutorial.description;
  return { tutorial, item, isPllGuide, path, headline, description };
}

export async function articleMetadata({ params }: ArticlePageProps, locale: Locale): Promise<Metadata> {
  const { tutorial, path, headline, description, isPllGuide } = await resolveArticle(params, locale);
  const shareTitle = headline + (isPllGuide ? pllUi[locale].siteSuffix : locale === "zh" ? "｜立方" : " | LiFang.io");
  const metadata = localizedMetadata({
    path, locale, title: tutorial.title, shareTitle, description,
    cover: tutorial.coverUrl,
    locales: tutorial.availableLocales,
    noIndex: tutorial.noIndex,
  });
  // Keep the identifying pattern visible at the start of a narrow browser tab.
  return isPllGuide ? { ...metadata, title: shareTitle } : metadata;
}

function pllArticle(markdown: string) {
  const [lead, body] = markdown.split("<!-- introduction -->");
  const [intro, featureIntro] = body?.split("<!-- example -->") ?? [];
  if (!lead || !intro || !featureIntro) throw new Error("Missing PLL article introduction or example marker");
  return {
    lead: <TutorialMarkdown markdown={lead.trim()} />,
    intro: <ReactMarkdown>{intro}</ReactMarkdown>,
    featureIntro: <ReactMarkdown>{featureIntro}</ReactMarkdown>,
  };
}

export async function TutorialArticlePage({ params, locale }: ArticlePageProps & { locale: Locale }) {
  const { tutorial, item, isPllGuide, path, headline, description } = await resolveArticle(params, locale);
  const url = siteUrl(localizedPath(path, locale));
  const headings = getTutorialHeadings(tutorial.markdown);
  const copy = isPllGuide ? pllUi[locale] : locale === "en"
    ? { back: "Back to tutorials", tableOfContents: "On this page" }
    : { back: "返回教程", tableOfContents: "文章目录" };
  const backLink = (
    <Link href={localizedPath("/articles", locale)} className="tutorial-back-link">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="m12.5 4-6 6 6 6" />
      </svg>
      {copy.back}
    </Link>
  );

  return (
    <div className="app tutorial-app">
      {!tutorial.noIndex && (
        <JsonLd data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: isPllGuide ? headline : tutorial.title,
          description,
          inLanguage: LANGUAGE_TAGS[locale],
          mainEntityOfPage: url,
          ...(item && { isPartOf: { "@type": "Article", name: tutorial.title, url: siteUrl(tutorial.href) } }),
          image: siteUrl(tutorial.coverUrl),
        }} />
      )}
      {item && !tutorial.noIndex && <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: pllUi[locale].breadcrumb, item: siteUrl(localizedPath("/articles", locale)) },
          { "@type": "ListItem", position: 2, name: tutorial.title, item: siteUrl(tutorial.href) },
          { "@type": "ListItem", position: 3, name: headline, item: url },
        ],
      }} />}
      <AppTopbar />
      <main className="tutorial-scroll">
        {isPllGuide ? (
          <TutorialPllRecognition caseId={item?.id} title={tutorial.title} locale={locale}
            backLink={backLink} contentsLabel={copy.tableOfContents} article={pllArticle(tutorial.markdown)} />
        ) : (
          <div className="tutorial-article-layout">
            <TutorialTableOfContents headings={headings} label={copy.tableOfContents} />
            <article className="tutorial-article">
              {backLink}
              <div className="tutorial-article-surface">
                <header className="tutorial-article-header">
                  <h1>{tutorial.title}</h1>
                  <p>{tutorial.description}</p>
                </header>
                <TutorialMarkdown markdown={tutorial.markdown} />
              </div>
            </article>
          </div>
        )}
      </main>
      <AppFooter />
    </div>
  );
}

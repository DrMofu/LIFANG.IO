import { useLanguage } from "@/components/i18n/language-provider";
import { LANGUAGE_TAGS, localizedPath, SUPPORTED_LOCALES } from "@/lib/i18n/i18n";
import { siteUrl } from "@/lib/seo";

// React hoists these tags into <head> on both static renders and history changes.
export function PageMetadata({ path, title, description }: { path: string; title: string; description: string }) {
  const { locale } = useLanguage();
  const zh = locale === "zh";
  const canonical = siteUrl(localizedPath(path, locale));
  const image = siteUrl("/practice.jpg");
  const shareTitle = zh ? `${title}｜立方` : `${title} | LiFang.io`;
  return (
    <>
      <title>{shareTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {SUPPORTED_LOCALES.map((language) => (
        <link key={language} rel="alternate" hrefLang={LANGUAGE_TAGS[language]} href={siteUrl(localizedPath(path, language))} />
      ))}
      <link rel="alternate" hrefLang="x-default" href={siteUrl(path)} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="LiFang.io" />
      <meta property="og:url" content={canonical} />
      <meta property="og:locale" content={zh ? "zh_CN" : "en_US"} />
      <meta property="og:title" content={shareTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={shareTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />
    </>
  );
}

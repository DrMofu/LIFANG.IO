import { HomeLandingApp } from "@/components/home-landing-app";
import { JsonLd } from "@/components/json-ld";
import { pageMetadata, SITE_URL } from "@/lib/seo";

export const metadata = pageMetadata("/", "zh");

export default function Home() {
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "LiFang.io",
        alternateName: "立方",
        url: SITE_URL,
      }} />
      <HomeLandingApp />
    </>
  );
}

import { LegalPage } from "@/components/legal-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/privacy", "zh");

export default function PrivacyPage() {
  return <LegalPage document="privacy" locale="zh" />;
}

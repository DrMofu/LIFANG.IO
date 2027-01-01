import { LegalPage } from "@/components/legal-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/privacy", "en");

export default function PrivacyPage() {
  return <LegalPage document="privacy" locale="en" />;
}

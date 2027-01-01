import { LegalPage } from "@/components/legal-page";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/terms", "zh");

export default function TermsPage() {
  return <LegalPage document="terms" locale="zh" />;
}

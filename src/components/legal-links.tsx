import Link from "next/link";
import { localizedPath, type Locale } from "@/lib/i18n/i18n";

export function PrivacyLink({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <Link className={className} href={localizedPath("/privacy", locale)}>
      {locale === "zh" ? "隐私政策" : "Privacy policy"}
    </Link>
  );
}

export function LegalLinks({ locale }: { locale: Locale }) {
  return (
    <nav className="settings-footer-links" aria-label={locale === "zh" ? "隐私与条款" : "Privacy and terms"}>
      <PrivacyLink locale={locale} className="settings-footer-link" />
      <Link className="settings-footer-link" href={localizedPath("/terms", locale)}>
        {locale === "zh" ? "服务条款" : "Terms of service"}
      </Link>
    </nav>
  );
}

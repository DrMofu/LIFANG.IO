import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { AuthProvider } from "@/components/auth/auth-provider";
import { ButtonFocusManager } from "@/components/shell/button-focus-manager";
import { CubeAppearanceProvider } from "@/components/cube/cube-appearance-provider";
import { CubeConnectionProvider } from "@/components/connection/cube-connection-provider";
import { LanguageProvider } from "@/components/i18n/language-provider";
import { NotificationProvider } from "@/components/notifications/notification-provider";
import { ScrollbarVisibilityProvider } from "@/components/shell/scrollbar-visibility-provider";
import { SystemNotificationProvider } from "@/components/notifications/system-notification-dialog";
import { getSiteTitle, LANGUAGE_STORAGE_KEY } from "@/lib/i18n/i18n";
import { getRequestLocale } from "@/lib/i18n/request-locale";
import { ScreenWakeLockProvider } from "@/components/shell/screen-wake-lock";
import "./globals.css";

// An expired language cookie can leave the server and the saved browser language out of sync.
// Only in that case, reserve the space for translated server content until hydration.
const checkStoredLanguage = `try {
  const saved = localStorage.getItem("${LANGUAGE_STORAGE_KEY}");
  if ((saved === "zh" || saved === "en") && !document.documentElement.lang.startsWith(saved)) {
    const guard = document.createElement("style");
    guard.id = "pending-language";
    guard.textContent = ".topbar,.home-nav,.home-actions,.tutorial-scroll{visibility:hidden}";
    document.head.appendChild(guard);
  }
} catch {}`;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return {
    title: {
      default: getSiteTitle(locale),
      template: `${locale === "zh" ? "立方" : "LIFANG.IO"} | %s`,
    },
    description: locale === "zh" ? "魔方练习小站" : "Rubik's Cube practice and algorithm learning",
    icons: {
      icon: "/li-fang-logo.png",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialLocale = await getRequestLocale();

  return (
    <html lang={initialLocale === "zh" ? "zh-CN" : "en"}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: checkStoredLanguage }} />
      </head>
      <body suppressHydrationWarning>
        <ButtonFocusManager />
        <LanguageProvider initialLocale={initialLocale}>
          <NotificationProvider>
            <SystemNotificationProvider>
              <AuthProvider>
                <CubeAppearanceProvider>
                  <CubeConnectionProvider>
                    <ScrollbarVisibilityProvider />
                    <ScreenWakeLockProvider>{children}</ScreenWakeLockProvider>
                  </CubeConnectionProvider>
                </CubeAppearanceProvider>
              </AuthProvider>
            </SystemNotificationProvider>
          </NotificationProvider>
        </LanguageProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}

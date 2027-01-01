import { ArchiveStartup } from "@/components/records/archive-startup";
import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { AccountProvider } from "@/components/auth/account-entry";
import { AuthProvider } from "@/components/auth/auth-provider";
import { TooltipLayer } from "@/components/ui/tooltip-layer";
import { ButtonFocusManager } from "@/components/shell/button-focus-manager";
import { CubeAppearanceProvider } from "@/components/cube/cube-appearance-provider";
import { CubeConnectionProvider } from "@/components/connection/cube-connection-provider";
import { LanguageDocument } from "@/components/i18n/language-provider";
import { NotificationProvider } from "@/components/notifications/notification-provider";
import { ScrollbarVisibilityProvider } from "@/components/shell/scrollbar-visibility-provider";
import { SystemNotificationProvider } from "@/components/notifications/system-notification-dialog";
import { SITE_URL } from "@/lib/seo";
import { getUntranslatedTutorialPaths } from "@/lib/tutorials/tutorials";
import { ScreenWakeLockProvider } from "@/components/shell/screen-wake-lock";
import { SiteVisitors } from "@/components/shell/site-visitors";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  icons: { icon: "/li-fang-logo.png" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const untranslatedPaths = await getUntranslatedTutorialPaths();
  return (
    <LanguageDocument untranslatedPaths={untranslatedPaths}>
      <ButtonFocusManager />
      <TooltipLayer />
      <NotificationProvider>
        <ArchiveStartup />
        <SystemNotificationProvider>
          <AuthProvider>
            <CubeAppearanceProvider>
              <CubeConnectionProvider>
                <ScrollbarVisibilityProvider />
                <SiteVisitors>
                  <AccountProvider>
                    <ScreenWakeLockProvider>{children}</ScreenWakeLockProvider>
                  </AccountProvider>
                </SiteVisitors>
              </CubeConnectionProvider>
            </CubeAppearanceProvider>
          </AuthProvider>
        </SystemNotificationProvider>
      </NotificationProvider>
      <Analytics />
      <SpeedInsights />
    </LanguageDocument>
  );
}

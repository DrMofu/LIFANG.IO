"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { recordBluefyNoticeShown, shouldShowBluefyNotice } from "@/lib/connection/bluefy-notice";

export const BLUEFY_URL = "https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055";

function BluefyNoticeDescription() {
  const { t } = useLanguage();
  const parts = t("connection.environment.bluefyRequired").split(/(Bluefy\s*浏览器|Bluefy browser)/g);

  return (
    <>
      {parts.map((part, index) => index === parts.length - 2 ? (
        <a
          key={index}
          className="bluefy-app-store-link"
          href={BLUEFY_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          {part}
        </a>
      ) : part)}
    </>
  );
}

export function useBluefyNotice() {
  const [open, setOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return shouldShowBluefyNotice(navigator, window.localStorage);
    } catch {
      return false;
    }
  });
  const close = useCallback(() => setOpen(false), []);
  return { open, close };
}

export function BluefyNoticeDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!recordBluefyNoticeShown(window.localStorage)) {
      onClose();
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  return (
    <dialog
      ref={dialogRef}
      className="system-notice-dialog bluefy-notice-dialog"
      aria-labelledby="bluefy-notice-title"
      aria-describedby="bluefy-notice-description"
      onCancel={onClose}
    >
      <header className="bluefy-notice-head">
        <h2 id="bluefy-notice-title" className="ui-section-title">{t("connection.bluefyNoticeTitle")}</h2>
        <button type="button" className="system-notice-close" aria-label={t("connection.bluefyNoticeClose")} onClick={onClose}>×</button>
      </header>
      <p id="bluefy-notice-description" className="bluefy-notice-description"><BluefyNoticeDescription /></p>
    </dialog>
  );
}

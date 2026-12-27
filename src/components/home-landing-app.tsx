"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { ArrowUpRight, Copy, MessageCircleMore } from "lucide-react";
import { useNotification } from "@/components/notifications/notification-provider";
import { DISCORD_INVITE, QQ_GROUP } from "@/lib/community";
import Link from "next/link";
import { localizedPath } from "@/lib/i18n/i18n";
import Image from "next/image";
import banner from "../../public/banner.png";
import bannerEn from "../../public/banner-en.png";
import { AppFooter, CompactConnectButton, LanguageToggleButton, NavIcon } from "@/components/shell/app-shell";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useCubeConnection } from "@/components/connection/cube-connection-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import type { MessageKey } from "@/lib/i18n/i18n-messages";
import { expandMoveNotation } from "@/lib/cube/algorithms";
import { type SmartCubeApi, mountSmartCube } from "@/lib/cube/smart-cube";

const HOME_NAV: Array<{ href: string; labelKey: MessageKey; icon: string }> = [
  { href: "/practice", labelKey: "nav.practice", icon: "practice" },
  { href: "/formulas", labelKey: "nav.formulas", icon: "cube" },
  { href: "/articles", labelKey: "nav.tutorials", icon: "tutorials" },
  { href: "/stats", labelKey: "nav.stats", icon: "stats" },
  { href: "/settings", labelKey: "nav.settings", icon: "settings" },
];

export function HomeLandingApp() {
  const { t, locale } = useLanguage();
  const cubeMountRef = useRef<HTMLDivElement | null>(null);
  const cubeApiRef = useRef<SmartCubeApi | null>(null);
  const lastAppliedFaceletsRef = useRef<string | null>(null);
  const hasRealtimeMovesRef = useRef(false);
  const {
    getFacelets,
    getVisualState,
    subscribeMove,
    subscribeFacelets,
  } = useCubeConnection();
  const { orientation, faceColors, cubeStyle, renderMaxFps, backFaceProjectionEnabled, backFaceProjectionDistance } = useCubeAppearance();
  const restoreVisualCubeState = useCallback((api: SmartCubeApi) => {
    const visualStateSnapshot = getVisualState();
    const baseFacelets = visualStateSnapshot.baseFacelets ?? getFacelets();
    if (!baseFacelets || !api.setFacelets(baseFacelets)) return;

    lastAppliedFaceletsRef.current = baseFacelets;
    const restoredMoves = visualStateSnapshot.baseFacelets ? visualStateSnapshot.moves : [];
    const expandedMoves = restoredMoves.flatMap((move) => expandMoveNotation(move.move));
    if (expandedMoves.length > 0) api.applyMoves(expandedMoves, 0);
  }, [getFacelets, getVisualState]);

  const getInitialProjectionDistance = useEffectEvent(() => backFaceProjectionDistance);

  useEffect(() => {
    if (!cubeMountRef.current) return;
    const api = mountSmartCube(cubeMountRef.current, {
      cubeStyle,
      faceColors,
      orientation,
      maxFps: renderMaxFps,
      showBackFaceProjection: backFaceProjectionEnabled,
      backFaceProjectionDistance: getInitialProjectionDistance(),
      fitToViewport: true,
      initialDisplayState: {
        cameraDistance: 7,
        cameraLatitude: 23,
        cameraLongitude: 35,
      },
      autoRotateDegPerSecond: 4,
    });
    if (!api) return;
    cubeApiRef.current = api;
    restoreVisualCubeState(api);

    return () => {
      api.dispose();
      if (cubeApiRef.current === api) cubeApiRef.current = null;
    };
  }, [cubeStyle, backFaceProjectionEnabled, faceColors, orientation, renderMaxFps, restoreVisualCubeState]);

  useEffect(() => {
    cubeApiRef.current?.setBackFaceProjectionDistance(backFaceProjectionDistance);
  }, [backFaceProjectionDistance]);

  useEffect(() => subscribeMove((move) => {
    hasRealtimeMovesRef.current = true;
    const expandedMoves = expandMoveNotation(move);
    expandedMoves.forEach((turn) => {
      cubeApiRef.current?.applyMove(turn.layer, turn.dir, 180);
    });
  }), [subscribeMove]);

  useEffect(() => subscribeFacelets((nextFacelets, signal) => {
    if (!signal.stateReset && hasRealtimeMovesRef.current && cubeApiRef.current?.isAnimating()) {
      lastAppliedFaceletsRef.current = nextFacelets;
      return;
    }
    if (cubeApiRef.current?.setFacelets(nextFacelets)) {
      lastAppliedFaceletsRef.current = nextFacelets;
      hasRealtimeMovesRef.current = false;
    }
  }), [subscribeFacelets]);

  return (
    <div className="app lf-home-app">
      <main className="home-main">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-copy">
            <h1 id="home-title">
              <Image className="home-banner" src={locale === "en" ? bannerEn : banner} alt={locale === "en" ? "LiFang" : t("brand.name")} sizes="(width <= 700px) 100vw, 510px" preload />
            </h1>
            <nav className="home-nav topnav" aria-label={t("home.navigation")}>
              {HOME_NAV.map((item) => (
                <Link key={item.href} className="navitem" href={localizedPath(item.href, locale)}>
                  <NavIcon name={item.icon} />
                  <span>{t(item.labelKey)}</span>
                </Link>
              ))}
            </nav>
            <div className="home-actions">
              <CompactConnectButton tooltipAnchorSelector=".home-cube-stage" />
              <LanguageToggleButton />
            </div>
          </div>

          <div className="home-cube-stage" aria-label={t("home.smartCube")}>
            <div className="home-cube-mount" ref={cubeMountRef} />
          </div>
        </section>
      </main>

      <HomeCommunity />
      <AppFooter />
    </div>
  );
}

function HomeCommunity() {
  const { locale, t } = useLanguage();
  const { notify } = useNotification();

  async function copyGroup() {
    try {
      await navigator.clipboard.writeText(QQ_GROUP);
      notify("success", "QQ 群号已复制");
    } catch {
      notify("error", t("复制失败，请重试"));
    }
  }

  return locale === "zh" ? (
    <button type="button" className="home-community" onClick={copyGroup} aria-label={`复制 QQ 群号 ${QQ_GROUP}`}>
      <MessageCircleMore size={17} aria-hidden />
      QQ 群 {QQ_GROUP}
      <Copy size={14} aria-hidden />
    </button>
  ) : (
    <a className="home-community" href={DISCORD_INVITE} target="_blank" rel="noreferrer">
      <MessageCircleMore size={17} aria-hidden />
      Discord
      <ArrowUpRight size={16} aria-hidden />
    </a>
  );
}

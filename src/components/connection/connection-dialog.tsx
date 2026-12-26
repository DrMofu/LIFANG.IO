"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { Check, ChevronDown, Copy, ExternalLink, LoaderCircle, RefreshCw, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCubeAppearance } from "@/components/cube/cube-appearance-provider";
import { useLanguage } from "@/components/i18n/language-provider";
import { detectClientEnvironment, type ClientEnvironment } from "@/lib/connection/client-environment";
import { classifyCubeConnectionError, isSmartCubeBrandId, normalizeMacAddress, type CubeAddressRetry } from "@/lib/connection/smart-cube-connection";
import { getFaceHexColors, HARDWARE_ORIENTATION } from "@/lib/cube/cube-appearance";
import { useCubeConnection } from "./cube-connection-provider";

const BLUEFY_URL = "https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055";
const StaticCube = dynamic(() => import("@/components/tutorials/tutorial-static-cube").then((m) => m.TutorialStaticCube));

function PairingCube() {
  const { colorPaletteId } = useCubeAppearance();
  const faceColors = useMemo(() => getFaceHexColors(HARDWARE_ORIENTATION, colorPaletteId), [colorPaletteId]);
  return (
    <StaticCube orientation={HARDWARE_ORIENTATION} faceColors={faceColors}
      hintMove="U" hintArrowStyle="compact" cameraDistance={5.4} sizes="132px" />
  );
}

function useClientEnvironment() {
  const [environment, setEnvironment] = useState<ClientEnvironment | null>(null);
  useEffect(() => {
    let revision = 0;
    const refresh = async () => {
      const request = ++revision;
      const result = await detectClientEnvironment();
      if (request === revision) setEnvironment(result);
    };
    void refresh();
    navigator.bluetooth?.addEventListener?.("availabilitychanged", refresh);
    return () => {
      revision++;
      navigator.bluetooth?.removeEventListener?.("availabilitychanged", refresh);
    };
  }, []);
  return environment;
}

const buttonClass = "ui-setting-action ui-setting-action-primary";

function CopyAddress({ bluefy }: { bluefy: boolean }) {
  const { t } = useLanguage();
  const [result, setResult] = useState<"idle" | "copied" | "manual">("idle");
  const url = location.origin + location.pathname;
  useEffect(() => {
    if (result !== "copied") return;
    const timeout = window.setTimeout(() => setResult("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [result]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setResult("copied");
    } catch {
      setResult("manual");
    }
  }
  return (
    <>
      {result === "manual" ? (
        <input readOnly aria-label={t("connection.copyUrl")} value={url} onFocus={(event) => event.target.select()} />
      ) : (
        <button type="button" className={buttonClass} onClick={copy} aria-live="polite">
          {result === "copied" ? <Check size={19} /> : <Copy size={19} />}
          {t(result === "copied" ? "connection.copied" : "connection.copyUrl")}
        </button>
      )}
      {bluefy && <a href={BLUEFY_URL} target="_blank" rel="noopener noreferrer">
        {t("connection.downloadBluefy")} <ExternalLink size={15} />
      </a>}
    </>
  );
}

function AddressRecovery({ retry, failure, chrome }: {
  retry: CubeAddressRetry;
  failure: string;
  chrome: boolean;
}) {
  const { t } = useLanguage();
  const { selectedCubeBrand, connectRealCube } = useCubeConnection();
  const [address, setAddress] = useState(retry.macAddress ?? "");
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { device } = retry;

  return (
    <>
      <form className="pairing-body pairing-address" id="pairing-address" onSubmit={event => {
        event.preventDefault();
        const macAddress = normalizeMacAddress(address);
        if (!macAddress) {
          setInvalid(true);
          input.current?.focus();
          return;
        }
        void connectRealCube(selectedCubeBrand, { device, macAddress });
      }}>
        <h2 id="top-connect-prompt-title">{t(`connection.failure.${failure}`)}</h2>
        <p id="top-connect-prompt-intro" role="alert">{t(`connection.failure.${failure}Help`)}</p>
        <div className="pairing-address-label">
          <label htmlFor="cube-mac">{t("connection.mac.manual")}</label>
          <span dir="auto">{device.name}</span>
        </div>
        <input id="cube-mac" ref={input} value={address} autoComplete="off" autoCapitalize="characters" autoCorrect="off"
          spellCheck={false} dir="ltr" placeholder="AA:BB:CC:DD:EE:FF" enterKeyHint="go"
          aria-invalid={invalid} aria-describedby={invalid ? "cube-mac-error" : "cube-mac-save"}
          onChange={event => { setAddress(event.target.value); setInvalid(false); }} />
        {invalid && <p id="cube-mac-error" role="alert">{t("connection.mac.invalid")}</p>}
        <p id="cube-mac-save">{t("connection.mac.save")}</p>
        <details className="pairing-help">
          <summary>{t("connection.mac.find")}</summary>
          <p>{t("connection.mac.findHelp")}</p>
          <p>{t("connection.failure.otherConnectionHelp")}</p>
          {chrome && failure !== "verification" && (
            <>
              <p>{t("connection.failure.chromeFlagsCheck")}</p>
              <code>chrome://flags/#enable-experimental-web-platform-features</code>
              <p>{t("connection.failure.chromeFlagsHelp")}</p>
            </>
          )}
        </details>
      </form>
      <footer className="pairing-actions">
        <button type="submit" form="pairing-address" className={buttonClass}>{t("connection.mac.connect")}</button>
        <div className="pairing-retry">
          <button type="button" onClick={() => void connectRealCube(selectedCubeBrand, { device })}>
            <RefreshCw size={16} aria-hidden />{t("connection.mac.refresh")}
          </button>
          <button type="button" onClick={() => void connectRealCube(selectedCubeBrand)}>{t("connection.reselect")}</button>
        </div>
      </footer>
    </>
  );
}

export function ConnectionDialog() {
  const { t } = useLanguage();
  const {
    connectionState, connectionInfo, cubeBrands, selectedCubeBrand, setSelectedCubeBrand,
    closeConnectionPrompt, connectRealCube,
  } = useCubeConnection();
  const dialog = useRef<HTMLDialogElement>(null);
  const environment = useClientEnvironment();
  const connecting = connectionState === "connecting";
  const failure = !connecting && connectionInfo.error
    ? classifyCubeConnectionError(connectionInfo.error, environment)
    : null;
  const recovery = failure === "mac" || failure === "verification" || failure === "advertisements"
    || (failure === "bluetooth" && (connectionInfo.addressRetry?.macAddress
      || connectionInfo.error?.includes("during cube verification")));
  const warning = failure && failure !== "selection";
  const brand = cubeBrands.find(({ id }) => id === selectedCubeBrand)!;
  const intro = connecting && connectionInfo.pairingPhase ? "connection.phase.wake"
    : failure ? `connection.failure.${failure}Help`
    : brand.id === "auto" ? "connection.autoIntro" : "connection.pairingIntro";
  const action = failure === "selection" || failure === "device" ? "connection.reselect"
    : failure ? "connection.failure.retry" : "connection.startPairing";

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} id="top-connect-prompt" className="top-connect-prompt"
      aria-labelledby="top-connect-prompt-title" aria-describedby="top-connect-prompt-intro"
      onCancel={(event) => {
        event.preventDefault();
        closeConnectionPrompt();
      }}>
      {!connecting && (
        <button type="button" className="system-notice-close" aria-label={t("connection.cancelPairing")}
          onClick={closeConnectionPrompt}><X size={21} /></button>
      )}
      {recovery && connectionInfo.addressRetry && failure ? (
        <AddressRecovery retry={connectionInfo.addressRetry} failure={failure}
          chrome={!!environment?.browser.includes("Chrome")} />
      ) : (
        <>
          <div className="pairing-body" key={failure ?? "pairing"}>
            <div className="pairing-visual">
              {warning
                ? <Image src="/connection/pairing-error.png" fill alt="" unoptimized loading="eager" />
                : <PairingCube />}
            </div>
            <div role={warning ? "alert" : "status"}>
              <h2 id="top-connect-prompt-title">{t(failure ? `connection.failure.${failure}` : "connection.pairingTitle")}</h2>
              <p id="top-connect-prompt-intro">
                {t(intro).replace("{brand}", brand.id === "xiaomi" ? "Mi Smart Magic Cube" : t(brand.label))}
              </p>
            </div>
            <div className="ui-setting-row pairing-brand">
              <label htmlFor="top-connect-brand">{t("connection.cubeBrand")}</label>
              <div>
                <select id="top-connect-brand" value={selectedCubeBrand} disabled={connecting}
                  onChange={({ target }) => {
                    if (isSmartCubeBrandId(target.value)) setSelectedCubeBrand(target.value);
                  }}>
                  {cubeBrands.map(({ id, label }) => <option key={id} value={id}>{t(label)}</option>)}
                </select>
                <ChevronDown aria-hidden size={20} />
              </div>
            </div>
            <div className="pairing-environment">
              {environment?.os && <span>{environment.os}</span>}
              {environment?.browser && <span>{environment.browser}</span>}
            </div>
            {failure === "selection" && (
              <details className="pairing-help">
                <summary>{t("connection.failure.wake")}</summary>
                <p>{t(brand.id === "gan" ? "connection.failure.wakeHelp" : "connection.failure.genericWakeHelp")}</p>
              </details>
            )}
          </div>
          <footer className="pairing-actions">
            {connecting ? (
              <div role="status">
                <LoaderCircle className="app-notice-spinner" size={24} aria-hidden />
                {t(connectionInfo.pairingPhase ? "connection.phase." + connectionInfo.pairingPhase : "connection.waitingForPairing")}
              </div>
            ) : failure === "bluefy" || failure === "unsupported" ? (
              <CopyAddress bluefy={failure === "bluefy"} />
            ) : failure === "insecure" ? (
              <a className={buttonClass} href={location.href.replace(/^http:/, "https:")}>
                {t("connection.openSecure")} <ExternalLink size={18} />
              </a>
            ) : (
              <button type="button" className={buttonClass} onClick={() => void connectRealCube(selectedCubeBrand)}>
                {failure && <RefreshCw size={20} aria-hidden />}
                {t(action)}
              </button>
            )}
          </footer>
        </>
      )}
    </dialog>
  );
}

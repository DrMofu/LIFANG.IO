type Brand = { brand: string; version: string };
type ClientHints = {
  platform: string;
  brands: Brand[];
  getHighEntropyValues?: (hints: string[]) => Promise<{ platformVersion?: string }>;
};

export type ClientEnvironment = {
  os: string;
  browser: string;
  status: "supported" | "unsupported" | "insecure" | "unavailable" | "unknown";
};

export async function detectClientEnvironment(
  device: Navigator & { userAgentData?: ClientHints } = navigator,
  secure = window.isSecureContext,
): Promise<ClientEnvironment> {
  const ua = device.userAgent;
  const hints = device.userAgentData;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && device.maxTouchPoints > 1);
  let os = ipad ? "iPadOS" : /iPhone|iPod/.test(ua) ? "iOS"
    : hints?.platform || (/Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows"
      : /Macintosh/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "");
  const browserPatterns: [string, RegExp][] = [
    ["Bluefy", /\bBluefy(?:\/([\d.]+))?\b/i],
    ["Edge", /(?:EdgA|EdgiOS|Edg)\/([\d.]+)/],
    ["Opera", /(?:OPR|OPiOS)\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
    ["Chromium", /Chromium\/([\d.]+)/],
    ["Google Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
  ];
  const match = browserPatterns.find(([, pattern]) => pattern.test(ua));
  const browserVersion = match ? ua.match(match[1])?.[1]?.split(".")[0] : undefined;
  let browser = match ? `${match[0]}${browserVersion ? ` ${browserVersion}` : ""}` : "";
  const brand = hints?.brands?.find(({ brand }) => !/^(Chromium|Not)/i.test(brand))
    ?? hints?.brands?.find(({ brand }) => brand === "Chromium");
  if (brand && (!match || match[0] === "Google Chrome" || match[0] === "Chromium")) {
    browser = [brand.brand, brand.version?.split(".")[0]].filter(Boolean).join(" ");
  }

  let status: ClientEnvironment["status"] = !secure ? "insecure"
    : typeof device.bluetooth?.requestDevice !== "function" ? "unsupported" : "supported";
  if (status === "supported" && device.bluetooth.getAvailability) {
    try {
      if (!await device.bluetooth.getAvailability()) status = "unavailable";
    } catch {
      status = "unknown";
    }
  }
  // UA strings may freeze OS versions; only use client hints for version details.
  try {
    const values = await hints?.getHighEntropyValues?.(["platformVersion"]);
    const version = values?.platformVersion;
    if (version && /^\d+(\.\d+)*$/.test(version) && Number.parseInt(version, 10) > 0) {
      if (os === "Windows") {
        const major = Number(version.split(".")[0]);
        if (major >= 13) os = "Windows 11";
        else if (major >= 1) os = "Windows 10";
      } else if (["macOS", "Android", "Chrome OS"].includes(os)) {
        os += ` ${version}`;
      }
    }
  } catch {
    // Keep the OS name when the browser withholds detailed version information.
  }
  return { os, browser, status };
}

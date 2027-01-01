"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Image from "next/image";
import { ChevronDown, Github, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { withoutLocale } from "@/lib/i18n/i18n";
import { useLanguage } from "@/components/i18n/language-provider";
import { useClientReady } from "@/lib/browser/client-ready";
import { DISCORD_INVITE, QQ_GROUP } from "@/lib/community";
import settings from "@/settings.json";

const SYSTEM_NOTICE_DISMISSED_VERSION_KEY = "lifang-system-notice-dismissed-version";

// Allow manual previews until the app version matches the cover.
const NOTICE = {
  version: "v0.3.0",
  illustration: FingertrickArtwork,
  zh: {
    title: "3D 指法",
    accent: "演示上线",
    description: "在公式页打开「指法」，\n跟着高亮的手指逐步练习。",
  },
  en: {
    title: "See every",
    accent: "fingertrick",
    description: "Open Algorithms and turn on Fingertricks to see each move in 3D.",
  },
} as const;
const noticePublished = settings.version === NOTICE.version;

function FingertrickArtwork() {
  const { locale } = useLanguage();
  const alt = locale === "zh" ? "H Perm 指法演示，右手食指拨动魔方顶层" : "H Perm with the right index finger turning the top layer";
  return (
    <>
      <Image src="/notices/0.3.0.webp" alt={alt} width={820} height={640} loading="eager" unoptimized />
      <figcaption className="notice-finger-label" aria-hidden="true">
        <b>U</b>{locale === "zh" ? "右手食指" : "Right index"}
      </figcaption>
    </>
  );
}

type SystemNotificationContextValue = {
  openSystemNotification(): void;
};

const SystemNotificationContext = createContext<SystemNotificationContextValue | null>(null);

const RELEASES = [
  {
    version: NOTICE.version,
    changes: [
      "新增 3D 指法演示",
      "调整每日测试界面和结果面板",
      "适配各种主流魔方",
    ],
  },
  {
    version: "v0.2.2",
    changes: [
      "新增夜间模式",
      "调整自由练习流程，修复该模式下的每日测试问题",
      "调整公式页布局和链接",
      "调整部分数据字号",
    ],
  },
  {
    version: "v0.2.1",
    changes: [
      "重写层先法教程",
      "重新设计教程页面",
      "补充 F2L、OLL 和 PLL 公式",
      "统一蓝色数据条的含义，条形越长表示成绩越好",
      "新增「磨砂」和「象牙」两种魔方样式",
    ],
  },
  {
    version: "v0.2.0",
    changes: [
      "支持 iPhone、iPad",
      "调整移动端界面",
      "大幅优化手机端、移动端体验",
      "添加 TPS 统计",
      "修复专项练习时突然中断的问题",
    ],
  },
  {
    version: "v0.1.8",
    changes: [
      "优化每日练习成绩界面",
      "练习界面悬停当前成绩时显示可视化坐标条",
      "连接失败时显示具体原因与解决建议",
      "移除每日记录仅保存 120 天的限制",
    ],
  },
  {
    version: "v0.1.7",
    changes: [
      "重做教程：六格识别法",
      "公式界面添加用时分布",
      "微调统计界面布局",
      "练习界面训练时会追踪记录用户的OLL，PLL情景",
    ],
  },
  {
    version: "v0.1.6",
    changes: [
      "重做专项练习界面",
      "添加vercel数据统计",
    ],
  },
  {
    version: "v0.1.5",
    changes: [
      "练习界面添加纯计时器模式",
      "项目正式绑定域名 LIFANG.IO",
    ],
  },
  {
    version: "v0.1.4",
    changes: [
      "优化渲染计算",
      "调整部分公式",
      "调整练习、专项和公式页面布局",
      "新增几篇文章",
    ],
  },
  {
    version: "v0.1.3",
    changes: [
      "练习界面添加OLL，PLL公式识别",
      "新增教程界面",
      "修复调整部分公式",
      "修复无法使用邮箱进行云端同步的问题",
      "修复公式研究模式中进行旋转操作M/S/E后，面映射错误的问题。",
    ],
  },
  {
    version: "v0.1.2",
    changes: [
      "调整移动端布局",
      "调整公式-触发的内容",
      "公式界面公式面板新增交换子公式表达",
      "修复中心面旋转M, S, E识别延迟的问题",
    ],
  },
  {
    version: "v0.1.1",
    changes: [
      "调整统计界面布局",
      "微调公式界面布局与OLL筛选功能",
      "新增系统通知界面",
    ],
  },
  {
    version: "v0.1.0",
    changes: [
      "支持英文",
      "细微界面调整",
      "部分公式进行了调整",
    ],
  },
  {
    version: "v0.0.1",
    changes: [
      "初始化项目",
      "练习页、专项页、教程页、公式页、统计页",
      "支持GAN Web Bluetooth连接GAN智能魔方",
    ],
  },
] as const;

export function SystemNotificationProvider({ children }: { children: ReactNode }) {
  const pathname = withoutLocale(usePathname());
  const clientReady = useClientReady();
  const [manualOpen, setManualOpen] = useState(false);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const readingPolicy = pathname === "/privacy" || pathname === "/terms";
  let shouldAnnounce = !readingPolicy && noticePublished && clientReady && !dismissedLocally;
  if (shouldAnnounce) {
    try {
      shouldAnnounce = window.localStorage.getItem(SYSTEM_NOTICE_DISMISSED_VERSION_KEY) !== settings.version;
    } catch {
      // Show once per session if storage is unavailable.
    }
  }
  const open = pathname !== "/" && (manualOpen || shouldAnnounce);

  const openSystemNotification = useCallback(() => setManualOpen(true), []);
  const closeSystemNotification = useCallback(() => {
    setManualOpen(false);
    if (!noticePublished) return;
    setDismissedLocally(true);
    try {
      window.localStorage.setItem(SYSTEM_NOTICE_DISMISSED_VERSION_KEY, settings.version);
    } catch {
      // localStorage can be unavailable in restricted browsing modes.
    }
  }, []);
  const value = useMemo(() => ({ openSystemNotification }), [openSystemNotification]);

  return (
    <SystemNotificationContext.Provider value={value}>
      {children}
      {open && <SystemNotificationDialog onClose={closeSystemNotification} />}
    </SystemNotificationContext.Provider>
  );
}

export function useSystemNotification() {
  const context = useContext(SystemNotificationContext);
  if (!context) throw new Error("useSystemNotification must be used within SystemNotificationProvider");
  return context;
}

function SystemNotificationDialog({ onClose }: { onClose(): void }) {
  const { locale, setLocale, t } = useLanguage();
  const copy = NOTICE[locale];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    // WebKit can apply page zoom twice to viewport and container units in font sizes.
    const sizeText = () => {
      dialog.style.setProperty("--notice-cqi", `${dialog.clientWidth / 100}px`);
      dialog.style.setProperty("--notice-vh", `${window.innerHeight / 100}px`);
    };
    sizeText();
    window.addEventListener("resize", sizeText);
    dialog.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("resize", sizeText);
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useLayoutEffect(() => {
    if (expanded) moreRef.current?.scrollIntoView({ block: "start" });
    else bodyRef.current?.scrollTo(0, 0);
  }, [expanded]);

  return (
    <dialog
      ref={dialogRef}
      className="system-notice-dialog"
      aria-label={t("系统通知")}
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <header className="system-notice-head">
        <div className="system-notice-brand">
          <Image src="/li-fang-logo.png" alt="" width={234} height={238} sizes="32px" />
          <strong>{locale === "zh" ? "立方" : "LiFang"}</strong>
          <span>{NOTICE.version}</span>
        </div>
        <div className="system-notice-language" role="group" aria-label={t("settings.language.aria")}>
          {(["zh", "en"] as const).map(language => (
            <button
              key={language}
              type="button"
              lang={language === "zh" ? "zh-CN" : "en"}
              aria-label={t(`settings.language.${language}`)}
              aria-pressed={locale === language}
              onClick={() => setLocale(language)}
            >
              {language === "zh" ? "中文" : "EN"}
            </button>
          ))}
        </div>
        <button type="button" className="system-notice-close" aria-label={t("关闭系统通知")} onClick={onClose}>
          <X size={22} aria-hidden />
        </button>
      </header>
      <div className="system-notice-body" ref={bodyRef}>
        <section className="system-notice-cover">
          <h2>{copy.title}<span>{copy.accent}</span></h2>
          <figure className="system-notice-art">
            <NOTICE.illustration />
          </figure>
          <p className="system-notice-copy">{copy.description}</p>
          <footer className="system-notice-footer">
            <button
              type="button"
              ref={moreRef}
              className="system-notice-more"
              aria-controls="system-notice-history"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {t(expanded ? "收起" : "查看更多")}
              <ChevronDown size={18} aria-hidden />
            </button>
            <div className="notice-links">
              {locale === "zh" ? (
                <span className="notice-community">QQ群：{QQ_GROUP}</span>
              ) : (
                <a className="notice-community" aria-label="Discord" href={DISCORD_INVITE} target="_blank" rel="noreferrer">
                  <Image src="/notices/discord.svg" width={20} height={20} alt="" unoptimized />
                </a>
              )}
              <a className="notice-community" aria-label="GitHub"
                href="https://github.com/DrMofu/LIFANG.IO" target="_blank" rel="noreferrer">
                <Github size={20} aria-hidden />
              </a>
            </div>
          </footer>
        </section>
        <div id="system-notice-history" hidden={!expanded}>
          {expanded && <ReleaseHistory />}
        </div>
      </div>
    </dialog>
  );
}

function ReleaseHistory() {
  const { t } = useLanguage();
  return (
    <>
      {RELEASES.map(entry => (
        <article key={entry.version} className="system-notice-release">
          <strong>{entry.version}</strong>
          <ul>
            {entry.changes.map(change => <li key={change}>{t(change)}</li>)}
          </ul>
        </article>
      ))}
      <aside className="system-notice-development-note">
        <span>{t("开发期声明")}</span>
        <p>{t("本项目仍处于开发周期，版本更新时可能存在数据结构变动以及旧数据不兼容的问题，敬请谅解。")}</p>
        <p>
          {t("如有任何需求或问题，请前往")}{" "}
          <a href="https://github.com/DrMofu/lifang" target="_blank" rel="noreferrer">DrMofu/lifang</a>{" "}
          {t("提交 Issue。")}
        </p>
      </aside>
    </>
  );
}

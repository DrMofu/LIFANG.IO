import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { AppFooter, AppTopbar } from "@/components/shell/app-shell";
import { TutorialMarkdown } from "@/components/tutorials/tutorial-markdown";
import { TutorialTableOfContents } from "@/components/tutorials/tutorial-table-of-contents";
import { FEEDBACK_EMAIL } from "@/lib/community";
import { localizedPath, type Locale } from "@/lib/i18n/i18n";
import { getTutorialHeadings } from "@/lib/tutorials/tutorial-headings";

export async function LegalPage({ document, locale }: { document: "privacy" | "terms"; locale: Locale }) {
  const en = locale === "en";
  const policy = document === "privacy";
  const file = path.join(process.cwd(), "src", "content", "legal", `${document}.${locale}.md`);
  const markdown = (await readFile(file, "utf8")).replaceAll("{{email}}", FEEDBACK_EMAIL);

  return (
    <div className="app tutorial-app">
      <AppTopbar />
      <main className="tutorial-scroll">
        <div className="tutorial-article-layout">
          <TutorialTableOfContents headings={getTutorialHeadings(markdown)} label={en ? "Contents" : "目录"} />
          <article className="tutorial-article legal-document">
            <nav aria-label={en ? "Document links" : "文档链接"}>
              <Link className="tutorial-back-link" href={localizedPath(policy ? "/terms" : "/privacy", locale)}>
                {policy ? (en ? "Terms of service" : "服务条款") : (en ? "Privacy policy" : "隐私政策")}
              </Link>
              <Link className="tutorial-back-link" href={localizedPath("/" + document, en ? "zh" : "en")}
                hrefLang={en ? "zh-CN" : "en"} lang={en ? "zh-CN" : "en"}>
                {en ? "简体中文" : "English"}
              </Link>
            </nav>
            <div className="tutorial-article-surface">
              <header className="tutorial-article-header">
                <h1>{policy ? (en ? "Privacy policy" : "隐私政策") : (en ? "Terms of service" : "服务条款")}</h1>
                <p><time dateTime="2027-01-01">{en ? "Last updated January 1, 2027" : "更新于 2027 年 1 月 1 日"}</time></p>
              </header>
              <TutorialMarkdown markdown={markdown} />
            </div>
          </article>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}

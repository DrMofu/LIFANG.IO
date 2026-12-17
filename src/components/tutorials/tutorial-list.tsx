import Image from "next/image";
import Link from "next/link";
import { AppFooter, AppTopbar } from "@/components/shell/app-shell";
import type { Locale } from "@/lib/i18n/i18n";
import { getTutorials } from "@/lib/tutorials/tutorials";

export async function TutorialList({ locale }: { locale: Locale }) {
  const tutorials = await getTutorials(locale);
  const copy = locale === "en"
    ? { sectionLabel: "Tutorial articles", read: "Read tutorial" }
    : { sectionLabel: "教程文章", read: "阅读教程" };

  return (
    <div className="app tutorial-app">
      <AppTopbar />
      <main className="tutorial-scroll">
        <div className="tutorial-list-shell">
          <section className="tutorial-grid" aria-label={copy.sectionLabel}>
            {tutorials.map((tutorial, index) => (
              <Link key={tutorial.id} href={tutorial.href} className="tutorial-card-link">
                <article className="tutorial-card">
                  <div className="tutorial-card-cover">
                    <Image
                      src={tutorial.coverUrl}
                      fill
                      alt={tutorial.title}
                      loading={index === 0 ? "eager" : "lazy"}
                      sizes="(width <= 700px) calc(100vw - 28px), (width <= 1240px) calc(50vw - 41px), min(657px, 47vw - 13px)"
                    />
                  </div>
                  <div className="tutorial-card-copy">
                    <h2>{tutorial.title}</h2>
                    {locale !== "en" && <p>{tutorial.description}</p>}
                    <span className="tutorial-card-action">
                      {copy.read}
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path d="m7 4 6 6-6 6" />
                      </svg>
                    </span>
                  </div>
                </article>
              </Link>
            ))}
          </section>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}

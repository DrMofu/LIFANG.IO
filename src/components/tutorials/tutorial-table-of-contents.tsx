"use client";

import { useSearchTarget } from "@/lib/search/client";
import { useEffect, useEffectEvent, useRef, useState, type MouseEvent } from "react";
import type { TutorialHeading } from "@/lib/tutorials/tutorial-headings";

export function TutorialContentsHeading({ label }: { label: string }) {
  return (
    <div className="ui-section-head">
      <div className="ui-section-title-line">
        <div className="ui-section-title">{label}</div>
        <span className="ui-section-kicker" aria-hidden="true">CONTENTS</span>
      </div>
    </div>
  );
}

export function TutorialContentsList({ headings, activeId, onSelect, basePath = "" }: {
  basePath?: string;
  headings: TutorialHeading[];
  activeId: string;
  onSelect?: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  return (
    <ol>
      {headings.map(({ id, title }) => (
        <li key={id}>
          <a
            href={`${basePath}#${id}`}
            className={activeId === id ? "is-active" : undefined}
            aria-current={activeId === id ? "location" : undefined}
            onClick={onSelect && ((event) => onSelect(event, id))}
          >
            {title}
          </a>
        </li>
      ))}
    </ol>
  );
}

export function TutorialTableOfContents({
  headings,
  label,
}: {
  headings: TutorialHeading[];
  label: string;
}) {
  const navRef = useRef<HTMLElement>(null);
  const alignmentTimerRef = useRef<number | undefined>(undefined);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const [activeId, setActiveId] = useState(headings[0]?.id ?? "");

  function alignSection(id: string, smooth = false) {
    const scrollRoot = navRef.current?.closest<HTMLElement>(".tutorial-scroll");
    const target = document.getElementById(id);
    if (!scrollRoot || !target) return;

    setActiveId(id);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alignTarget = (behavior: ScrollBehavior) => {
      const rootTop = scrollRoot.getBoundingClientRect().top;
      const targetTop = target.getBoundingClientRect().top;
      scrollRoot.scrollTo({
        top: scrollRoot.scrollTop + targetTop - rootTop - 24,
        behavior,
      });
    };

    resizeObserverRef.current?.disconnect();
    const article = scrollRoot.querySelector<HTMLElement>(".tutorial-article");
    if (article) {
      resizeObserverRef.current = new ResizeObserver(() => alignTarget("instant"));
      resizeObserverRef.current.observe(article);
    }

    alignTarget(!smooth || reducedMotion ? "instant" : "smooth");
    window.clearTimeout(alignmentTimerRef.current);
    alignmentTimerRef.current = window.setTimeout(() => {
      resizeObserverRef.current?.disconnect();
      alignTarget("instant");
    }, 1400);
  }

  function handleSectionClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
    event.preventDefault();
    window.history.pushState(null, "", `#${id}`);
    alignSection(id, true);
  }

  useSearchTarget(url => {
    if (url.pathname !== location.pathname || !url.hash.startsWith("#section-")) return false;
    history.pushState(null, "", url);
    alignSection(decodeURIComponent(url.hash.slice(1)));
    return true;
  });

  const restoreSection = useEffectEvent(() => {
    const id = headings.find(h => "#" + encodeURIComponent(h.id) === location.hash)?.id;
    if (id) alignSection(id);
  });

  useEffect(() => {
    const scrollRoot = navRef.current?.closest<HTMLElement>(".tutorial-scroll");
    if (!scrollRoot || headings.length === 0) return;

    const sections = headings
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);

    if (sections.length === 0) return;

    let frame = 0;
    const updateActiveSection = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rootTop = scrollRoot.getBoundingClientRect().top;
        const activationLine = rootTop + Math.min(160, scrollRoot.clientHeight * 0.24);
        let nextActiveId = sections[0].id;

        for (const section of sections) {
          if (section.getBoundingClientRect().top > activationLine) break;
          nextActiveId = section.id;
        }

        if (scrollRoot.scrollTop + scrollRoot.clientHeight >= scrollRoot.scrollHeight - 2) {
          nextActiveId = sections.at(-1)?.id ?? nextActiveId;
        }

        setActiveId((currentId) => currentId === nextActiveId ? currentId : nextActiveId);
      });
    };

    const restore = () => restoreSection();
    restore();
    window.addEventListener("popstate", restore);
    updateActiveSection();
    scrollRoot.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);

    return () => {
      window.removeEventListener("popstate", restore);
      cancelAnimationFrame(frame);
      window.clearTimeout(alignmentTimerRef.current);
      resizeObserverRef.current?.disconnect();
      scrollRoot.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
    };
  }, [headings]);

  return (
    <nav ref={navRef} className="tutorial-toc ui-info-panel" aria-label={label}>
      <TutorialContentsHeading label={label} />
      <TutorialContentsList headings={headings} activeId={activeId} onSelect={handleSectionClick} />
    </nav>
  );
}

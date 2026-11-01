import type { ReactNode } from "react";
import page from "./Page.module.css";

const SITE = "Rogue Trader Atlas";

interface PageProps {
  /** For the document title, which adds the site name. Left out on the home page. */
  title?: string;
  /** The visible heading, when it's more than the plain title (a status mark, a spoiler). */
  heading?: ReactNode;
  /** A small line above the heading: chapter, quest type, folder. */
  context?: ReactNode;
  /** Header content under the heading: lede, facts, notes. */
  intro?: ReactNode;
  children?: ReactNode;
}

/** A page's frame: document title, header and content. */
export function Page({ title, heading = title, context, intro, children }: PageProps) {
  return (
    <article className={page.article}>
      <title>{title ? `${title} – ${SITE}` : SITE}</title>
      <header className={page.header}>
        {context && <p className={page.context}>{context}</p>}
        <h1 className={page.title}>{heading}</h1>
        {intro}
      </header>
      {children}
    </article>
  );
}

import type { ReactNode } from "react";
import { NAME } from "../about.ts";
import page from "./Page.module.css";

interface PageProps {
  /** For the document title, which adds the site name. Left out on the home page. */
  title?: string;
  /** The visible heading, when it's more than the plain title (a status mark, a spoiler). */
  heading?: ReactNode;
  /** A small line above the heading: chapter, quest type, folder. */
  context?: ReactNode;
  /** Header content under the heading: lede, facts, notes. */
  intro?: ReactNode;
  /**
   * Supporting context (related links, a table of contents). On wide screens it becomes a
   * sticky column beside the content; otherwise it follows the header.
   */
  aside?: ReactNode;
  /** Data that may use the page's full width (tables), after the main content. */
  wide?: ReactNode;
  children?: ReactNode;
}

/** A page's frame: document title, header, content, and optional side and wide areas. */
export function Page({ title, heading = title, context, intro, aside, wide, children }: PageProps) {
  return (
    <article className={page.article} data-aside={aside ? "" : undefined}>
      <title>{title ? `${title} – ${NAME}` : NAME}</title>
      <header className={page.header}>
        {context && <p className={page.context}>{context}</p>}
        <h1 className={page.title}>{heading}</h1>
        {intro}
      </header>
      {aside && <aside className={page.aside}>{aside}</aside>}
      <div className={page.body}>{children}</div>
      {wide && <div className={page.wide}>{wide}</div>}
    </article>
  );
}

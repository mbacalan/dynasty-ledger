import type { NodeLink } from "../shared/schema.ts";

/** One link per conversation, keeping the first line, so a list doesn't repeat itself. */
export function perConversation<T extends NodeLink>(links: T[] = []): T[] {
  return links.filter((l, i) => links.findIndex((x) => x.dialog === l.dialog) === i);
}

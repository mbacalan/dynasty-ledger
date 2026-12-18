import type { RawBlueprint, ScanCache } from "./scan.ts";

// Test content lives under QA/, Test/, Tests/, Test_<Something>/, TestArea_<Something>/ or
// <Something>_TestPolygon/; cut content under …_Deleted/ or _ToDelete/. Most cut content is
// marked deleted instead (see build).
export const EXCLUDED =
  /^QA\/|(^|\/)Tests?(_[A-Za-z]+)?\/|(^|\/)TestArea_[A-Za-z]+\/|_TestPolygon\/|_Deleted\/|(^|\/)_ToDelete\/|^Obsolete\//;

export type Entry = [id: string, blueprint: RawBlueprint];

/** The blueprints the atlas is built from. */
export interface Live {
  /**
   * Everything the developers haven't deleted. Deleted blueprints stay in the files (12,569 of
   * 207,538 in 1.7.2: old drafts, superseded copies, the empty twin of every colony contract).
   * The lookup still names them where something live refers to one, but nothing is built from
   * them.
   */
  all: Entry[];
  /** `all` without test and cut content (`EXCLUDED`). */
  shipped: Entry[];
  /** The shipped blueprints of one type. */
  ofType: (type: string) => Entry[];
}

export function liveBlueprints(cache: ScanCache): Live {
  const all = Object.entries(cache.blueprints).filter(([, bp]) => !bp.del);
  const shipped = all.filter(([, bp]) => !EXCLUDED.test(bp.p));
  return { all, shipped, ofType: (type) => shipped.filter(([, bp]) => bp.t === type) };
}

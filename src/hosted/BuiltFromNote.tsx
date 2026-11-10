import { use } from "react";
import page from "../components/Page.module.css";
import { type DataStamp, storedStamp } from "./dataStore.ts";
import { askRebuild } from "./rebuild.ts";

let stamp: Promise<DataStamp | undefined> | undefined;

/** Which game file the atlas was built from, and the way to build it again after a patch. */
export default function BuiltFromNote() {
  const built = use((stamp ??= storedStamp()));
  // The setup screen opens on reload, asking for the file.
  const rebuild = () => {
    askRebuild(true);
    location.reload();
  };
  return (
    <p className={page.faint}>
      {built &&
        `Built in ${built.seconds} seconds from ${built.file}, last changed ${new Date(built.tarMtime).toLocaleDateString()}. `}
      After a game patch, build it again.{" "}
      <button type="button" className={page.button} onClick={rebuild}>
        Rebuild the atlas
      </button>
    </p>
  );
}

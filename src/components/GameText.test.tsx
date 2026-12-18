import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import type { SaveState } from "../save/parseSave.ts";
import { SaveContext } from "../save/saveStore.ts";
import { GameText } from "./GameText.tsx";

const save = { character: "Aldric", gender: "Female" } as SaveState;

/** The text a reader sees, tags dropped; class names are hashed and not worth pinning. */
const shown = (text: string, loaded: SaveState | null = save, links = false) =>
  renderToStaticMarkup(
    <SaveContext value={{ save: loaded, setSave: () => {} }}>
      <GameText text={text} links={links} />
    </SaveContext>,
  );
const plain = (html: string) => html.replace(/<[^>]+>/g, "");

describe("GameText", () => {
  it("fills in the save's name and pronouns", () => {
    expect(plain(shown("{name} draws {mf|his|her} blade."))).toBe("Aldric draws her blade.");
    expect(plain(shown("{name} draws {mf|his|her} blade.", null))).toBe(
      "Lord Captain draws his/her blade.",
    );
  });

  it("sets narration apart from speech", () => {
    const html = shown("{n}She bows.{/n} “Welcome.”");
    expect(html).toMatch(/^<em[^>]*>She bows\.<\/em> “Welcome\.”$/);
  });

  it("shows both wordings of a passage, each on its own", () => {
    const html = shown("Your words proved {nc|a lie!|true.} Why?");
    expect(plain(html)).toBe("Your words proved a lie! / true. Why?");
    expect(html.match(/<span[^>]*>a lie!<\/span>/)).not.toBeNull();
    expect(html.match(/<span[^>]*>true\.<\/span>/)).not.toBeNull();
  });

  it("says so when one wording is nothing", () => {
    expect(plain(shown("She nods{nc| slowly|}."))).toBe("She nods slowly / (nothing).");
  });

  it("keeps wordings inside narration", () => {
    const html = shown("{n}A pause.{nc| The priest waits.|}{/n}");
    expect(plain(html)).toBe("A pause. The priest waits. / (nothing)");
    expect(html.startsWith("<em")).toBe(true);
  });

  it("shows a glossary term as its label where it can't be a link", () => {
    expect(plain(shown("The {g|abc}warp{/g} stirs."))).toBe("The warp stirs.");
  });

  it("says when a line has no text", () => {
    expect(plain(shown(""))).toBe("(no text)");
  });
});

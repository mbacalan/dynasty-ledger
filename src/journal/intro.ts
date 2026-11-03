import type { BackgroundEntry, SoulDirection } from "../shared/schema.ts";

export const TAGLINE = "In the grim darkness of the far future, there is only war.";

export const CONVICTION: Record<SoulDirection, string> = {
  Faith: "Dogmatic",
  Hope: "Iconoclast",
  Corruption: "Heretic",
};

interface IntroInput {
  name: string;
  rank?: number;
  /** In the order the save lists them, so the first career is the starting one. */
  backgrounds: BackgroundEntry[];
  conviction: Record<SoulDirection, number>;
}

const withArticle = (word: string) => (/^[AEIOU]/i.test(word) ? `an ${word}` : `a ${word}`);
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A couple of sentences about the Rogue Trader, built from whatever the save reveals. */
export function characterIntro({ name, rank, backgrounds, conviction }: IntroInput): string[] {
  // Homeworld variants read "Forge World — Locomotion Augments"; the intro wants the world.
  const homeworld = backgrounds.find((b) => b.kind === "homeworld")?.name.replace(/\s+—.*$/, "");
  const origin = backgrounds.find((b) => b.kind === "origin")?.name;
  const careers = backgrounds.filter((b) => b.kind === "career").map((b) => b.name);

  const birth =
    homeworld &&
    (homeworld === "Voidborn" ? "born in the void" : `born on ${withArticle(homeworld)}`);
  const past = origin && `once ${withArticle(origin)}`;
  const opening = [birth, past].filter(Boolean).join(" and ");
  const first = opening
    ? `${capitalize(opening)}, ${name} now carries the Warrant of Trade of House von Valancius.`
    : `${name} now carries the Warrant of Trade of House von Valancius.`;

  const career =
    careers.length > 1
      ? `${capitalize(withArticle(careers[0]))} turned ${careers.at(-1)}`
      : careers[0] && capitalize(withArticle(careers[0]));
  const who = [career, rank && `rank ${rank}`].filter(Boolean).join(", ");
  const top = Math.max(...Object.values(conviction));
  const leaning =
    top > 0 &&
    (Object.keys(conviction) as SoulDirection[])
      .filter((d) => conviction[d] === top)
      .map((d) => CONVICTION[d])
      .join(" and ");

  const second =
    who && leaning
      ? `${who}, whose choices lean ${leaning}.`
      : who
        ? `${who}.`
        : leaning && `Their choices lean ${leaning}.`;
  return second ? [first, second] : [first];
}

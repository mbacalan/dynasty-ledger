# Dynasty's Ledger

An unofficial atlas of every quest and conversation in Warhammer 40,000: Rogue Trader, read
straight from your own game install. It shows which choices shift your conviction, sway companions, trigger skill checks or move
quests along. Load a save to see which options you picked; anything you haven't reached stays
blurred until you click it.

Everything runs locally. The app never uploads anything and never writes to the game or your saves.

## Setup

Requires Node 22.18+ (TypeScript scripts run with Node's built-in type stripping) and the game with
its `Modding/WhRtModificationTemplate.tar`, which ships with the game.

```sh
npm install
npm run data   # extract quests and dialogs from the game (first run ~25 s)
npm run dev
```

If the game isn't at `/mnt/d/Games/Steam/steamapps/common/Warhammer 40,000 Rogue Trader`, set
`RT_GAME_DIR`. The atlas is English only. After a game patch, run
`npm run data` again.

Saves are in `%USERPROFILE%\AppData\LocalLow\Owlcat Games\Warhammer 40000 Rogue Trader\Saved Games`.
Use "Load save" and pick a `.zks` file.

## Hosted build

`npm run data` bakes the game's text into the site, so that build is for your own machine only.
The hosted build carries no game text and can be put online: each player chooses their game's
`Modding\WhRtModificationTemplate.tar` on the first screen, and the atlas is built from it in their
browser (about a minute) and kept in the browser's own storage. It works in any current browser,
needs no install and uploads nothing.

```sh
npm run dev:hosted     # the hosted site with hot reload, on :5174
npm run build:hosted   # builds dist-hosted/; fails if any game data ends up in it
```

The built page sets a content security policy that only allows the site itself (and Anthropic's
API, in a build with the Remembrancer; see below). After a game patch, players use "Rebuild the atlas" on the overview.

## What's there

- **Quests** by chapter (colony contracts included) with their steps, each step's state from your
  save, the conversations that advance or react to them, and the exact lines that give or
  complete each step. A quest reads as a list of steps or as a story told through those lines.
- **Conversations** by chapter, companion, DLC (all four) and event type, drawn as collapsible
  trees: conviction shifts, skill checks with their difficulty, hidden companion counters, quest
  effects, items, Profit Factor, reputation, and the conditions each line and option needs.
- **Whether your save meets each condition.** Every condition says "Met in your save", "Not met
  in your save" or that it can't tell, and conditions with several parts tick or cross each one.
  The rules behind this were checked against the game's own record, kept in each save, of what
  it showed and held back.
- **Search** over every line of dialogue and every quest, as you type ("/" or Ctrl+K). Results
  you've met come first, and can be the only ones shown.
- **Links** wherever the game data connects things: quests to achievements and to each other,
  conversations to the ones that start or check them, remembered choices to where they're
  checked, companion counters to where they change.
- **Companions and counters:** the hidden scores the game keeps instead of an approval meter,
  with the values it tests them for and your save's own.
- **Achievements:** all 153 Steam achievements by base game and DLC, the conversations that
  unlock, trigger or affect each one, and what you've earned. Hidden ones stay blurred until
  earned.
- **A journal** of your playthrough, read from the event log the game keeps inside each save:
  every conversation with the lines you answered and the choices you made, quest steps, party
  changes and companion counters, in order and stamped with game time. A second view tells each
  quest's story with its key choices, and the timeline downloads as Markdown.
- **Following your saves as you play** (Chrome and Edge): point it at the Saved Games folder and
  it loads each new save, read-only.

Achievement names and descriptions aren't in the game files; they live in
`src/extract/steamAchievements.ts`, taken from Steam.

## Checks

```sh
npx vp check   # format, lint, types
npx vp test    # unit tests; with the data built and a test save in fixtures/save.zks, also
               # the generated data's invariants and the condition rules against the game's log
```

## Known limits

- Built for game version 1.7.2 with all four DLCs. After a patch, `npm run data` again; a new
  kind of content may show under a plain name until the extractor learns it.
- English only.
- About half of the conversations are linked to a quest. The rest (colony events, warp travel,
  exploration, companion talks) are grouped by category instead.
- Some conditions can't be checked against a save: skill checks rolled during a conversation,
  items carried, colony projects, reputation levels, counters that were never set. They say so.
- A met condition isn't a reachable option: it may sit down a branch your playthrough closed.
- About four lines in ten have no named speaker. The game sets a conversation's owner in its
  maps, which the game's modding files don't include.
- The journal follows the save you load. Branches you reloaded over aren't in it, and conviction
  totals only count dialogue choices.
- The atlas never writes to saves or to the game. Marking progress back into a save is out of
  scope on purpose: it could corrupt the game's story state.

Provided as is, by one person in their spare time, with no promise of support.

## Unofficial

This is an unofficial, fan-made tool, made without charge and with nothing to sell. It is not
affiliated with, endorsed by or sponsored by Games Workshop or Owlcat Games.

Warhammer 40,000, Rogue Trader and the names, places and characters of that setting are trademarks
or registered trademarks of Games Workshop Limited. Warhammer 40,000: Rogue Trader is developed
and published by Owlcat Games. All rights in the game and its text remain with their owners.

The atlas carries none of the game's text. Everything it shows is read from the copy of the game
on your own computer; the hosted build asks each player for their own game file and keeps what it
builds in their browser. The one exception is the names and descriptions of the game's Steam
achievements, which the game files don't hold.

## Licence

The atlas's own code is under the [MIT licence](LICENSE). That covers the code only: the game, its
text and its trademarks belong to their owners (see above), and the bundled fonts keep their own
open licences, which sit beside them in `src/fonts/`.

## The Remembrancer (off by default)

The Remembrancer writes your journal up as a recap, a captain's log or a story, using a language
model and an API key you enter in the browser. It sends your journal's text to that provider, so
builds leave it out unless asked:

```sh
cp .env.example .env.local   # then set VITE_REMEMBRANCER=on
```

Without it the page, its header section and the provider's SDK aren't in the build at all, and the
hosted build's content policy lets it talk to nobody but itself.

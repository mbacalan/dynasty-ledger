# Rogue Trader Atlas

Every quest and conversation in Warhammer 40,000: Rogue Trader, read straight from your own game
install. It shows which choices shift your conviction, sway companions, trigger skill checks or move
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

- Quests by chapter (colony contracts included) with objectives, their state from your save, the
  conversations that advance or react to them, and the exact lines that give or complete each
  objective.
- Links wherever the game data connects things: quests to achievements and to each other,
  conversations to the conversations that start or check them, remembered choices to where
  they're checked, and companion counters to where they change.
- Conversations by chapter, companion, DLC and event type, rendered as collapsible trees: conviction
  shifts, skill checks with DCs, hidden companion counters, quest effects, items, Profit Factor,
  reputation, and the conditions each option needs.
- "Remembered later" marks options another conversation or event checks for.
- A page of companion and story counters with their values from your save.
- An achievements page: all 133 Steam achievements by base game and DLC, the conversations that
  unlock, trigger or affect each one, and what you've earned so far. Hidden achievements stay
  blurred until earned.
- A journal of your playthrough, read from the event log the game keeps inside each save: every
  conversation with the lines you answered and the choices you made, quest steps, party changes
  and companion counters, in the order they happened and stamped with game time. A second view
  tells each quest's story with its key choices, and the timeline downloads as Markdown. It opens
  with a few lines about your Rogue Trader (homeworld, origin, career, conviction).

Achievement names and descriptions aren't in the game files; they live in
`src/extract/steamAchievements.ts`, taken from Steam. Add entries there when new achievements
ship.

## Roadmap

1. **Proof of concept** (done): extraction, quest and conversation browser, save import, spoiler
   blur.
2. **Tracking:** mark quests and answers by hand, persisted locally with export/import; optional
   live sync with the save folder (File System Access API, Chromium only).
3. **Journal** (done): the playthrough from the save's event log, as a timeline and per quest,
   with Markdown export.
4. **Depth:** evaluate common conditions against the save ("still available to you"), better
   companion grouping and counter thresholds, a graph view for large conversations, full-text
   search.

## Known limits

- About half of the conversations are linked to a quest. The rest (colony events, warp travel,
  exploration, companion talks) are grouped by category instead.
- The journal follows the save you load. Branches you reloaded over aren't in it, and conviction
  totals only count dialogue choices.
- Companion counters have readable names, but what values unlock a scene isn't stored anywhere
  central; that would need per-counter research.
- Writing progress back into saves is deliberately out of scope: it could corrupt the game's story
  state.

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

## The Remembrancer (off by default)

The Remembrancer writes your journal up as a recap, a captain's log or a story, using a language
model and an API key you enter in the browser. It sends your journal's text to that provider, so
builds leave it out unless asked:

```sh
cp .env.example .env.local   # then set VITE_REMEMBRANCER=on
```

Without it the page, its header section and the provider's SDK aren't in the build at all, and the
hosted build's content policy lets it talk to nobody but itself.

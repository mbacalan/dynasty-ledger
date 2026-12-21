# Dynasty's Ledger

An unofficial atlas of every quest and conversation in Warhammer 40,000: Rogue Trader, with all
its DLC, built from your own copy of the game. It shows which choices shift your conviction, sway
companions, trigger skill checks or move quests along. Load a save to see which options you
picked and which conditions you meet; anything you haven't reached stays blurred until you click
it.

**Use it at <https://dynasty-ledger.pages.dev>.** It's free, with no ads, no analytics and no
account.

Everything happens in your browser. Nothing is uploaded, and the atlas only ever reads: it never
changes the game or your saves.

## Using it

1. Open the site and choose `Modding\WhRtModificationTemplate.tar` from the folder the game is
   installed in. It ships with the game.
2. Wait about a minute while the atlas is built. It's kept in your browser, so this happens once
   (and again after a game patch, with "Rebuild the atlas" on the overview).
3. Optionally, use "Load save" and pick a `.zks` file from
   `%USERPROFILE%\AppData\LocalLow\Owlcat Games\Warhammer 40000 Rogue Trader\Saved Games`. In
   Chrome and Edge, "Watch save folder" follows that folder as you play instead.

It needs the PC version, since it reads a file from the game's folder. It has been tested with
the Steam version, in English, which is the only language it covers.

## Running it yourself

Requires Node 22.18 or later.

```sh
git clone https://github.com/mbacalan/dynasty-ledger
cd dynasty-ledger
npm install
npm run dev:hosted   # the same site as above, on http://localhost:5174
```

### The Remembrancer (local only)

Running it yourself unlocks one extra. The Remembrancer has a language model write your journal up
chapter by chapter: as a recap, a captain's log in the first person, or a short story in the
third. It's left out of the public site because it sends your journal to a third party.

```sh
cp .env.example .env.local   # then set VITE_REMEMBRANCER=on, and start the site again
```

- It works with Anthropic's models only, with your own API key. Anthropic bills your account for
  what it writes; nothing is written unless you ask for it.
- Your journal's text is sent to Anthropic. Nothing else leaves your computer.
- The key stays in your browser and goes only to Anthropic. It's forgotten when you close the
  tab, unless you choose to have it remembered.
- It's told to keep to what is in your journal, and not to bring in anything from later in the
  game. A language model can't be held to that, so there is some risk of spoilers.

Without the setting, the page, its header section and Anthropic's SDK aren't in the build at
all, and the built site's content policy lets it talk to nobody but itself.

### Building the game's text into the site

For your own machine only, there's a second way to run it that skips the file picker: the atlas
is extracted once on the command line and built into the site.

```sh
npm run data   # extracts quests and conversations from the game (about 25 s the first time)
npm run dev    # on http://localhost:5173
```

Set `RT_GAME_DIR` to the game's folder first; the default is a Steam library on drive D as seen
from WSL. Run `npm run data` again after a game patch. **Never publish this build:** it contains
the game's text. `npm run build:hosted` builds the public kind into `dist-hosted/`, and fails if
any game data ends up in it.

## What's there

- **Quests** by chapter (colony contracts included) with their steps, each step's state from your
  save, the conversations that advance or react to them, and the exact lines that give or
  complete each step. A quest reads as a list of steps or as a story told through those lines.
- **Conversations** by chapter, companion, DLC (all four) and event type, drawn as collapsible
  trees: conviction shifts, skill checks with their difficulty, hidden companion counters, quest
  effects, items, Profit Factor, reputation, and the conditions each line and option needs.
  Options the game checks again elsewhere are tagged "Remembered later", with links to where.
- **Whether your save meets each condition.** Every condition says "Met in your save", "Not met
  in your save" or that it can't tell, and conditions with several parts tick or cross each one.
  The rules behind this were checked against the game's own record, kept in each save, of what
  it showed and held back. Options the game offers only once are marked when you've used them.
- **What is closed to you.** Parts of a conversation your save can't get to as it stands are faded
  and say so, even where their own condition is met. What you've been through keeps its colours.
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
  it loads each new save, read-only. A save from another playthrough waits until you switch to it.

Achievement names and descriptions aren't in the game files; they live in
`src/extract/steamAchievements.ts`, taken from Steam.

## Checks

```sh
npx vp check   # format, lint, types
npx vp test    # unit tests; with the data built and test saves in fixtures/, also
               # the generated data's invariants and the condition rules against the game's log
```

## Known limits

- Built for game version 1.7.2 with all four DLCs. After a patch, rebuild the atlas; a new kind
  of content may show under a plain name until the extractor learns it.
- PC only, English only, and tested with the Steam version. Following the save folder needs
  Chrome or Edge; the rest has not been tried in every browser.
- About half of the conversations are linked to a quest. The rest (colony events, warp travel,
  exploration, companion talks) are grouped by category instead.
- Some conditions can't be checked against a save: skill checks rolled during a conversation,
  items carried, colony projects, reputation levels, counters that were never set. They say so.
- Only what is certainly closed is marked as closed. Where a save can't settle it, or the
  conversation could still change it, nothing is said, so an unmarked option isn't a promise. Nor
  can the atlas tell whether a conversation can be started again.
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

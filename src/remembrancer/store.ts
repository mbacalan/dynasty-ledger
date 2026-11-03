import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../storage.ts";
import { costOf, modelById } from "./models.ts";
import {
  contextFor,
  hashOf,
  type Part,
  type Piece,
  pieceKey,
  type Pieces,
  recapsNeeded,
  type Target,
} from "./plan.ts";
import { MODES, withTweak } from "./prompts.ts";
import type { Settings } from "./settings.ts";

// Pieces are kept per campaign (the save's GameId), so another playthrough's chapters don't
// pass for this one's. Only one piece is written at a time.

export interface Running {
  key: string;
  label: string;
  /** Which request of the run this is, when recaps are written first. */
  step: number;
  steps: number;
  text: string;
  abort: AbortController;
}

interface State {
  pieces: Map<string, Pieces>;
  running?: Running;
  error?: { key: string; message: string };
  /** Dollars spent in this tab, at list prices. */
  spent: number;
}

let state: State = { pieces: new Map(), spent: 0 };
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

const storageKey = (campaign: string) => `rt-atlas:pieces:${campaign}`;

function piecesOf(campaign: string): Pieces {
  let pieces = state.pieces.get(campaign);
  if (!pieces) {
    pieces = readStored(storageKey(campaign), (raw) => JSON.parse(raw) as Pieces) ?? {};
    // Cached without notifying: this runs during render, from a snapshot read.
    state.pieces.set(campaign, pieces);
  }
  return pieces;
}

function savePieces(campaign: string, pieces: Pieces) {
  writeStored(storageKey(campaign), JSON.stringify(pieces));
  set({ pieces: new Map(state.pieces).set(campaign, pieces) });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePieces(campaign: string): Pieces {
  return useSyncExternalStore(subscribe, () => piecesOf(campaign));
}

export function useRun(): Pick<State, "running" | "error" | "spent"> {
  const current = useSyncExternalStore(subscribe, () => state);
  return { running: current.running, error: current.error, spent: current.spent };
}

/** Says what went wrong and what to do about it, for the errors players will actually meet. */
function explain(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/401|authentication|api[ _-]?key|x-api-key/i.test(message)) {
    return "Anthropic didn't accept the API key. Check it in the settings, or make a new one in the Anthropic Console.";
  }
  if (/429|rate limit/i.test(message)) {
    return "Anthropic is limiting requests on this key right now. Wait a minute and try again.";
  }
  if (/credit|billing|balance/i.test(message)) {
    return `Anthropic declined the request for billing reasons: ${message}`;
  }
  if (/fetch|network|connection|cors/i.test(message)) {
    return `The browser couldn't reach Anthropic (${message}). Check your connection; an ad or privacy blocker can also stop it.`;
  }
  return message;
}

export interface RunRequest {
  campaign: string;
  sheet: string;
  parts: Part[];
  target: Target;
  label: string;
  tweak: string;
  settings: Settings;
}

/** Writes the piece, after the recaps it needs. Each finished request is stored at once. */
export async function writePiece(request: RunRequest): Promise<void> {
  const { campaign, sheet, parts, target, label, tweak, settings } = request;
  const apiKey = settings.apiKey;
  if (!apiKey || state.running) return;
  const key = pieceKey(parts, target);
  const steps: Target[] = [
    ...recapsNeeded(sheet, parts, target, piecesOf(campaign)).map((part) => ({
      part,
      mode: "recap" as const,
    })),
    target,
  ];
  const abort = new AbortController();
  set({ error: undefined });
  try {
    const { write } = await import("./write.ts");
    for (const [i, step] of steps.entries()) {
      const isTarget = i === steps.length - 1;
      const stepLabel = isTarget
        ? label
        : `Recap of ${parts[(step as { part: number }).part].label}`;
      set({
        running: { key, label: stepLabel, step: i + 1, steps: steps.length, text: "", abort },
      });
      // Recaps written earlier in this run are stored by now, so each context is current.
      const contextText = contextFor(sheet, parts, step, piecesOf(campaign));
      const mode = MODES[step.mode];
      const written = await write(
        {
          apiKey,
          model: settings.model,
          context: contextText,
          instruction: withTweak(
            mode.instruction(step.mode === "overview" ? "the journal" : parts[step.part].label),
            isTarget ? tweak : "",
          ),
          effort: mode.effort,
          maxTokens: mode.maxTokens,
          abort,
        },
        (text) => state.running && set({ running: { ...state.running, text } }),
      );
      // Stopping may end the stream quietly rather than throw: don't keep half a piece.
      if (abort.signal.aborted) return;
      const cost = costOf(settings.model, written.usage);
      set({ spent: state.spent + cost });
      if (written.finish === "refused") {
        throw new Error(
          `${modelById(settings.model).label} declined to write this. Try again, or pick another model in the settings.`,
        );
      }
      const piece: Piece = {
        hash: hashOf(contextText),
        text: written.text,
        model: settings.model,
        usage: written.usage,
        cost,
        finish: written.finish,
        at: new Date().toISOString(),
        ...(isTarget && tweak.trim() && { tweak: tweak.trim() }),
      };
      savePieces(campaign, { ...piecesOf(campaign), [pieceKey(parts, step)]: piece });
    }
  } catch (error) {
    // Stopping on purpose isn't an error; the unfinished piece is dropped.
    if (!abort.signal.aborted) set({ error: { key, message: explain(error) } });
  } finally {
    set({ running: undefined });
  }
}

export function stopWriting() {
  state.running?.abort.abort();
}

export function removePiece(campaign: string, key: string) {
  const { [key]: _removed, ...rest } = piecesOf(campaign);
  savePieces(campaign, rest);
}

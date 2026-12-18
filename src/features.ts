/**
 * The Remembrancer (the journal written up by a language model, with the player's own API key)
 * is built in only when the build sets VITE_REMEMBRANCER=on, in `.env.local` or the
 * environment. It is off by default: it asks people for a key and sends their journal to a
 * provider, which is more than an atlas should ask of someone who was only handed a link.
 *
 * App.tsx writes the same test out by hand around its import: the bundler drops the feature's
 * code only when it sees the literal there, not a constant imported from here.
 */
export const REMEMBRANCER = import.meta.env.VITE_REMEMBRANCER === "on";

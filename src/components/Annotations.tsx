import type { ReactNode } from "react";
import { href } from "../routing.ts";
import { AchievementName } from "./AchievementName.tsx";
import type { FactState } from "../save/parseSave.ts";
import type {
  Conditions,
  Effect,
  EffectKind,
  Ref,
  Requirement,
  SoulShift,
} from "../shared/schema.ts";
import styles from "./Annotations.module.css";

const SOUL_LABEL = { Faith: "Dogmatic", Hope: "Iconoclast", Corruption: "Heretic" } as const;

const MINOR_KINDS = new Set<EffectKind>(["story", "other"]);

function hrefFor(ref: Ref): string {
  switch (ref.type) {
    case "quest":
      return href.quest(ref.id, ref.objective);
    case "dialog":
      return href.dialog(ref.id, ref.node);
    case "flag":
      return href.flags(ref.id);
    case "achievement":
      return href.achievements(ref.id);
  }
}

function RefLink({ to, children }: { to?: Ref; children: ReactNode }) {
  return to ? <a href={hrefFor(to)}>{children}</a> : children;
}

export function SoulSeal({ shift, required }: { shift: SoulShift; required?: boolean }) {
  return (
    <span
      className={styles.seal}
      data-dir={shift.dir}
      title={
        required ? "Needs this conviction to be shown or picked" : "Conviction gained when picked"
      }
    >
      {required
        ? `needs ${SOUL_LABEL[shift.dir]} ${shift.value}`
        : `${SOUL_LABEL[shift.dir]} +${shift.value}`}
    </span>
  );
}

/** Who says a line. `unknown` when the game files don't say, with `title` explaining why. */
export function Speaker({
  children,
  unknown,
  title,
}: {
  children: ReactNode;
  unknown?: boolean;
  title?: string;
}) {
  return (
    <span className={styles.speaker} data-unknown={unknown || undefined} title={title}>
      {children}
    </span>
  );
}

/** A row of seals and tags under a line or option. */
export function Marks({ children }: { children: ReactNode }) {
  return <div className={styles.marks}>{children}</div>;
}

type TagTone = "picked" | "check" | "remembered" | "achievement" | "met" | "unmet";

export function Tag({
  children,
  tone,
  title,
}: {
  children: ReactNode;
  tone?: TagTone;
  title?: string;
}) {
  return (
    <span className={styles.tag} data-tone={tone} title={title}>
      {children}
    </span>
  );
}

/** A change by a signed amount ("Candidate Break +1"), shown as the game shows stat changes. */
const DELTA = /^(.*\S)\s([+−-])(\d+)$/;

function EffectText({ text }: { text: string }) {
  const m = DELTA.exec(text);
  if (!m) return text;
  const up = m[2] === "+";
  return (
    <>
      {m[1]}{" "}
      <span className={styles.delta} data-dir={up ? "up" : "down"}>
        <span aria-hidden="true">{up ? "▲" : "▼"}</span>
        {up ? "+" : "−"}
        {m[3]}
      </span>
    </>
  );
}

function EffectItem({ effect }: { effect: Effect }) {
  return (
    <li className={styles.effect} data-kind={effect.kind}>
      {effect.when && <span className={styles.when}>{effect.when}: </span>}
      <RefLink to={effect.ref}>
        <EffectText text={effect.text} />
        {effect.ref?.type === "achievement" && (
          <>
            {" "}
            <AchievementName id={effect.ref.id} />
          </>
        )}
      </RefLink>
    </li>
  );
}

export function EffectList({ effects, label }: { effects?: Effect[]; label?: string }) {
  if (!effects?.length) return null;
  const major = effects.filter((e) => !MINOR_KINDS.has(e.kind));
  const minor = effects.filter((e) => MINOR_KINDS.has(e.kind));
  return (
    <div className={styles.effects}>
      {label && <span className={styles.effectsLabel}>{label}</span>}
      {major.length > 0 && (
        <ul>
          {major.map((e, i) => (
            <EffectItem key={i} effect={e} />
          ))}
        </ul>
      )}
      {minor.length > 0 && (
        <details className={styles.minor}>
          <summary>
            {minor.length} scripted {minor.length === 1 ? "event" : "events"}
          </summary>
          <ul>
            {minor.map((e, i) => (
              <EffectItem key={i} effect={e} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ConditionText({ cond }: { cond: Conditions }) {
  const joiner = cond.op === "or" ? " or " : " and ";
  return (
    <>
      {cond.not && "not ("}
      {cond.items.map((item, i) => (
        <span key={i}>
          {i > 0 && <span className={styles.joiner}>{joiner}</span>}
          {"items" in item ? (
            <>
              (<ConditionText cond={item} />)
            </>
          ) : (
            <RequirementText req={item} />
          )}
        </span>
      ))}
      {cond.not && ")"}
    </>
  );
}

function RequirementText({ req }: { req: Requirement }) {
  return (
    <>
      {req.not && <span className={styles.not}>not </span>}
      <RefLink to={req.ref}>{req.text}</RefLink>
    </>
  );
}

export function Requirements({ cond, label = "Only if" }: { cond?: Conditions; label?: string }) {
  if (!cond) return null;
  return (
    <p className={styles.requirements}>
      <span className={styles.reqLabel}>{label}</span> <ConditionText cond={cond} />
    </p>
  );
}

const STATUS_TEXT: Record<FactState, string> = {
  Completed: "Completed",
  Started: "In progress",
  Failed: "Failed",
  None: "Not started",
};

/** `small` for marks under a parent step: addenda and nested notes. */
export function StatusMark({ state, small }: { state?: FactState; small?: boolean }) {
  const s = state ?? "None";
  return (
    <span
      className={styles.status}
      data-state={s}
      data-small={small || undefined}
      role="img"
      aria-label={STATUS_TEXT[s]}
      title={STATUS_TEXT[s]}
    />
  );
}

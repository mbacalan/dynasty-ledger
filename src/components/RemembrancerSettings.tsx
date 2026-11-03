import { useId } from "react";
import { MODELS } from "../remembrancer/models.ts";
import { settingsStore, useSettings } from "../remembrancer/settings.ts";
import page from "./Page.module.css";
import styles from "./Remembrancer.module.css";

const perMillion = (dollars: number) => `$${dollars < 1 ? dollars.toFixed(2) : dollars}`;

/** The key, model and detail level, in a native popover like the legend. */
export function RemembrancerSettings() {
  const id = useId();
  const settings = useSettings();
  const saveKey = (data: FormData) => {
    const entered = data.get("key");
    const key = typeof entered === "string" ? entered.trim() : "";
    if (key) settingsStore.setKey(key, data.get("remember") === "on");
  };

  return (
    <>
      <button type="button" className={page.button} popoverTarget={id}>
        Settings
      </button>
      <div
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        className={`${styles.settings} ${page.bracketed}`}
      >
        <div className={styles.settingsHead}>
          <h2 id={`${id}-title`} className={styles.settingsTitle}>
            Remembrancer settings
          </h2>
          <button
            type="button"
            className={page.button}
            popoverTarget={id}
            popoverTargetAction="hide"
          >
            Close
          </button>
        </div>

        <h3 className={styles.groupTitle}>Anthropic API key</h3>
        {settings.apiKey ? (
          <p className={styles.keyState}>
            A key ending in <code>{settings.apiKey.slice(-4)}</code> is set,{" "}
            {settings.remembered ? "remembered on this device" : "for this tab only"}.{" "}
            <button type="button" className={page.button} onClick={settingsStore.forgetKey}>
              Forget key
            </button>
          </p>
        ) : (
          <p className={page.muted}>
            Make a key in the Anthropic Console (console.anthropic.com). A workspace with a monthly
            spend limit caps what it can ever cost.
          </p>
        )}
        <form action={saveKey} className={styles.keyForm}>
          <input
            name="key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={settings.apiKey ? "Replace with another key" : "sk-ant-…"}
            aria-label="API key"
            className={styles.keyInput}
          />
          <label className={page.filter}>
            <input type="checkbox" name="remember" defaultChecked={settings.remembered} />
            Remember on this device
          </label>
          <button type="submit" className={page.button}>
            Save key
          </button>
        </form>
        <p className={page.faint}>
          The key is sent only to Anthropic, straight from this browser. By default it's forgotten
          when the tab closes; remembered, anyone using this browser profile could read it.
        </p>

        <h3 className={styles.groupTitle}>Model</h3>
        <div className={styles.choices}>
          {MODELS.map((m) => (
            <label key={m.id} className={styles.choice}>
              <input
                type="radio"
                name="model"
                checked={settings.model === m.id}
                onChange={() => settingsStore.setModel(m.id)}
              />
              <span>
                {m.label}
                <span className={page.faint}>
                  {" "}
                  {m.note}; {perMillion(m.price.input)} in, {perMillion(m.price.output)} out per
                  million tokens
                </span>
              </span>
            </label>
          ))}
        </div>

        <h3 className={styles.groupTitle}>Journal detail</h3>
        <div className={styles.choices}>
          <label className={styles.choice}>
            <input
              type="radio"
              name="detail"
              checked={settings.detail === "key"}
              onChange={() => settingsStore.setDetail("key")}
            />
            <span>
              Key choices
              <span className={page.faint}>
                {" "}
                Choices with consequences, plus every quest step; about a quarter of the size
              </span>
            </span>
          </label>
          <label className={styles.choice}>
            <input
              type="radio"
              name="detail"
              checked={settings.detail === "all"}
              onChange={() => settingsStore.setDetail("all")}
            />
            <span>
              Every choice
              <span className={page.faint}> Richer stories, at about three times the input</span>
            </span>
          </label>
        </div>
        <p className={page.faint}>
          Pieces written at the other level show as out of date until they're rewritten.
        </p>
      </div>
    </>
  );
}

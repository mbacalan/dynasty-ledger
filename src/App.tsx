import { Suspense, useEffect } from "react";
import styles from "./App.module.css";
import { AchievementsView } from "./components/AchievementsView.tsx";
import { DialogView } from "./components/DialogView.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { FlagsView } from "./components/FlagsView.tsx";
import { Header } from "./components/Header.tsx";
import { HomeView } from "./components/HomeView.tsx";
import { JournalView } from "./components/JournalView.tsx";
import { QuestView } from "./components/QuestView.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { useAtlas } from "./data/atlas.ts";
import type { InitialState } from "./dev/urlState.ts";
import { href, useRoute } from "./routing.ts";
import { SaveProvider } from "./save/SaveProvider.tsx";
import { SpoilerProvider } from "./spoilers/SpoilerProvider.tsx";

function NotFound({ what }: { what: string }) {
  return (
    <p className={styles.message}>
      There's no {what} with that id in this build of the data.{" "}
      <a href={href.home()}>Back to the overview</a>
    </p>
  );
}

function DataError({ error }: { error: Error }) {
  return (
    <div className={styles.message}>
      <p>The generated game data could not be loaded: {error.message}</p>
      <p>
        Run <code>npm run data</code> to extract it from your game files, then reload.
      </p>
    </div>
  );
}

function Main() {
  const route = useRoute();
  const atlas = useAtlas();
  const pageKey =
    route.view === "quest" || route.view === "dialog" ? `${route.view}:${route.id}` : route.view;
  const focusNode = route.view === "dialog" ? route.node : undefined;

  useEffect(() => {
    if (!focusNode) window.scrollTo(0, 0);
  }, [pageKey, focusNode]);

  const view = (() => {
    switch (route.view) {
      case "quest": {
        const quest = atlas.quests.find((q) => q.id === route.id);
        return quest ? (
          <QuestView quest={quest} focus={route.objective} />
        ) : (
          <NotFound what="quest" />
        );
      }
      case "dialog":
        return atlas.dialogs[route.id] ? (
          <DialogView id={route.id} node={route.node} />
        ) : (
          <NotFound what="conversation" />
        );
      case "flags":
        return <FlagsView focus={route.id} />;
      case "achievements":
        return <AchievementsView focus={route.id} />;
      case "journal":
        return <JournalView mode={route.id} />;
      case "home":
        return <HomeView />;
    }
  })();

  return (
    <ErrorBoundary
      key={pageKey}
      fallback={(e) => <p className={styles.message}>This page failed to load: {e.message}</p>}
    >
      <Suspense fallback={<p className={styles.message}>Opening…</p>}>{view}</Suspense>
    </ErrorBoundary>
  );
}

export default function App({ initial }: { initial?: InitialState }) {
  return (
    <SpoilerProvider initial={initial?.spoilers}>
      <SaveProvider initial={initial?.save}>
        <div className={styles.shell}>
          <Header />
          <ErrorBoundary fallback={(e) => <DataError error={e} />}>
            <Suspense fallback={<p className={styles.message}>Opening the ledger…</p>}>
              <Sidebar />
              <main className={styles.main}>
                <Main />
              </main>
            </Suspense>
          </ErrorBoundary>
        </div>
      </SaveProvider>
    </SpoilerProvider>
  );
}

import { type ComponentType, Fragment, type ReactNode, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./fonts/fonts.css";
import "./index.css";
import App from "./App.tsx";

// Production builds fold this to `undefined` and drop the dev module entirely.
const initial = import.meta.env.DEV
  ? await import("./dev/urlState.ts").then((m) => m.readUrlState())
  : undefined;

// The hosted site first builds the atlas from the player's game file; the local build has it
// built in.
const Gate: ComponentType<{ children: ReactNode }> =
  import.meta.env.MODE === "hosted" ? (await import("./hosted/SetupGate.tsx")).SetupGate : Fragment;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Gate>
      <App initial={initial} />
    </Gate>
  </StrictMode>,
);

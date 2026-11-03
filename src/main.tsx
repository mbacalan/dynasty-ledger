import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./fonts/fonts.css";
import "./index.css";
import App from "./App.tsx";

// Production builds fold this to `undefined` and drop the dev module entirely.
const initial = import.meta.env.DEV
  ? await import("./dev/urlState.ts").then((m) => m.readUrlState())
  : undefined;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App initial={initial} />
  </StrictMode>,
);

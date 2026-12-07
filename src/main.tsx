import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/archivo/600.css";
import "@fontsource/archivo/700.css";
import "@fontsource/archivo/800.css";
import "@fontsource/archivo/900.css";
import "./styles/globals.css";
import { App } from "./app/App";
import { applyAppearance, loadAppearance } from "./lib/appearance";

applyAppearance(loadAppearance());

async function boot() {
  // The mock API runs in every build until the backend's API brief lands (see README → Mock data).
  const { startMockApi } = await import("./mocks/browser");
  await startMockApi();
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void boot();

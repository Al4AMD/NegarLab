import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/700.css";
import "./styles/globals.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import i18n, { applyLanguage, initI18n } from "./i18n";
import { useLabStore } from "./lib/labStore";
import { readShareState } from "./lib/urlState";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element not found");
}

void initI18n().then(async () => {
  const shared = readShareState();
  if (shared) {
    useLabStore.getState().hydrate(shared);
    if (i18n.resolvedLanguage !== shared.lang) {
      applyLanguage(shared.lang);
      await i18n.changeLanguage(shared.lang);
    }
  }
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

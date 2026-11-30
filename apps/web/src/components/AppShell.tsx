import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useLabStore } from "../lib/labStore";
import type { Theme } from "../lib/theme";
import { syncUrl } from "../lib/urlState";
import { Header } from "./Header";
import { ModuleRail } from "./ModuleRail";
import { ParameterDock } from "./ParameterDock";
import { Stage } from "./Stage";
import { TransportBar } from "./TransportBar";

function UrlSync({ theme }: { theme: Theme }) {
  const tab = useLabStore((state) => state.tab);
  const moduleId = useLabStore((state) => state.moduleId);
  const demo = useLabStore((state) => state.demo);
  const compare = useLabStore((state) => state.compare);
  const params = useLabStore((state) => state.params);
  const { i18n } = useTranslation();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        syncUrl({
          v: 1,
          lang: i18n.resolvedLanguage === "en" ? "en" : "fa",
          theme,
          tab,
          module: moduleId,
          demo,
          compare,
          params,
        });
      } catch {
        // Keep the last valid URL when the state exceeds the share budget.
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [tab, moduleId, demo, compare, params, theme, i18n.resolvedLanguage]);

  return null;
}

interface AppShellProps {
  theme: Theme;
  onToggleTheme: () => void;
}

export function AppShell({ theme, onToggleTheme }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col" data-app-shell>
      <Header theme={theme} onToggleTheme={onToggleTheme} />
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[14rem_minmax(0,1fr)_18rem]">
        <ModuleRail />
        <Stage />
        <ParameterDock />
      </div>
      <TransportBar />
      <UrlSync theme={theme} />
    </div>
  );
}

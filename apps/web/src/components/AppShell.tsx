import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useImageStore } from "../lib/imageStore";
import { TABS, useLabStore } from "../lib/labStore";
import type { Theme } from "../lib/theme";
import { copyShareLink, syncUrl } from "../lib/urlState";
import { Header } from "./Header";
import { HelpDialog } from "./HelpDialog";
import { LabSheet } from "./LabSheet";
import { ModuleRail } from "./ModuleRail";
import { ParameterDock } from "./ParameterDock";
import { ReportDialog } from "./ReportDialog";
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

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

interface AppShellProps {
  theme: Theme;
  onToggleTheme: () => void;
}

export function AppShell({ theme, onToggleTheme }: AppShellProps) {
  const { t, i18n } = useTranslation();
  const [helpOpen, setHelpOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const moduleId = useLabStore((state) => state.moduleId);
  const [status, setStatus] = useState("");
  const language = i18n.resolvedLanguage === "en" ? "en" : "fa";

  const copy = useCallback(async () => {
    try {
      await copyShareLink(language, theme);
      setStatus(t("header.shareCopied"));
    } catch {
      setStatus(t("header.shareFailed"));
    }
    window.setTimeout(() => setStatus(""), 2000);
  }, [language, theme, t]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const store = useLabStore.getState();
      if (event.key === "?") {
        event.preventDefault();
        setHelpOpen(true);
      } else if (event.key === "[") {
        event.preventDefault();
        const index = TABS.indexOf(store.tab);
        store.setTab(TABS[(index - 1 + TABS.length) % TABS.length] ?? store.tab);
      } else if (event.key === "]") {
        event.preventDefault();
        const index = TABS.indexOf(store.tab);
        store.setTab(TABS[(index + 1) % TABS.length] ?? store.tab);
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        store.clearParams(store.tab);
        useImageStore.getState().setPreview(null);
      } else if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        void copy();
      } else if (event.key.toLowerCase() === "l") {
        event.preventDefault();
        setLabOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [copy]);

  return (
    <div className="flex min-h-dvh flex-col" data-app-shell>
      <a
        href="#stage"
        data-testid="skip-link"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-sm focus:border focus:border-safelight focus:bg-panel focus:px-3 focus:py-2 focus:text-xs focus:text-chalk"
      >
        {t("a11y.skip")}
      </a>
      <Header
        theme={theme}
        onToggleTheme={onToggleTheme}
        onHelp={() => setHelpOpen(true)}
        onLab={() => setLabOpen(true)}
        onReport={() => setReportOpen(true)}
      />
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[14rem_minmax(0,1fr)_18rem]">
        <ModuleRail />
        <Stage />
        <ParameterDock />
      </div>
      <TransportBar />
      <UrlSync theme={theme} />
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {labOpen && <LabSheet moduleId={moduleId} onClose={() => setLabOpen(false)} />}
      {reportOpen && <ReportDialog onClose={() => setReportOpen(false)} />}
      <span role="status" aria-live="polite" className="sr-only">
        {status}
      </span>
    </div>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Theme } from "../lib/theme";
import { copyShareLink } from "../lib/urlState";
import { HealthBadge } from "./HealthBadge";
import { ApertureMark } from "./Icons";
import { LanguageToggle } from "./LanguageToggle";
import { ThemeToggle } from "./ThemeToggle";

interface HeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  onHelp: () => void;
  onLab: () => void;
  onReport: () => void;
}

export function Header({ theme, onToggleTheme, onHelp, onLab, onReport }: HeaderProps) {
  const { t, i18n } = useTranslation();
  const [shared, setShared] = useState<"idle" | "copied" | "failed">("idle");

  const share = async () => {
    try {
      await copyShareLink(i18n.resolvedLanguage === "en" ? "en" : "fa", theme);
      setShared("copied");
    } catch {
      setShared("failed");
    }
    window.setTimeout(() => setShared("idle"), 2000);
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-edge bg-panel px-4 py-3">
      <div className="flex items-center gap-3">
        <ApertureMark className="size-7 text-chalk" />
        <div>
          <p className="font-display text-lg leading-none tracking-tight">{t("app.name")}</p>
          <p className="mt-1 text-xs text-slate">{t("app.subtitle")}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span role="status" aria-live="polite" className="text-[10px] text-signal">
          {shared === "copied"
            ? t("header.shareCopied")
            : shared === "failed"
              ? t("header.shareFailed")
              : ""}
        </span>
        <button
          type="button"
          onClick={onLab}
          aria-label={t("header.lab")}
          title={t("header.lab")}
          data-testid="lab-open"
          className="flex h-9 items-center rounded-sm border border-edge px-2 text-[11px] text-slate transition-colors hover:border-safelight hover:text-chalk"
        >
          {t("header.lab")}
        </button>
        <button
          type="button"
          onClick={onReport}
          aria-label={t("header.report")}
          title={t("header.report")}
          data-testid="report-open"
          className="flex h-9 items-center rounded-sm border border-edge px-2 text-[11px] text-slate transition-colors hover:border-safelight hover:text-chalk"
        >
          {t("header.report")}
        </button>
        <button
          type="button"
          onClick={onHelp}
          aria-label={t("header.help")}
          title={t("header.help")}
          data-testid="help-open"
          className="flex size-9 items-center justify-center rounded-sm border border-edge text-slate transition-colors hover:border-safelight hover:text-chalk"
        >
          ?
        </button>
        <button
          type="button"
          onClick={() => void share()}
          aria-label={t("header.share")}
          title={t("header.share")}
          data-testid="share-button"
          className="flex h-9 items-center rounded-sm border border-edge px-2 text-[11px] text-slate transition-colors hover:border-safelight hover:text-chalk"
        >
          {t("header.share")}
        </button>
        <HealthBadge />
        <LanguageToggle />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}

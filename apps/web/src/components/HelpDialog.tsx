import { useTranslation } from "react-i18next";
import { Dialog } from "./Dialog";

const SHORTCUTS = [
  { keys: "?", label: "help" },
  { keys: "[", label: "prevTab" },
  { keys: "]", label: "nextTab" },
  { keys: "L", label: "lab" },
  { keys: "R", label: "reset" },
  { keys: "S", label: "share" },
  { keys: "Esc", label: "close" },
] as const;

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();

  return (
    <Dialog title={t("shortcuts.title")} onClose={onClose} testId="help-dialog">
      <dl className="flex flex-col gap-2">
        {SHORTCUTS.map((shortcut) => (
          <div
            key={shortcut.label}
            className="flex items-center justify-between gap-3 border-b border-edge pb-2 text-xs last:border-b-0"
          >
            <dt className="text-slate">{t(`shortcuts.${shortcut.label}`)}</dt>
            <dd>
              <kbd className="numeric rounded-sm border border-edge bg-ink px-2 py-0.5 text-chalk">
                {shortcut.keys}
              </kbd>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[11px] leading-5 text-slate">{t("shortcuts.hint")}</p>
    </Dialog>
  );
}

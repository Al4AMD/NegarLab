import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LAB_STEPS, readLabProgress, toggleLabStep } from "../lib/labProgress";
import { type ModuleId, useLabStore } from "../lib/labStore";
import { Dialog } from "./Dialog";

interface LabSheetProps {
  moduleId: ModuleId;
  onClose: () => void;
}

export function LabSheet({ moduleId, onClose }: LabSheetProps) {
  const { t } = useTranslation();
  const setModule = useLabStore((state) => state.setModule);
  const [steps, setSteps] = useState<boolean[]>(
    () => readLabProgress()[moduleId] ?? Array.from({ length: LAB_STEPS }, () => false),
  );
  const done = steps.filter(Boolean).length;
  const title = t(`modules.${moduleId}.title`);

  return (
    <Dialog title={t("labs.title", { module: title })} onClose={onClose} testId="lab-sheet">
      <p className="text-xs leading-5 text-slate">{t(`labs.modules.${moduleId}.objective`)}</p>

      <div
        className="mt-4 h-1 w-full bg-edge"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={LAB_STEPS}
        aria-valuenow={done}
        aria-label={t("labs.progress", { done, total: LAB_STEPS })}
      >
        <div
          className="h-full bg-safelight transition-[width]"
          style={{ width: `${(done / LAB_STEPS) * 100}%` }}
        />
      </div>

      <ol className="mt-4 flex flex-col gap-2">
        {Array.from({ length: LAB_STEPS }, (_, index) => index).map((index) => (
          <li key={index}>
            <label className="flex items-start gap-2 text-xs leading-5">
              <input
                type="checkbox"
                checked={steps[index] === true}
                onChange={() => setSteps(toggleLabStep(moduleId, index))}
                data-testid={`lab-step-${index + 1}`}
                className="mt-1 accent-safelight"
              />
              <span className={steps[index] ? "text-slate line-through" : "text-chalk"}>
                <span className="numeric me-1 text-slate">{index + 1}.</span>
                {t(`labs.modules.${moduleId}.steps.${index + 1}`)}
              </span>
            </label>
          </li>
        ))}
      </ol>

      <p className="mt-4 border-s-2 border-safelight bg-ink px-3 py-2 text-[11px] leading-5 text-slate">
        {t(`labs.modules.${moduleId}.takeaway`)}
      </p>

      <button
        type="button"
        data-testid="lab-open-tool"
        onClick={() => {
          setModule(moduleId);
          onClose();
        }}
        className="mt-4 rounded-sm border border-safelight px-3 py-1.5 text-xs text-chalk transition-colors hover:bg-safelight/10"
      >
        {t("labs.openTool")}
      </button>
    </Dialog>
  );
}

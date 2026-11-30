const KEY = "negarlab-lab-progress";
export const LAB_STEPS = 4;

export type LabProgress = Record<string, boolean[]>;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function getStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readLabProgress(storage: StorageLike | null = getStorage()): LabProgress {
  if (!storage) return {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const output: LabProgress = {};
    for (const [moduleId, value] of Object.entries(parsed)) {
      if (!Array.isArray(value)) continue;
      output[moduleId] = Array.from({ length: LAB_STEPS }, (_, index) => value[index] === true);
    }
    return output;
  } catch {
    return {};
  }
}

export function writeLabProgress(
  value: LabProgress,
  storage: StorageLike | null = getStorage(),
): void {
  if (!storage) return;
  storage.setItem(KEY, JSON.stringify(value));
}

export function toggleLabStep(
  moduleId: string,
  index: number,
  storage: StorageLike | null = getStorage(),
): boolean[] {
  const progress = readLabProgress(storage);
  const steps = Array.from(
    { length: LAB_STEPS },
    (_, position) => progress[moduleId]?.[position] === true,
  );
  if (index >= 0 && index < LAB_STEPS) steps[index] = !steps[index];
  writeLabProgress({ ...progress, [moduleId]: steps }, storage);
  return steps;
}

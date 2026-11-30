import { useCallback } from "react";
import { create } from "zustand";
import type { Language } from "../i18n";
import type { DemoName } from "./imageStore";
import type { Theme } from "./theme";

export const TABS = [
  "inspect",
  "point",
  "sampling",
  "spatial",
  "frequency",
  "compression",
  "metrics",
  "color",
  "morphology",
  "geometry",
  "halftone",
  "noise",
  "wavelet",
  "segment",
  "security",
  "ai",
  "pipeline",
] as const;
export type Tab = (typeof TABS)[number];

export const MODULE_IDS = [
  "I01",
  "I02",
  "I03",
  "I04",
  "I05",
  "I06",
  "I07",
  "I08",
  "I09",
  "I10",
  "I11",
  "I12",
  "I13",
  "I14",
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const MODULE_TABS: Record<ModuleId, Tab> = {
  I01: "inspect",
  I02: "color",
  I03: "point",
  I04: "spatial",
  I05: "frequency",
  I06: "noise",
  I07: "morphology",
  I08: "geometry",
  I09: "compression",
  I10: "metrics",
  I11: "halftone",
  I12: "segment",
  I13: "security",
  I14: "ai",
};

export type CompareMode = "off" | "split" | "residual";
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };
export type ToolParams = Record<string, JsonValue>;

export interface SharedState {
  v: 1;
  lang: Language;
  theme: Theme;
  tab: Tab;
  module: ModuleId;
  demo: DemoName | null;
  compare: CompareMode;
  params: Partial<Record<Tab, ToolParams>>;
}

interface LabState {
  tab: Tab;
  moduleId: ModuleId;
  demo: DemoName | null;
  compare: CompareMode;
  params: Partial<Record<Tab, ToolParams>>;
  setTab: (tab: Tab) => void;
  setModule: (moduleId: ModuleId) => void;
  setDemo: (demo: DemoName | null) => void;
  setCompare: (compare: CompareMode) => void;
  setParam: (tab: Tab, key: string, value: JsonValue) => void;
  clearParams: (tab: Tab) => void;
  hydrate: (state: SharedState) => void;
}

export const useLabStore = create<LabState>((set) => ({
  tab: "inspect",
  moduleId: "I01",
  demo: null,
  compare: "off",
  params: {},

  setTab: (tab) =>
    set((state) => ({
      tab,
      moduleId: MODULE_IDS.find((id) => MODULE_TABS[id] === tab) ?? state.moduleId,
    })),

  setModule: (moduleId) => set({ moduleId, tab: MODULE_TABS[moduleId] }),
  setDemo: (demo) => set({ demo }),
  setCompare: (compare) => set({ compare }),

  setParam: (tab, key, value) =>
    set((state) => ({
      params: { ...state.params, [tab]: { ...state.params[tab], [key]: value } },
    })),

  clearParams: (tab) =>
    set((state) => {
      const params = { ...state.params };
      delete params[tab];
      return { params };
    }),

  hydrate: (state) =>
    set({
      tab: state.tab,
      moduleId: state.module,
      demo: state.demo,
      compare: state.compare,
      params: state.params,
    }),
}));

type ParamValue<T> = T extends number ? number : T extends boolean ? boolean : T;

export function useLabParam<T extends JsonValue>(
  tab: Tab,
  key: string,
  fallback: T,
): readonly [
  ParamValue<T>,
  (next: ParamValue<T> | ((previous: ParamValue<T>) => ParamValue<T>)) => void,
] {
  const value = useLabStore((state) => {
    const params = state.params[tab];
    return params && key in params ? (params[key] as ParamValue<T>) : (fallback as ParamValue<T>);
  });
  const setValue = useCallback(
    (next: ParamValue<T> | ((previous: ParamValue<T>) => ParamValue<T>)) => {
      const params = useLabStore.getState().params[tab];
      const current =
        params && key in params ? (params[key] as ParamValue<T>) : (fallback as ParamValue<T>);
      useLabStore
        .getState()
        .setParam(tab, key, (typeof next === "function" ? next(current) : next) as JsonValue);
    },
    [tab, key, fallback],
  );
  return [value, setValue] as const;
}

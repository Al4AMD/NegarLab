import type { Language } from "../i18n";
import { DEMO_IMAGES, type DemoName } from "./imageStore";
import {
  type CompareMode,
  type JsonValue,
  MODULE_IDS,
  type ModuleId,
  type SharedState,
  TABS,
  type Tab,
  type ToolParams,
  useLabStore,
} from "./labStore";
import type { Theme } from "./theme";

const VERSION = 1;
const MAX_LENGTH = 12_000;
const MAX_DEPTH = 4;
const MAX_ARRAY = 64;
const MAX_KEYS = 64;
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64Url(value: string): string {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

function sanitize(value: unknown, depth = 0): JsonValue | undefined {
  if (depth > MAX_DEPTH) return undefined;
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_ARRAY)
      .map((entry) => sanitize(entry, depth + 1))
      .filter((entry): entry is JsonValue => entry !== undefined);
  }
  if (typeof value === "object") {
    const output: Record<string, JsonValue> = {};
    for (const [key, entry] of Object.entries(value).slice(0, MAX_KEYS)) {
      if (BLOCKED_KEYS.has(key)) continue;
      const clean = sanitize(entry, depth + 1);
      if (clean !== undefined) output[key] = clean;
    }
    return output;
  }
  return undefined;
}

function sanitizeParams(value: unknown): Partial<Record<Tab, ToolParams>> {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const output: Partial<Record<Tab, ToolParams>> = {};
  for (const tab of TABS) {
    const clean = sanitize(source[tab]);
    if (clean && typeof clean === "object" && !Array.isArray(clean)) {
      output[tab] = clean as ToolParams;
    }
  }
  return output;
}

export function encodeShareState(state: SharedState): string {
  return encodeBase64Url(JSON.stringify(state));
}

export function decodeShareState(search: string): SharedState | null {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  if (!raw || raw.length > MAX_LENGTH) return null;
  const encoded = new URLSearchParams(raw).get("s");
  if (!encoded || encoded.length > MAX_LENGTH) return null;
  try {
    const parsed: unknown = JSON.parse(decodeBase64Url(encoded));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const source = parsed as Record<string, unknown>;
    if (source.v !== VERSION) return null;
    if (!TABS.includes(source.tab as Tab)) return null;
    if (!MODULE_IDS.includes(source.module as ModuleId)) return null;
    const demo =
      typeof source.demo === "string" && DEMO_IMAGES.includes(source.demo as DemoName)
        ? (source.demo as DemoName)
        : null;
    const compare: CompareMode =
      source.compare === "split" || source.compare === "residual" ? source.compare : "off";
    return {
      v: 1,
      lang: source.lang === "en" ? "en" : "fa",
      theme: source.theme === "light" ? "light" : "dark",
      tab: source.tab as Tab,
      module: source.module as ModuleId,
      demo,
      compare,
      params: sanitizeParams(source.params),
    };
  } catch {
    return null;
  }
}

export function readShareState(): SharedState | null {
  if (typeof window === "undefined") return null;
  return decodeShareState(window.location.search);
}

export function buildShareState(lang: Language, theme: Theme): SharedState {
  const state = useLabStore.getState();
  return {
    v: 1,
    lang,
    theme,
    tab: state.tab,
    module: state.moduleId,
    demo: state.demo,
    compare: state.compare,
    params: state.params,
  };
}

export function shareUrl(state: SharedState): string {
  const url = new URL(window.location.href);
  url.hash = "";
  url.searchParams.set("s", encodeShareState(state));
  return url.toString();
}

export function syncUrl(state: SharedState): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const hasParams = Object.values(state.params).some(
    (params) => params && Object.keys(params).length > 0,
  );
  const isDefault =
    state.tab === "inspect" &&
    state.module === "I01" &&
    state.demo === null &&
    state.compare === "off" &&
    !hasParams;
  url.searchParams.delete("s");
  if (!isDefault) {
    const encoded = encodeShareState(state);
    if (encoded.length > MAX_LENGTH) throw new Error("share_state_too_long");
    url.searchParams.set("s", encoded);
  }
  window.history.replaceState(null, "", url);
}

export async function copyShareLink(lang: Language, theme: Theme): Promise<void> {
  const url = shareUrl(buildShareState(lang, theme));
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(url);
    return;
  }
  const area = document.createElement("textarea");
  area.value = url;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}

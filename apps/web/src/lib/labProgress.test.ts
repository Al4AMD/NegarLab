import { describe, expect, it } from "vitest";
import { readLabProgress, toggleLabStep, writeLabProgress } from "./labProgress";

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("lab progress", () => {
  it("toggles and persists steps", () => {
    const storage = fakeStorage();
    expect(readLabProgress(storage)).toEqual({});
    toggleLabStep("I04", 1, storage);
    expect(readLabProgress(storage).I04).toEqual([false, true, false, false]);
    toggleLabStep("I04", 1, storage);
    expect(readLabProgress(storage).I04).toEqual([false, false, false, false]);
  });

  it("tolerates corrupt values", () => {
    const storage = fakeStorage();
    storage.setItem("negarlab-lab-progress", "{nope");
    expect(readLabProgress(storage)).toEqual({});
    writeLabProgress({ I01: [true, true, true, true] }, storage);
    expect(readLabProgress(storage).I01).toEqual([true, true, true, true]);
  });
});

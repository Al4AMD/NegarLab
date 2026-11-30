import { describe, expect, it } from "vitest";
import type { SharedState } from "./labStore";
import { decodeShareState, encodeShareState } from "./urlState";

const state: SharedState = {
  v: 1,
  lang: "fa",
  theme: "dark",
  tab: "spatial",
  module: "I04",
  demo: "zone-plate",
  compare: "split",
  params: { spatial: { op: "gaussian", size: 5, sigma: 1.4, note: "σ فیلتر" } },
};

describe("share state", () => {
  it("round-trips parameters and Unicode", () => {
    expect(decodeShareState(`?s=${encodeShareState(state)}`)).toEqual(state);
  });

  it("rejects malformed, unknown, and oversized state", () => {
    expect(decodeShareState("?s=%%%")).toBeNull();
    expect(decodeShareState("?s=eyJ2IjoyfQ")).toBeNull();
    expect(decodeShareState(`?s=${"A".repeat(20_000)}`)).toBeNull();
  });

  it("drops dangerous parameter keys", () => {
    const encoded = encodeShareState({
      ...state,
      params: { spatial: { __proto__: 1, constructor: 2, safe: 3 } } as never,
    });
    expect(decodeShareState(`?s=${encoded}`)?.params.spatial).toEqual({ safe: 3 });
  });
});

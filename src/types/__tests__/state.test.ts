import { describe, expect, it } from "vitest";
import { DEFAULT_LIBRARY_STATE, normalizeLibraryState } from "@/types/state";

describe("normalizeLibraryState (smoke)", () => {
  it("returns the default state for an empty object", () => {
    expect(normalizeLibraryState({})).toEqual(DEFAULT_LIBRARY_STATE);
  });
});

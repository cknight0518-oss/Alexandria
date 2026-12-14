import { describe, expect, it } from "vitest";
import { createLibraryStateController } from "@/lib/client/state-controller";
import { DEFAULT_LIBRARY_STATE, type LibraryState } from "@/types/state";

function makeState(rev: number, tbr: string[] = []): LibraryState {
  return {
    ...structuredClone(DEFAULT_LIBRARY_STATE),
    rev,
    tbr,
  };
}

describe("createLibraryStateController (2.5)", () => {
  it("runs concurrent PATCHes sequentially in FIFO order", async () => {
    const applied: LibraryState[] = [];
    const events: string[] = [];
    let releaseFirst!: () => void;

    const controller = createLibraryStateController({
      onStateApplied: (s) => applied.push(s),
      sendPatch: async (patch) => {
        const slug = patch.tbrAction?.slug ?? "";
        events.push(`start:${slug}`);
        if (slug === "book-1") {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
        }
        events.push(`end:${slug}`);
        return makeState(slug === "book-1" ? 1 : 2, [slug]);
      },
    });

    const p1 = controller.enqueuePatch({
      tbrAction: { slug: "book-1", action: "add" },
    });
    const p2 = controller.enqueuePatch({
      tbrAction: { slug: "book-2", action: "add" },
    });

    // Wait a tick so p1 starts; p2 must not have started yet.
    await Promise.resolve();
    expect(events).toEqual(["start:book-1"]);

    releaseFirst();
    await Promise.all([p1, p2]);

    expect(events).toEqual([
      "start:book-1",
      "end:book-1",
      "start:book-2",
      "end:book-2",
    ]);
    expect(applied.map((s) => s.rev)).toEqual([1, 2]);
  });

  it("continues processing queued PATCHes after a failed PATCH", async () => {
    const applied: LibraryState[] = [];
    let attempt = 0;

    const controller = createLibraryStateController({
      onStateApplied: (s) => applied.push(s),
      sendPatch: async () => {
        attempt++;
        if (attempt === 1) {
          throw new Error("Transient 502");
        }
        return makeState(2, ["book-2"]);
      },
    });

    const p1 = controller.enqueuePatch({
      tbrAction: { slug: "book-1", action: "add" },
    });
    const p2 = controller.enqueuePatch({
      tbrAction: { slug: "book-2", action: "add" },
    });

    await expect(p1).rejects.toThrow("Transient 502");
    await expect(p2).resolves.toMatchObject({ rev: 2, tbr: ["book-2"] });
    expect(applied.map((s) => s.rev)).toEqual([2]);
  });

  it("ignores stale rev updates in applyIfFresh, but resetFromLoad resets rev unconditionally", () => {
    const applied: LibraryState[] = [];
    const controller = createLibraryStateController({
      onStateApplied: (s) => applied.push(s),
    });

    controller.resetFromLoad(makeState(5));
    expect(controller.getCurrentRev()).toBe(5);

    // Stale rev 4 is ignored
    expect(controller.applyIfFresh(makeState(4, ["stale"]))).toBe(false);
    expect(applied).toHaveLength(0);

    // Equal or newer rev is applied
    expect(controller.applyIfFresh(makeState(5, ["same"]))).toBe(true);
    expect(controller.applyIfFresh(makeState(6, ["newer"]))).toBe(true);
    expect(applied.map((s) => s.rev)).toEqual([5, 6]);

    // Recreated state file at rev 0 after refresh resets rev unconditionally
    controller.resetFromLoad(makeState(0));
    expect(controller.getCurrentRev()).toBe(0);
    expect(controller.applyIfFresh(makeState(1, ["fresh"]))).toBe(true);
  });
});

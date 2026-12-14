import type {
  LibraryState,
  PatchStateInput,
  StatePatchResponse,
} from "@/types/state";

export interface LibraryStateController {
  enqueuePatch: (patch: PatchStateInput) => Promise<LibraryState>;
  applyIfFresh: (nextState: LibraryState) => boolean;
  resetFromLoad: (nextState: LibraryState | null) => void;
  getCurrentRev: () => number;
}

/**
 * Serializes PATCH /api/v1/state requests in FIFO order and guards state updates
 * with a monotonic `rev` check (while allowing initial loads / refreshes to reset `rev`).
 */
export function createLibraryStateController(options: {
  onStateApplied: (nextState: LibraryState) => void;
  sendPatch?: (patch: PatchStateInput) => Promise<LibraryState>;
}): LibraryStateController {
  let queueTail: Promise<void> = Promise.resolve();
  let currentRev = -1;

  const sendPatch =
    options.sendPatch ??
    (async (patch: PatchStateInput): Promise<LibraryState> => {
      const res = await fetch("/api/v1/state", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(patch),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          errBody?.error?.message ?? "Failed to update library state."
        );
      }

      const data = (await res.json()) as StatePatchResponse;
      return data.state;
    });

  const applyIfFresh = (nextState: LibraryState): boolean => {
    if (nextState.rev < currentRev) {
      return false;
    }
    currentRev = nextState.rev;
    options.onStateApplied(nextState);
    return true;
  };

  const resetFromLoad = (nextState: LibraryState | null): void => {
    currentRev = nextState ? nextState.rev : -1;
  };

  const enqueuePatch = (patch: PatchStateInput): Promise<LibraryState> => {
    const run = queueTail.then(async () => {
      const nextState = await sendPatch(patch);
      applyIfFresh(nextState);
      return nextState;
    });

    // Never let a rejected PATCH break subsequent queued PATCHes.
    queueTail = run.then(
      () => undefined,
      () => undefined
    );

    return run;
  };

  return {
    enqueuePatch,
    applyIfFresh,
    resetFromLoad,
    getCurrentRev: () => currentRev,
  };
}

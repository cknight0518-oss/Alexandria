"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createLibraryStateController,
  type LibraryStateController,
} from "@/lib/client/state-controller";
import type {
  LibraryState,
  PatchStateInput,
  StateGetResponse,
} from "@/types/state";

export type LibraryStateStatus =
  | "idle"
  | "loading"
  | "ready"
  | "unauthenticated"
  | "forbidden"
  | "error";

interface FetchStateOutcome {
  status: LibraryStateStatus;
  state: LibraryState | null;
  senderAddress: string;
  error: string | null;
}

interface LibraryStateContextValue {
  status: LibraryStateStatus;
  state: LibraryState | null;
  senderAddress: string;
  error: string | null;
  refresh: () => Promise<void>;
  patchState: (patch: PatchStateInput) => Promise<LibraryState>;
  applyState: (nextState: LibraryState) => void;
}

const LibraryStateContext = createContext<LibraryStateContextValue | null>(null);

// Module-level deduplication prevents React Strict Mode double-mounts from
// issuing concurrent bootstrap requests to /api/v1/state.
let inFlightBootstrap: Promise<FetchStateOutcome> | null = null;

async function fetchLibraryStateOnce(): Promise<FetchStateOutcome> {
  if (!inFlightBootstrap) {
    inFlightBootstrap = (async (): Promise<FetchStateOutcome> => {
      try {
        const res = await fetch("/api/v1/state", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        if (res.status === 401) {
          return {
            status: "unauthenticated",
            state: null,
            senderAddress: "",
            error: null,
          };
        }

        if (res.status === 403) {
          return {
            status: "forbidden",
            state: null,
            senderAddress: "",
            error: "This account is not on the Alexandria invite list.",
          };
        }

        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          return {
            status: "error",
            state: null,
            senderAddress: "",
            error: errBody?.error?.message ?? "Failed to load library state.",
          };
        }

        const data = (await res.json()) as StateGetResponse;
        return {
          status: "ready",
          state: data.state,
          senderAddress: data.senderAddress,
          error: null,
        };
      } catch {
        return {
          status: "error",
          state: null,
          senderAddress: "",
          error: "Network error while loading library state.",
        };
      } finally {
        inFlightBootstrap = null;
      }
    })();
  }

  return inFlightBootstrap;
}

export function LibraryStateProvider({
  children,
  autoLoad = true,
}: {
  children: ReactNode;
  autoLoad?: boolean;
}) {
  const [status, setStatus] = useState<LibraryStateStatus>(
    autoLoad ? "loading" : "idle"
  );
  const [state, setState] = useState<LibraryState | null>(null);
  const [senderAddress, setSenderAddress] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const controllerRef = useRef<LibraryStateController | null>(null);
  const getController = useCallback((): LibraryStateController => {
    if (!controllerRef.current) {
      controllerRef.current = createLibraryStateController({
        onStateApplied: (nextState) => {
          setState(nextState);
          setStatus("ready");
          setError(null);
        },
      });
    }
    return controllerRef.current;
  }, []);

  const refresh = useCallback(async () => {
    setStatus("loading");
    const outcome = await fetchLibraryStateOnce();
    getController().resetFromLoad(outcome.state);
    setStatus(outcome.status);
    setState(outcome.state);
    setSenderAddress(outcome.senderAddress);
    setError(outcome.error);
  }, [getController]);

  useEffect(() => {
    if (!autoLoad) return;
    let active = true;
    fetchLibraryStateOnce().then((outcome) => {
      if (!active) return;
      getController().resetFromLoad(outcome.state);
      setStatus(outcome.status);
      setState(outcome.state);
      setSenderAddress(outcome.senderAddress);
      setError(outcome.error);
    });
    return () => {
      active = false;
    };
  }, [autoLoad, getController]);

  const patchState = useCallback(
    async (patch: PatchStateInput): Promise<LibraryState> => {
      return getController().enqueuePatch(patch);
    },
    [getController]
  );

  const applyState = useCallback(
    (nextState: LibraryState) => {
      getController().applyIfFresh(nextState);
    },
    [getController]
  );

  return (
    <LibraryStateContext.Provider
      value={{
        status,
        state,
        senderAddress,
        error,
        refresh,
        patchState,
        applyState,
      }}
    >
      {children}
    </LibraryStateContext.Provider>
  );
}

export function useLibraryState(): LibraryStateContextValue {
  const ctx = useContext(LibraryStateContext);
  if (!ctx) {
    throw new Error("useLibraryState must be used within LibraryStateProvider");
  }
  return ctx;
}

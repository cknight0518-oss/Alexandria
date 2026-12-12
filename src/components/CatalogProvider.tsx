"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  deriveCatalogFacets,
  type CatalogFacets,
} from "@/lib/catalog-utils";
import type { CatalogBook, CatalogData } from "@/types/catalog";
import type { LibriVoxMatchMap } from "@/types/literature";

interface CatalogContextValue {
  books: CatalogBook[];
  librivoxMatches: LibriVoxMatchMap;
  updatedAt: string | null;
  facets: CatalogFacets;
  loading: boolean;
  error: string | null;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

let inFlightCatalog: Promise<CatalogData> | null = null;
let cachedCatalog: CatalogData | null = null;
let inFlightLibriVox: Promise<LibriVoxMatchMap> | null = null;
let cachedLibriVox: LibriVoxMatchMap | null = null;

async function loadLibriVoxMatchesOnce(): Promise<LibriVoxMatchMap> {
  if (cachedLibriVox) return cachedLibriVox;
  if (!inFlightLibriVox) {
    inFlightLibriVox = fetch("/data/librivox-matches.json", {
      method: "GET",
      cache: "default",
    })
      .then(async (res) => {
        if (!res.ok) return {};
        const data = (await res.json()) as LibriVoxMatchMap;
        cachedLibriVox = data;
        return data;
      })
      .catch(() => ({}))
      .finally(() => {
        inFlightLibriVox = null;
      });
  }
  return inFlightLibriVox;
}

async function loadCatalogOnce(): Promise<CatalogData> {
  if (cachedCatalog) return cachedCatalog;
  if (!inFlightCatalog) {
    inFlightCatalog = fetch("/data/catalog.json", {
      method: "GET",
      cache: "default",
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch catalog (HTTP ${res.status})`);
        }
        const data = (await res.json()) as CatalogData;
        cachedCatalog = data;
        return data;
      })
      .finally(() => {
        inFlightCatalog = null;
      });
  }
  return inFlightCatalog;
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CatalogData | null>(cachedCatalog);
  const [librivoxMatches, setLibriVoxMatches] = useState<LibriVoxMatchMap>(
    cachedLibriVox ?? {}
  );
  const [loading, setLoading] = useState<boolean>(!cachedCatalog);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!cachedLibriVox) {
      void loadLibriVoxMatchesOnce().then((matches) => {
        if (active) setLibriVoxMatches(matches);
      });
    }
    if (cachedCatalog) return () => { active = false; };
    loadCatalogOnce()
      .then((catalog) => {
        if (!active) return;
        setData(catalog);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load catalog."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const books = useMemo(() => data?.books ?? [], [data]);
  const facets = useMemo(() => deriveCatalogFacets(books), [books]);

  return (
    <CatalogContext.Provider
      value={{
        books,
        librivoxMatches,
        updatedAt: data?.updatedAt ?? null,
        facets,
        loading,
        error,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext);
  if (!ctx) {
    throw new Error("useCatalog must be used within CatalogProvider");
  }
  return ctx;
}

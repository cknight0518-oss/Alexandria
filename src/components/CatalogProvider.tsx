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
import {
  getCachedStaticJson,
  loadStaticJsonOnce,
} from "@/lib/client/static-data";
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

const CATALOG_PATH = "/data/catalog.json";
const LIBRIVOX_MATCHES_PATH = "/data/librivox-matches.json";

export function CatalogProvider({ children }: { children: ReactNode }) {
  const initialCatalog = getCachedStaticJson<CatalogData>(CATALOG_PATH);
  const initialLibriVox = getCachedStaticJson<LibriVoxMatchMap>(
    LIBRIVOX_MATCHES_PATH
  );
  const [data, setData] = useState<CatalogData | null>(initialCatalog);
  const [librivoxMatches, setLibriVoxMatches] = useState<LibriVoxMatchMap>(
    initialLibriVox ?? {}
  );
  const [loading, setLoading] = useState<boolean>(!initialCatalog);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!getCachedStaticJson<LibriVoxMatchMap>(LIBRIVOX_MATCHES_PATH)) {
      void loadStaticJsonOnce<LibriVoxMatchMap>(LIBRIVOX_MATCHES_PATH)
        .catch(() => ({}) as LibriVoxMatchMap)
        .then((matches) => {
          if (active) setLibriVoxMatches(matches);
        });
    }
    if (getCachedStaticJson<CatalogData>(CATALOG_PATH)) {
      return () => {
        active = false;
      };
    }
    loadStaticJsonOnce<CatalogData>(CATALOG_PATH)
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

import { describe, expect, it } from "vitest";
import {
  DEFAULT_LIBRARY_STATE,
  PatchStateSchema,
  normalizeLibraryState,
} from "@/types/state";

describe("normalizeLibraryState", () => {
  it("returns default state for empty object and non-object inputs", () => {
    expect(normalizeLibraryState({})).toEqual(DEFAULT_LIBRARY_STATE);
    expect(normalizeLibraryState(null)).toEqual(DEFAULT_LIBRARY_STATE);
    expect(normalizeLibraryState(undefined)).toEqual(DEFAULT_LIBRARY_STATE);
    expect(normalizeLibraryState("bad")).toEqual(DEFAULT_LIBRARY_STATE);
    expect(normalizeLibraryState(42)).toEqual(DEFAULT_LIBRARY_STATE);
  });

  it("returns a fresh clone rather than mutating DEFAULT_LIBRARY_STATE", () => {
    const a = normalizeLibraryState(null);
    a.tbr.push("test-slug");
    expect(DEFAULT_LIBRARY_STATE.tbr).toEqual([]);
  });

  it("normalizes rev to 0 when missing, negative, non-integer, or wrong type", () => {
    expect(normalizeLibraryState({ rev: 5 }).rev).toBe(5);
    expect(normalizeLibraryState({ rev: 0 }).rev).toBe(0);
    expect(normalizeLibraryState({ rev: -1 }).rev).toBe(0);
    expect(normalizeLibraryState({ rev: 2.5 }).rev).toBe(0);
    expect(normalizeLibraryState({ rev: "3" }).rev).toBe(0);
    expect(normalizeLibraryState({ rev: Number.NaN }).rev).toBe(0);
  });

  it("deduplicates tbr, tastes arrays, and saved media snapshots by id", () => {
    const state = normalizeLibraryState({
      tbr: ["book-a", "book-b", "book-a", 123, null],
      musicTastes: {
        eras: ["Baroque", "Baroque", 42],
        instruments: ["Piano", "Piano"],
        moods: ["Solemn"],
        completed: true,
      },
      artTastes: {
        movements: ["Impressionism", "Impressionism"],
        mediums: ["Painting"],
        subjects: ["Landscape", "Landscape"],
        completed: false,
      },
      savedArt: [
        {
          id: "art-1",
          title: "Starry Night",
          creator: "Van Gogh",
          savedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "art-1",
          title: "Duplicate",
          creator: "Van Gogh",
          savedAt: "2026-01-02T00:00:00.000Z",
        },
        {
          id: "art-2",
          title: "Missing Creator",
          creator: "",
          savedAt: "2026-01-03T00:00:00.000Z",
        },
        {
          id: "",
          title: "No ID",
          creator: "Someone",
        },
      ],
    });

    expect(state.tbr).toEqual(["book-a", "book-b"]);
    expect(state.musicTastes).toEqual({
      eras: ["Baroque"],
      instruments: ["Piano"],
      moods: ["Solemn"],
      completed: true,
    });
    expect(state.artTastes).toEqual({
      movements: ["Impressionism"],
      mediums: ["Painting"],
      subjects: ["Landscape"],
      completed: false,
    });
    expect(state.savedArt).toHaveLength(2);
    expect(state.savedArt[0].title).toBe("Starry Night");
    expect(state.savedArt[1].creator).toBe("Unknown");
  });

  it("strips unsafe non-http(s) URLs from saved snapshots while keeping safe ones", () => {
    const state = normalizeLibraryState({
      savedAudio: [
        {
          id: "rec-1",
          title: "Nocturne",
          creator: "Chopin",
          thumbUrl: "javascript:alert(1)",
          sourceUrl: "data:text/html,<h1>x</h1>",
          savedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "rec-2",
          title: "Prelude",
          creator: "Bach",
          thumbUrl: "https://example.com/thumb.jpg",
          sourceUrl: "http://example.com/audio.mp3",
          savedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });

    expect(state.savedAudio[0].thumbUrl).toBeUndefined();
    expect(state.savedAudio[0].sourceUrl).toBeUndefined();
    expect(state.savedAudio[1].thumbUrl).toBe("https://example.com/thumb.jpg");
    expect(state.savedAudio[1].sourceUrl).toBe("http://example.com/audio.mp3");
  });

  it("filters malformed sent records, exhibits, and wingFolders", () => {
    const state = normalizeLibraryState({
      sent: {
        "valid-book": {
          sentAt: "2026-01-01T00:00:00.000Z",
          destinations: ["kindle", "drive", "invalid"],
          driveFileId: "file-123",
        },
        "bad-record": "not-an-object",
      },
      exhibits: {
        ex1: {
          name: "My Gallery",
          items: [
            {
              id: "art-1",
              title: "Work",
              creator: "Artist",
              thumbUrl: "ftp://bad.example/img.jpg",
              savedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        exEmpty: {
          name: "   ",
          items: [],
        },
      },
      wingFolders: {
        books: { id: "folder-1", name: "Books", isCustom: true },
        art: { id: "", name: "Art" },
        unknownWing: { id: "folder-2", name: "Other" },
      },
    });

    expect(state.sent).toEqual({
      "valid-book": {
        sentAt: "2026-01-01T00:00:00.000Z",
        destinations: ["kindle", "drive"],
        driveFileId: "file-123",
      },
    });
    expect(Object.keys(state.exhibits)).toEqual(["ex1"]);
    expect(state.exhibits.ex1.items[0].thumbUrl).toBeUndefined();
    expect(state.wingFolders).toEqual({
      books: { id: "folder-1", name: "Books", isCustom: true },
    });
  });
});

describe("PatchStateSchema", () => {
  it("accepts valid @kindle.com addresses and empty string, rejecting other domains", () => {
    expect(PatchStateSchema.safeParse({ kindleEmail: "" }).success).toBe(true);
    expect(
      PatchStateSchema.safeParse({ kindleEmail: "reader@kindle.com" }).success
    ).toBe(true);
    expect(
      PatchStateSchema.safeParse({ kindleEmail: "  Reader@KINDLE.COM  " })
        .success
    ).toBe(true);

    expect(
      PatchStateSchema.safeParse({ kindleEmail: "reader@gmail.com" }).success
    ).toBe(false);
    expect(
      PatchStateSchema.safeParse({ kindleEmail: "not-an-email@kindle.com " })
        .success
    ).toBe(true); // trimmed valid email
    expect(
      PatchStateSchema.safeParse({ kindleEmail: "bad email@kindle.com" })
        .success
    ).toBe(false);
  });

  it("enforces safe URLs and array size limits", () => {
    expect(
      PatchStateSchema.safeParse({
        savedMediaAction: {
          collection: "art",
          action: "add",
          id: "art-1",
          snapshot: {
            id: "art-1",
            title: "Painting",
            creator: "Artist",
            thumbUrl: "javascript:alert(1)",
          },
        },
      }).success
    ).toBe(false);

    expect(
      PatchStateSchema.safeParse({
        tastes: {
          broad: Array.from({ length: 11 }, (_, i) => `b${i}`),
          genres: [],
          moods: [],
        },
      }).success
    ).toBe(false);

    expect(
      PatchStateSchema.safeParse({
        driveFolderId: "folder/with/slash",
      }).success
    ).toBe(false);

    expect(
      PatchStateSchema.safeParse({
        driveFolderId: "abc_123-XYZ",
      }).success
    ).toBe(true);
  });
});

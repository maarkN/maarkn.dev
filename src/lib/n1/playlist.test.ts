import { describe, expect, it } from "vitest";
import { MAX_SONG, MAX_SONGS, PLAYLIST_KEY, readSongs, sameSong, saveSongs, spotifySearch, suggest } from "./playlist";

const memory = () => {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
};

describe("the Playlist's suggestions", () => {
  it("puts a song at the top of the list", () => {
    const first = suggest([], { title: " Get Lucky ", artist: "Daft Punk" });
    expect(first).toEqual({ ok: true, songs: [{ title: "Get Lucky", artist: "Daft Punk" }] });
    const second = suggest(first.ok ? first.songs : [], { title: "Thunderstruck", artist: "AC/DC" });
    expect(second.ok && second.songs.map((song) => song.title)).toEqual(["Thunderstruck", "Get Lucky"]);
  });

  it("refuses a song already there, written with other capitals, accents or spaces", () => {
    const songs = [{ title: "Ação", artist: "Ánimo Band" }];
    expect(suggest(songs, { title: "ACAO", artist: "animo  band" })).toEqual({ ok: false, duplicate: true });
    expect(sameSong({ title: "Ação", artist: "X" }, { title: "Acão", artist: "x" })).toBe(true);
    expect(suggest(songs, { title: "Ação", artist: "Outra" }).ok).toBe(true);
  });

  it("says which field is empty and adds nothing", () => {
    expect(suggest([], { title: " ", artist: "" })).toEqual({ ok: false, missing: ["title", "artist"] });
    expect(suggest([], { title: "Song", artist: "  " })).toEqual({ ok: false, missing: ["artist"] });
  });

  it("keeps a title or an artist to 65 characters, and the list to its most recent", () => {
    const long = "x".repeat(90);
    const result = suggest([], { title: long, artist: long });
    expect(result.ok && result.songs[0]!.title).toHaveLength(MAX_SONG);
    const many = Array.from({ length: MAX_SONGS }, (_, i) => ({ title: `t${i}`, artist: "a" }));
    const full = suggest(many, { title: "new", artist: "a" });
    expect(full.ok && full.songs).toHaveLength(MAX_SONGS);
  });

  it("searches the song on Spotify", () => {
    expect(spotifySearch({ title: "Ação", artist: "AC/DC" })).toBe("https://open.spotify.com/search/A%C3%A7%C3%A3o%20AC%2FDC");
  });

  it("keeps the list in this browser, and reads only songs back", () => {
    const storage = memory();
    saveSongs(storage, [{ title: "A", artist: "B" }]);
    expect(readSongs(storage)).toEqual([{ title: "A", artist: "B" }]);
    storage.setItem(PLAYLIST_KEY, JSON.stringify([{ title: "A" }, 3, null, { title: "C", artist: "D" }]));
    expect(readSongs(storage)).toEqual([{ title: "C", artist: "D" }]);
    storage.setItem(PLAYLIST_KEY, "{not json");
    expect(readSongs(storage)).toEqual([]);
  });

  it("works without storage, or with storage that refuses", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
    };
    expect(readSongs(blocked)).toEqual([]);
    expect(() => saveSongs(blocked, [{ title: "A", artist: "B" }])).not.toThrow();
    expect(readSongs(null)).toEqual([]);
  });
});

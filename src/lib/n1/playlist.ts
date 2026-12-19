/**
 * The Playlist's suggestions (spec site-home, "Playlist"), pure: they stay in
 * this browser only (`localStorage`), and when storage is blocked they last
 * while the page is open. The window is
 * src/components/n1/sections/career/playlist-window.tsx.
 */

export type Song = { title: string; artist: string };

/** The longest title or artist a suggestion takes. */
export const MAX_SONG = 65;

/** Where the suggestions are kept. */
export const PLAYLIST_KEY = "maarkn-playlist";

/** The most suggestions kept: the oldest go first. */
export const MAX_SONGS = 50;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** The same song, written with other capitals, accents or spaces. */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}|\s/gu, "")
    .toLowerCase();

export const sameSong = (a: Song, b: Song) => fold(a.title) === fold(b.title) && fold(a.artist) === fold(b.artist);

export type Suggestion =
  | { ok: true; songs: Song[] }
  | { ok: false; missing: ("title" | "artist")[] }
  | { ok: false; duplicate: true };

/** Puts the song at the top of the list, unless a field is empty or it is already there. */
export function suggest(songs: readonly Song[], input: Song): Suggestion {
  const song = { title: input.title.trim().slice(0, MAX_SONG), artist: input.artist.trim().slice(0, MAX_SONG) };
  const missing = (["title", "artist"] as const).filter((field) => !song[field]);
  if (missing.length > 0) return { ok: false, missing };
  if (songs.some((other) => sameSong(other, song))) return { ok: false, duplicate: true };
  return { ok: true, songs: [song, ...songs].slice(0, MAX_SONGS) };
}

/** The song searched on Spotify. */
export const spotifySearch = (song: Song) =>
  `https://open.spotify.com/search/${encodeURIComponent(`${song.title} ${song.artist}`)}`;

const isSong = (value: unknown): value is Song =>
  !!value &&
  typeof (value as Song).title === "string" &&
  typeof (value as Song).artist === "string" &&
  !!(value as Song).title.trim() &&
  !!(value as Song).artist.trim();

/** What this browser kept; nothing when storage is blocked or holds something else. */
export function readSongs(storage: StorageLike | null): Song[] {
  try {
    const list: unknown = JSON.parse(storage?.getItem(PLAYLIST_KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter(isSong)
      .map((song) => ({ title: song.title.slice(0, MAX_SONG), artist: song.artist.slice(0, MAX_SONG) }))
      .slice(0, MAX_SONGS);
  } catch {
    return [];
  }
}

/** Keeps the list, when the browser lets it. */
export function saveSongs(storage: StorageLike | null, songs: readonly Song[]) {
  try {
    storage?.setItem(PLAYLIST_KEY, JSON.stringify(songs));
  } catch {
    /* blocked or full: the list lasts while the page is open */
  }
}

export function playlistStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

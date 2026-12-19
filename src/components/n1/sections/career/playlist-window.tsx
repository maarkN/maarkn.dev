"use client";

import { useRef, useState, type FormEvent } from "react";
import { Dialog } from "@/components/n1/kit/dialog";
import { Field } from "@/components/n1/kit/field";
import { Icon } from "@/components/n1/kit/icon";
import { IconButton } from "@/components/n1/kit/button";
import { TRACKS, toggleSound, useSound, type Track } from "@/components/n1/sound/sound";
import { MAX_SONG, playlistStorage, readSongs, saveSongs, spotifySearch, suggest, type Song } from "@/lib/n1/playlist";
import type { N1Words } from "../types";
import styles from "./playlist.module.css";

/** The headphones, from the server (`N1_IMAGES.phones`): the manifest stays off the client. */
export type PlaylistArt = { avif: string; webp: string; src: string; width: number; height: number };

export type PlaylistWindowProps = {
  open: boolean;
  onClose: () => void;
  labels: N1Words["about"]["playlist"];
  closeLabel: string;
  art: PlaylistArt;
};

type Missing = Partial<Record<keyof Song, string>>;

/**
 * The Playlist (spec site-home, "Playlist"): the two soundtracks, played by
 * the same sound as the top's button (`toggleSound`: one at a time, and the
 * top shows it on), and a form to suggest a song. A suggestion goes to the
 * top of the list with a Spotify search, and stays in this browser only; when
 * storage is blocked it lasts while the page is open. A field left empty is
 * said and takes the focus; a song already there, with other capitals or
 * without accents, is refused.
 */
export function PlaylistWindow({ open, onClose, labels, closeLabel, art }: PlaylistWindowProps) {
  const sound = useSound();
  const [songs, setSongs] = useState<Song[]>(() => readSongs(playlistStorage()));
  const [missing, setMissing] = useState<Missing>({});
  const [status, setStatus] = useState(labels.note);
  const form = useRef<HTMLFormElement>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = { title: String(data.get("title") ?? ""), artist: String(data.get("artist") ?? "") };
    const result = suggest(songs, input);
    if (!result.ok && "missing" in result) {
      setMissing(
        Object.fromEntries(result.missing.map((field) => [field, field === "title" ? labels.missingSong : labels.missingArtist])),
      );
      setStatus(labels.note);
      form.current?.querySelector<HTMLInputElement>(`[name="${result.missing[0]}"]`)?.focus();
      return;
    }
    setMissing({});
    if (!result.ok) {
      setStatus(labels.duplicate);
      return;
    }
    setSongs(result.songs);
    saveSongs(playlistStorage(), result.songs);
    setStatus(labels.added);
    form.current?.reset();
    form.current?.querySelector<HTMLInputElement>('[name="title"]')?.focus();
  };

  const clear = (field: keyof Song) => {
    if (missing[field]) setMissing((before) => ({ ...before, [field]: undefined }));
  };

  // Opened again, the window starts over: only the list stays.
  const close = () => {
    setMissing({});
    setStatus(labels.note);
    onClose();
  };

  const trackName = (track: Track) => (track === 0 ? labels.electronic : labels.rock);

  return (
    <Dialog open={open} onClose={close} title={labels.title} closeLabel={closeLabel} className={styles.window}>
      <div className={styles.record}>
        <picture>
          <source type="image/avif" srcSet={art.avif} sizes="160px" />
          <source type="image/webp" srcSet={art.webp} sizes="160px" />
          <img src={art.src} alt="" width={art.width} height={art.height} decoding="async" />
        </picture>
        <p>{labels.lead}</p>
      </div>

      <div className={styles.mix} role="group" aria-label={labels.tracks}>
        {TRACKS.map((track) => {
          const mine = sound.track === track;
          const playing = mine && sound.status === "on";
          return (
            <button
              key={track}
              type="button"
              aria-pressed={playing}
              aria-busy={(mine && sound.status === "loading") || undefined}
              onClick={() => void toggleSound(track)}
            >
              <Icon name={playing ? "pause" : "play"} />
              {trackName(track)}
            </button>
          );
        })}
      </div>
      {sound.status === "unavailable" && (
        <p className={styles.noAudio} role="status">
          {labels.noAudio}
        </p>
      )}

      <form ref={form} className={styles.song} aria-label={labels.form} noValidate onSubmit={submit}>
        <Field
          label={labels.song}
          name="title"
          placeholder={labels.song}
          maxLength={MAX_SONG}
          autoComplete="off"
          required
          error={missing.title}
          onChange={() => clear("title")}
          className={styles.songField}
        />
        <Field
          label={labels.artist}
          name="artist"
          placeholder={labels.artist}
          maxLength={MAX_SONG}
          autoComplete="off"
          required
          error={missing.artist}
          onChange={() => clear("artist")}
          className={styles.songField}
        />
        <IconButton type="submit" icon="plus" label={labels.add} className={styles.add} />
      </form>
      <p className={`fine ${styles.status}`} role="status">
        {status}
      </p>

      {songs.length > 0 && (
        <ul className={styles.tracks} aria-label={labels.list}>
          {songs.map((song) => (
            <li key={`${song.title}\u0000${song.artist}`}>
              <a href={spotifySearch(song)} target="_blank" rel="noopener noreferrer">
                <span>
                  {song.title} · {song.artist}
                </span>
                <Icon name="ne" />
                <span className="sr-only"> ({labels.spotify})</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

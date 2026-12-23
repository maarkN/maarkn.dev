/**
 * The site's music, synthesised with Web Audio (no audio files): the two
 * tracks of the Playlist and the launch sweep, ported from the prototype's
 * radio. Downloaded on the first click that turns the sound on
 * (`import()` in ./sound.ts); the AudioContext comes from that click.
 */

export type Track = 0 | 1;

/** Beats per minute: the electronic track and the classic rock one. */
const BPM: Record<Track, number> = { 0: 116, 1: 106 };
const LOOKAHEAD = 0.16;
const TICK_MS = 70;
const LOUDNESS = 0.28;

export type Radio = {
  play: (track: Track) => void;
  stop: () => void;
  /** The launch: a rising tone, only while the music plays. */
  sweep: () => void;
};

export function createRadio(audio: AudioContext): Radio {
  const noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.24), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  let master: GainNode | null = null;
  let playing = false;
  let track: Track = 0;
  let nextBeat = 0;
  let beat = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  function tone(at: number, hz: number, duration: number, loud: number, type: OscillatorType = "sine", target = hz, cutoff = 2100) {
    if (!master) return;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const filter = audio.createBiquadFilter();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, at);
    oscillator.frequency.exponentialRampToValueAtTime(target, at + duration * 0.8);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(180, cutoff * 0.35), at + duration);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(loud, at + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(filter).connect(volume).connect(master);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.04);
  }

  function drums(at: number, hat: boolean) {
    if (!master) return;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const volume = audio.createGain();
    source.buffer = noise;
    filter.type = hat ? "highpass" : "bandpass";
    filter.frequency.value = hat ? 6100 : 1850;
    volume.gain.setValueAtTime(hat ? 0.045 : 0.13, at);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + (hat ? 0.06 : 0.18));
    source.connect(filter).connect(volume).connect(master);
    source.start(at);
    source.stop(at + 0.2);
  }

  function sequence() {
    if (!playing) return;
    if (nextBeat < audio.currentTime - 0.2) nextBeat = audio.currentTime + 0.03;
    while (nextBeat < audio.currentTime + LOOKAHEAD) {
      const at = nextBeat;
      const step = beat % 16;
      const bar = Math.floor(beat / 16) % 4;
      const base = (track ? [82.41, 98, 110, 73.42] : [55, 43.65, 65.41, 49])[bar];
      if (track ? [0, 3, 8, 10].includes(step) : step % 4 === 0) tone(at, 136, 0.26, 0.45, "sine", 34);
      if (step === 4 || step === 12) {
        drums(at, false);
        tone(at, 192, 0.14, 0.12, "triangle", 154);
      }
      if (step % 2 === 0) drums(at, true);
      if (!track) {
        if (step % 4 === 2) tone(at, base, 0.39, 0.24, "triangle");
        if (step % 2 === 1) tone(at, base * [4, 6, 8, 12, 8, 6, 9, 6][(step - 1) / 2], 0.37, 0.061, "triangle");
        if (!step) [2, 3, 4].forEach((n) => tone(at, base * n, 2.3, 0.046, "sine"));
      } else {
        if ([0, 3, 6, 8, 11, 14].includes(step)) {
          const hz = base * (step === 14 ? 1.12246 : 1);
          [1, 1.498, 2.005].forEach((n) => tone(at, hz * n, step % 8 ? 0.26 : 0.55, 0.088, "sawtooth", hz * n * 0.994, 1700));
          tone(at, hz * 0.5, 0.51, 0.27, "triangle");
        }
        if (bar === 3 && step % 2 === 0) tone(at, base * [8, 6, 5.34, 4, 6, 4, 3, 2][step / 2], 0.34, 0.07, "triangle");
      }
      beat++;
      nextBeat += 15 / BPM[track];
    }
  }

  /** Fades the current master out and lets it go. */
  function release(fade: number) {
    if (!master) return;
    const old = master;
    old.gain.setTargetAtTime(0, audio.currentTime, fade);
    setTimeout(() => old.disconnect(), 300);
    master = null;
  }

  return {
    play(next) {
      release(0.025);
      master = audio.createGain();
      master.gain.value = 0;
      master.connect(audio.destination);
      master.gain.setTargetAtTime(LOUDNESS, audio.currentTime, 0.1);
      track = next;
      beat = 0;
      nextBeat = audio.currentTime + 0.05;
      playing = true;
      clearInterval(timer);
      sequence();
      timer = setInterval(sequence, TICK_MS);
    },
    stop() {
      playing = false;
      clearInterval(timer);
      release(0.042);
    },
    sweep() {
      if (playing) tone(audio.currentTime, 130, 0.38, 0.08, "triangle", 620);
    },
  };
}

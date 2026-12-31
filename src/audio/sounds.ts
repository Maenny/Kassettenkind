/**
 * The recorded noises of player, cassettes and cases. Where there are several
 * takes, they are played in turn, so nothing sounds like a machine gun.
 */
export const FILES = import.meta.glob<string>('./sfx/*.flac', { eager: true, query: '?url', import: 'default' });

export const TAKES = {
  press: ['Button_1_Press_A', 'Button_1_Press_B', 'Button_1_Press_C'],
  stop: ['Stop_Button_A', 'Stop_Button_B', 'Stop_Button_C'], // the play button springs up as well
  tone: ['CrO2_Switch'],
  flip: ['AB_Switch'],
  lidOpen: ['Lid_open_A', 'Lid_open_B'],
  lidClose: ['Lid_Close_A', 'Lid_Close_B'],
  slideIn: ['Cassette_Slide_In_A', 'Cassette_Slide_In_B', 'Cassette_Slide_In_C'],
  slideOut: ['Cassette_Slide_Out_A', 'Cassette_Slide_Out_B', 'Cassette_Slide_Out_C'],
  caseOpen: ['Shell_open_A', 'Shell_open_B', 'Shell_open_C'],
  drop: ['Drop_Cassette_On_Table'],
};
export type Sound = keyof typeof TAKES;

/** One take is far quieter than the others of its kind. */
const LOUDER: Record<string, number> = { Cassette_Slide_Out_B: 3.4 };
const LEVEL = 0.8; // a little room for the music that plays at the same time

export interface How {
  /** Seconds until the loudest moment has to be heard, for example until a lid is shut. Without it the sound starts at once. */
  hitIn?: number;
  gain?: number;
  /** Changes speed and pitch, for many of the same kind. */
  rate?: number;
}

interface Take { buffer: AudioBuffer; begin: number; hit: number; gain: number }

/** Recordings begin with a moment of silence. A button must be heard right when it is pressed. */
export function measure(samples: Float32Array, sampleRate: number): { begin: number; hit: number } {
  let peak = 0, at = 0;
  samples.forEach((v, i) => { if (Math.abs(v) > peak) { peak = Math.abs(v); at = i; } });
  const first = Math.max(0, samples.findIndex((v) => Math.abs(v) > peak * 0.08));
  return { begin: Math.max(0, first / sampleRate - 0.004), hit: at / sampleRate };
}

/** When and from where a recording has to start, both in seconds. */
export function plan({ begin, hit }: { begin: number; hit: number }, { hitIn, rate = 1 }: How): { wait: number; from: number } {
  if (hitIn === undefined) return { wait: 0, from: begin };
  const early = hitIn - (hit - begin) / rate;
  return early >= 0 ? { wait: early, from: begin } : { wait: 0, from: Math.min(hit, begin - early * rate) };
}

const takes = new Map<string, Take>();
let loading: Promise<unknown> | null = null;

/** Gets everything ready before the first click, so that even the first button is heard. */
export function loadSounds() {
  const decoder = new OfflineAudioContext(1, 1, 44100); // allowed without a click
  const load = async (name: string) => {
    const answer = await fetch(FILES[`./sfx/${name}.flac`]);
    if (!answer.ok) throw new Error(`Status ${answer.status}`);
    const buffer = await decoder.decodeAudioData(await answer.arrayBuffer());
    takes.set(name, { buffer, ...measure(buffer.getChannelData(0), buffer.sampleRate), gain: LOUDER[name] ?? 1 });
  };
  loading ??= Promise.all(Object.values(TAKES).flat().map((name) => load(name).catch((e: unknown) => console.error(`Sound ${name}`, e))));
}

export class Sounds {
  enabled = true;
  private turn = new Map<Sound, number>();

  constructor(private ctx: AudioContext, private out: AudioNode) { loadSounds(); }

  play(sound: Sound, how: How = {}) {
    if (!this.enabled) return;
    if (this.ctx.state !== 'running') {
      // Just waking up. What comes too late is left out, or everything would be heard at once.
      const asked = performance.now();
      void this.ctx.resume().then(() => { if (performance.now() - asked < 500 && this.ctx.state === 'running') this.play(sound, how); });
      return;
    }
    const names = TAKES[sound], n = this.turn.get(sound) ?? 0;
    this.turn.set(sound, (n + 1) % names.length);
    const take = takes.get(names[n]);
    if (!take) return;
    const { wait, from } = plan(take, how), start = this.ctx.currentTime + wait;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: take.buffer, playbackRate: how.rate ?? 1 });
    const gain = new GainNode(this.ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(LEVEL * take.gain * (how.gain ?? 1), start + 0.002);
    source.connect(gain).connect(this.out);
    source.start(start, from);
  }
}

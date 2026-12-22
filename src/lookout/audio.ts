/* Tiny chiptune synth for the lookout. Silent until the player turns sound on. */
let context: AudioContext | undefined;
let enabled = false;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

export function beep(hz: number, duration = .13, type: OscillatorType = 'triangle', delay = 0, volume = .08) {
  if (!enabled || !window.AudioContext) return;
  context ??= new AudioContext();
  void context.resume();
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(.001, start + duration);
  osc.connect(gain).connect(context.destination);
  osc.start(start);
  osc.stop(start + duration);
}

/* [frequency, delay, duration, wave, volume] */
type Note = [number, number, number, OscillatorType, number];
const songs = {
  select: [[520, 0, .06, 'square', .04], [780, .05, .08, 'square', .04]],
  tick: [[880, 0, .03, 'square', .025]],
  start: [[392, 0, .1, 'square', .05], [523, .09, .1, 'square', .05], [659, .18, .1, 'square', .05], [784, .27, .32, 'square', .05]],
  quest: [[523, 0, .09, 'square', .045], [659, .07, .09, 'square', .045], [784, .14, .09, 'square', .045], [1047, .21, .22, 'square', .045]],
  levelUp: [[392, 0, .12, 'square', .05], [523, .12, .12, 'square', .05], [659, .24, .12, 'square', .05], [784, .36, .2, 'square', .05], [659, .56, .1, 'square', .05], [1047, .66, .45, 'square', .05]],
  collect: [[988, 0, .07, 'square', .04], [1319, .06, .18, 'square', .04]],
  wish: [[1319, 0, .12, 'sine', .07], [1760, .08, .12, 'sine', .06], [2093, .16, .3, 'sine', .05]],
  pet: [[196, 0, .14, 'triangle', .09], [185, .12, .14, 'triangle', .08], [890, .2, .12, 'triangle', .06]],
  portal: [[220, 0, .18, 'sawtooth', .03], [330, .1, .18, 'sawtooth', .03], [494, .2, .2, 'triangle', .07], [740, .3, .4, 'sine', .07]],
} satisfies Record<string, Note[]>;

export type Sound = keyof typeof songs;

export function sfx(name: Sound) {
  for (const [hz, delay, duration, type, volume] of songs[name] as Note[]) beep(hz, duration, type, delay, volume);
}

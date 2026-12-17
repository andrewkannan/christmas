export type MusicScene =
  | 'none'
  | 'christmas-bg'
  | 'gift-breaker'
  | 'ice-hockey'
  | 'santa-dash'
  | 'present-drop'
  | 'gift-tetris'
  | 'gift-slash'
  | 'candy-match'
  | 'victory';

interface StepTrack {
  bpm: number;
  /** MIDI note per 8th-note step (0 = rest). */
  melody: readonly number[];
  /** MIDI bass note per 8th-note step (0 = rest). */
  bass: readonly number[];
  /** Soft sleigh-bell shimmer pattern (1 = chime, 0 = silent). */
  sleigh?: readonly number[];
  leadWave: OscillatorType;
  leadGain: number;
  bassGain: number;
}

// MIDI helpers: C3=48, F3=53, G3=55, A3=57, C4=60, D4=62, E4=64, F4=65, G4=67, A4=69, B4=71,
// C5=72, C#5=73, D5=74, D#5=75, E5=76, F5=77, F#5=78, G5=79, A5=81, Bb5=82, B5=83, C6=84
const TRACKS: Record<Exclude<MusicScene, 'none'>, StepTrack> = {
  // Warm Christmas Music-Box Medley ("We Wish You a Merry Christmas" + "Deck the Halls")
  'christmas-bg': {
    bpm: 118,
    melody: [
      67, 0, 72, 0, 72, 74, 72, 71, 69, 0, 69, 0,
      69, 0, 74, 0, 74, 76, 74, 72, 71, 0, 67, 0,
      67, 0, 76, 0, 76, 77, 76, 74, 72, 0, 69, 0,
      67, 67, 69, 0, 74, 0, 71, 0, 72, 0, 0, 0,
      // Deck the Halls phrase
      79, 0, 77, 76, 74, 0, 72, 0, 74, 0, 76, 0, 72, 0, 0, 0,
      74, 76, 77, 74, 76, 0, 74, 72, 71, 0, 74, 0, 72, 0, 0, 0,
    ],
    bass: [
      48, 0, 55, 0, 48, 0, 53, 0, 53, 0, 57, 0,
      50, 0, 57, 0, 50, 0, 55, 0, 55, 0, 59, 0,
      52, 0, 59, 0, 52, 0, 57, 0, 57, 0, 53, 0,
      55, 0, 53, 0, 50, 0, 55, 0, 48, 0, 55, 0,
      48, 0, 55, 0, 50, 0, 55, 0, 52, 0, 55, 0, 48, 0, 55, 0,
      50, 0, 55, 0, 48, 0, 52, 0, 55, 0, 50, 0, 48, 0, 0, 0,
    ],
    sleigh: [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0],
    leadWave: 'triangle',
    leadGain: 0.042,
    bassGain: 0.032,
  },

  // Gift Breaker: High-Energy Festive Brick Breaker ("Carol of the Bells" arcade drive)
  'gift-breaker': {
    bpm: 152,
    melody: [
      79, 0, 78, 79, 76, 0, 79, 0, 78, 79, 76, 0,
      79, 0, 78, 79, 76, 0, 79, 0, 78, 79, 76, 0,
      83, 0, 81, 83, 79, 0, 83, 0, 81, 83, 79, 0,
      84, 83, 81, 79, 78, 76, 74, 76, 78, 0, 79, 0,
    ],
    bass: [
      52, 64, 52, 64, 52, 64, 50, 62, 50, 62, 50, 62,
      48, 60, 48, 60, 48, 60, 47, 59, 47, 59, 47, 59,
      52, 64, 55, 67, 52, 64, 50, 62, 54, 66, 50, 62,
      48, 60, 50, 62, 52, 64, 54, 66, 47, 59, 52, 0,
    ],
    sleigh: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    leadWave: 'triangle',
    leadGain: 0.048,
    bassGain: 0.038,
  },

  // Starlight Hockey: High-Energy Festive Stadium Organ & Sleigh Duel ("Carol of the Bells" arcade drive)
  'ice-hockey': {
    bpm: 152,
    melody: [
      79, 0, 78, 79, 76, 0, 79, 0, 78, 79, 76, 0,
      79, 0, 78, 79, 76, 0, 79, 0, 78, 79, 76, 0,
      83, 0, 81, 83, 79, 0, 83, 0, 81, 83, 79, 0,
      84, 83, 81, 79, 78, 76, 74, 76, 78, 0, 79, 0,
    ],
    bass: [
      52, 64, 52, 64, 52, 64, 50, 62, 50, 62, 50, 62,
      48, 60, 48, 60, 48, 60, 47, 59, 47, 59, 47, 59,
      52, 64, 55, 67, 52, 64, 50, 62, 54, 66, 50, 62,
      48, 60, 50, 62, 52, 64, 54, 66, 47, 59, 52, 0,
    ],
    sleigh: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    leadWave: 'triangle',
    leadGain: 0.048,
    bassGain: 0.038,
  },

  // Santa Dash: High-Energy "Jingle Bells" Arcade Sprint
  'santa-dash': {
    bpm: 158,
    melody: [
      76, 0, 76, 0, 76, 0, 0, 0,
      76, 0, 76, 0, 76, 0, 0, 0,
      76, 0, 79, 0, 72, 0, 74, 0,
      76, 0, 0, 0, 0, 0, 0, 0,
      77, 0, 77, 0, 77, 0, 77, 0,
      77, 0, 76, 0, 76, 0, 76, 76,
      76, 0, 74, 0, 74, 0, 76, 0,
      74, 0, 0, 0, 79, 0, 0, 0,
    ],
    bass: [
      48, 60, 55, 60, 48, 60, 55, 60,
      48, 60, 55, 60, 48, 60, 55, 60,
      48, 60, 55, 60, 53, 60, 55, 60,
      48, 60, 55, 60, 48, 60, 55, 60,
      53, 65, 60, 65, 53, 65, 60, 65,
      48, 60, 55, 60, 48, 60, 52, 60,
      50, 62, 57, 62, 50, 62, 54, 62,
      55, 67, 50, 62, 55, 0, 43, 0,
    ],
    sleigh: [1, 0, 1, 0, 1, 0, 1, 1],
    leadWave: 'triangle',
    leadGain: 0.048,
    bassGain: 0.036,
  },

  // Present Drop: Upbeat "Dance of the Sugar Plum Fairy" Tower-Stacker Groove
  'present-drop': {
    bpm: 142,
    melody: [
      0, 0, 79, 76, 79, 0, 78, 0,
      75, 0, 76, 0, 74, 74, 74, 0,
      73, 73, 73, 0, 72, 72, 72, 0,
      71, 76, 72, 79, 78, 0, 0, 0,
      0, 0, 81, 78, 81, 0, 79, 0,
      76, 0, 78, 0, 76, 79, 76, 0,
      74, 78, 74, 0, 72, 76, 72, 0,
      71, 74, 79, 78, 76, 0, 0, 0,
    ],
    bass: [
      52, 0, 59, 0, 52, 0, 59, 0,
      51, 0, 59, 0, 52, 0, 59, 0,
      49, 0, 57, 0, 48, 0, 57, 0,
      47, 0, 52, 0, 47, 0, 59, 0,
      52, 0, 60, 0, 52, 0, 59, 0,
      52, 0, 57, 0, 52, 0, 59, 0,
      50, 0, 57, 0, 48, 0, 54, 0,
      47, 0, 55, 0, 52, 0, 0, 0,
    ],
    sleigh: [1, 0, 1, 0, 1, 0, 0, 0],
    leadWave: 'triangle',
    leadGain: 0.052,
    bassGain: 0.035,
  },

  // Block Stack (Legacy): "Dance of the Sugar Plum Fairy" Festive Puzzle Groove
  'gift-tetris': {
    bpm: 138,
    melody: [
      0, 0, 79, 76, 79, 0, 78, 0,
      75, 0, 76, 0, 74, 74, 74, 0,
      73, 73, 73, 0, 72, 72, 72, 0,
      71, 76, 72, 79, 78, 0, 0, 0,
      0, 0, 81, 78, 81, 0, 79, 0,
      76, 0, 78, 0, 76, 79, 76, 0,
      74, 78, 74, 0, 72, 76, 72, 0,
      71, 74, 79, 78, 76, 0, 0, 0,
    ],
    bass: [
      52, 0, 59, 0, 52, 0, 59, 0,
      51, 0, 59, 0, 52, 0, 59, 0,
      49, 0, 57, 0, 48, 0, 57, 0,
      47, 0, 52, 0, 47, 0, 59, 0,
      52, 0, 60, 0, 52, 0, 59, 0,
      52, 0, 57, 0, 52, 0, 59, 0,
      50, 0, 57, 0, 48, 0, 54, 0,
      47, 0, 55, 0, 52, 0, 0, 0,
    ],
    sleigh: [1, 0, 0, 0, 1, 0, 0, 0],
    leadWave: 'sine',
    leadGain: 0.052,
    bassGain: 0.034,
  },

  // Berry Slash: Crisp Winter-Bell Ninja Action Rhythm
  'gift-slash': {
    bpm: 152,
    melody: [
      81, 76, 74, 72, 74, 76, 79, 76,
      81, 83, 84, 83, 79, 76, 74, 76,
      81, 76, 84, 81, 79, 76, 74, 72,
      74, 76, 79, 81, 83, 79, 81, 0,
    ],
    bass: [
      45, 45, 52, 0, 45, 45, 52, 0,
      48, 48, 55, 0, 50, 50, 52, 0,
      45, 45, 52, 0, 53, 53, 55, 0,
      50, 50, 52, 0, 45, 0, 45, 0,
    ],
    sleigh: [1, 0, 1, 1, 0, 1, 1, 0],
    leadWave: 'triangle',
    leadGain: 0.046,
    bassGain: 0.038,
  },

  // Candy Match: Bubbly Candy-Shop Celesta ("Deck the Halls" Remix)
  'candy-match': {
    bpm: 128,
    melody: [
      79, 0, 77, 76, 74, 0, 72, 0,
      74, 0, 76, 0, 72, 76, 79, 0,
      74, 76, 77, 74, 76, 0, 74, 72,
      71, 0, 74, 0, 72, 79, 84, 0,
      74, 0, 76, 77, 74, 0, 76, 77,
      79, 76, 81, 79, 78, 0, 79, 0,
      84, 0, 81, 79, 77, 0, 76, 0,
      74, 76, 77, 74, 72, 0, 0, 0,
    ],
    bass: [
      48, 0, 55, 0, 50, 0, 55, 0,
      52, 0, 55, 0, 48, 0, 55, 0,
      50, 0, 55, 0, 48, 0, 52, 0,
      55, 0, 50, 0, 48, 0, 55, 0,
      50, 0, 55, 0, 50, 0, 55, 0,
      52, 0, 57, 0, 50, 0, 55, 0,
      48, 0, 53, 0, 52, 0, 48, 0,
      50, 0, 55, 0, 48, 0, 0, 0,
    ],
    sleigh: [1, 0, 0, 1, 1, 0, 0, 1],
    leadWave: 'sine',
    leadGain: 0.05,
    bassGain: 0.034,
  },

  // Victory Stage: Triumphant "Joy to the World" Champion Chorus
  victory: {
    bpm: 126,
    melody: [
      84, 0, 83, 81, 79, 0, 0, 77,
      76, 0, 74, 0, 72, 0, 0, 79,
      81, 0, 0, 81, 83, 0, 0, 83,
      84, 0, 0, 84, 84, 83, 81, 79,
      79, 77, 76, 84, 84, 83, 81, 79,
      79, 77, 76, 76, 76, 76, 76, 77,
      79, 0, 0, 77, 76, 74, 74, 76,
      77, 0, 0, 76, 74, 72, 84, 0,
    ],
    bass: [
      48, 0, 55, 0, 48, 0, 53, 0,
      48, 0, 55, 0, 48, 0, 55, 0,
      53, 0, 57, 0, 55, 0, 59, 0,
      48, 0, 55, 0, 48, 0, 52, 0,
      53, 0, 48, 0, 53, 0, 48, 0,
      53, 0, 48, 0, 55, 0, 55, 0,
      48, 0, 55, 0, 50, 0, 55, 0,
      53, 0, 55, 0, 48, 0, 48, 0,
    ],
    sleigh: [1, 0, 1, 0, 1, 0, 1, 0],
    leadWave: 'triangle',
    leadGain: 0.048,
    bassGain: 0.036,
  },
};

const MUTE_STORAGE_KEY = 'xmas-arcade-muted';

function loadInitialMute(): boolean {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(MUTE_STORAGE_KEY) === '1';
    }
  } catch {
    // Ignore restricted storage
  }
  return false;
}

let audioCtx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = loadInitialMute();
let currentScene: MusicScene = 'none';
let stepIndex = 0;
let nextStepTime = 0;
let schedulerId: number | null = null;
let listenersBound = false;

function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function bindLifecycleListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  const unlockOnGesture = () => {
    if (muted || currentScene === 'none') return;
    const ctx = ensureAudioContext();
    if (ctx && schedulerId === null) {
      startScheduler();
    }
  };

  window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
  window.addEventListener('keydown', unlockOnGesture, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopScheduler();
      if (audioCtx && audioCtx.state === 'running') {
        void audioCtx.suspend().catch(() => {});
      }
    } else if (!muted && currentScene !== 'none') {
      const ctx = ensureAudioContext();
      if (ctx) {
        startScheduler();
      }
    }
  });
}

function ensureAudioContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
      audioCtx.addEventListener('statechange', () => {
        if (audioCtx?.state === 'running' && !muted && currentScene !== 'none' && schedulerId === null) {
          nextStepTime = audioCtx.currentTime + 0.04;
          startScheduler();
        }
      });
    }
    if (!musicBus && audioCtx) {
      musicBus = audioCtx.createGain();
      musicBus.gain.setValueAtTime(muted ? 0 : 0.9, audioCtx.currentTime);
      musicBus.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.06));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  noiseBuffer = buffer;
  return buffer;
}

function scheduleCelestaNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  when: number,
  duration: number,
  wave: OscillatorType,
  peakGain: number
): void {
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const env = ctx.createGain();
  const overtoneGain = ctx.createGain();

  osc.type = wave;
  osc.frequency.setValueAtTime(freq, when);

  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2, when);
  overtoneGain.gain.setValueAtTime(0.22, when);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(peakGain, when + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0008, when + duration);

  osc.connect(env);
  overtone.connect(overtoneGain);
  overtoneGain.connect(env);
  env.connect(dest);

  osc.start(when);
  overtone.start(when);
  osc.stop(when + duration + 0.02);
  overtone.stop(when + duration + 0.02);
}

function scheduleBassNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  when: number,
  duration: number,
  peakGain: number
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, when);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(peakGain, when + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0008, when + duration);

  osc.connect(env);
  env.connect(dest);
  osc.start(when);
  osc.stop(when + duration + 0.02);
}

function scheduleSleighShimmer(ctx: AudioContext, dest: AudioNode, when: number): void {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(5600, when);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.011, when);
  env.gain.exponentialRampToValueAtTime(0.0005, when + 0.05);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);
  src.start(when);
  src.stop(when + 0.055);
}

let lastObservedAudioTime = -1;
let stationaryAudioTicks = 0;

function scheduleNextTick(delayMs: number): void {
  if (typeof window === 'undefined' || muted || currentScene === 'none') return;
  if (schedulerId !== null) {
    window.clearTimeout(schedulerId);
  }
  schedulerId = window.setTimeout(() => {
    schedulerId = null;
    tickScheduler();
  }, delayMs);
}

function tickScheduler(): void {
  if (muted || currentScene === 'none' || !audioCtx || !musicBus) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (audioCtx.state !== 'running') {
    // Wait for statechange / user gesture rather than polling while suspended
    return;
  }

  const nowAudio = audioCtx.currentTime;
  if (nowAudio === lastObservedAudioTime) {
    stationaryAudioTicks += 1;
  } else {
    lastObservedAudioTime = nowAudio;
    stationaryAudioTicks = 0;
  }

  const track = TRACKS[currentScene];
  const stepDur = 60 / track.bpm / 2; // 8th-note step in seconds
  const horizon = nowAudio + 0.55;

  if (nextStepTime < nowAudio) {
    nextStepTime = nowAudio + 0.03;
  }

  let scheduledCount = 0;
  while (nextStepTime < horizon && scheduledCount < 10) {
    const mNote = track.melody[stepIndex % track.melody.length];
    const bNote = track.bass[stepIndex % track.bass.length];
    const sHit = track.sleigh ? track.sleigh[stepIndex % track.sleigh.length] : 0;

    if (mNote > 0) {
      let holdSteps = 1;
      while (
        holdSteps < 3 &&
        track.melody[(stepIndex + holdSteps) % track.melody.length] === 0
      ) {
        holdSteps += 1;
      }
      scheduleCelestaNote(
        audioCtx,
        musicBus,
        midiToFreq(mNote),
        nextStepTime,
        stepDur * holdSteps * 0.92,
        track.leadWave,
        track.leadGain
      );
    }

    if (bNote > 0) {
      scheduleBassNote(
        audioCtx,
        musicBus,
        midiToFreq(bNote),
        nextStepTime,
        stepDur * 1.5,
        track.bassGain
      );
    }

    if (sHit > 0) {
      scheduleSleighShimmer(audioCtx, musicBus, nextStepTime);
    }

    nextStepTime += stepDur;
    stepIndex += 1;
    scheduledCount += 1;
  }

  // Standard 220ms lookahead cadence when hardware audio clock is moving; gentle backoff if stalled
  scheduleNextTick(stationaryAudioTicks >= 2 ? 2000 : 220);
}

function startScheduler(): void {
  if (typeof window === 'undefined' || muted || currentScene === 'none') return;
  if (schedulerId !== null) return;
  if (!audioCtx || audioCtx.state !== 'running') return;
  lastObservedAudioTime = -1;
  stationaryAudioTicks = 0;
  if (nextStepTime < audioCtx.currentTime) {
    nextStepTime = audioCtx.currentTime + 0.05;
  }
  tickScheduler();
}

function stopScheduler(): void {
  if (schedulerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(schedulerId);
    schedulerId = null;
  }
}

export function isSoundMuted(): boolean {
  return muted;
}

export function getMusicScene(): MusicScene {
  return currentScene;
}

export function setMusicScene(scene: MusicScene): void {
  bindLifecycleListeners();
  if (currentScene === scene) {
    if (!muted && scene !== 'none' && schedulerId === null) {
      const ctx = ensureAudioContext();
      if (ctx && ctx.state === 'running') startScheduler();
    }
    return;
  }

  currentScene = scene;
  stepIndex = 0;
  stopScheduler();

  if (scene === 'none' || muted) {
    return;
  }

  const ctx = ensureAudioContext();
  if (ctx) {
    nextStepTime = ctx.currentTime + 0.06;
    if (ctx.state === 'running') {
      startScheduler();
    }
  }
}

export function toggleSoundMuted(): boolean {
  muted = !muted;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    }
  } catch {
    // Ignore storage errors
  }

  if (muted) {
    stopScheduler();
    if (audioCtx && musicBus) {
      const now = audioCtx.currentTime;
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setValueAtTime(0, now);
    }
  } else {
    const ctx = ensureAudioContext();
    if (ctx && musicBus) {
      const now = ctx.currentTime;
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setValueAtTime(0.9, now);
    }
    if (currentScene !== 'none') {
      startScheduler();
      playArcadeTone('tap');
    }
  }

  return muted;
}

export function triggerHaptic(pattern: number | number[] = 18): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported devices
  }
}

export function playArcadeTone(kind: 'pickup' | 'star' | 'hit' | 'tap' | 'win' | 'fanfare'): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playNote = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.095
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(volume, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration);
  };

  switch (kind) {
    case 'pickup':
      playNote(587.33, 0, 0.09);
      playNote(880, 0.06, 0.11);
      break;
    case 'star':
      playNote(523.25, 0, 0.08);
      playNote(659.25, 0.06, 0.08);
      playNote(783.99, 0.12, 0.08);
      playNote(1046.5, 0.18, 0.18);
      break;
    case 'hit':
      playNote(190, 0, 0.14, 'sawtooth', 0.08);
      break;
    case 'tap':
      playNote(660, 0, 0.05, 'triangle', 0.075);
      break;
    case 'win':
      playNote(523.25, 0, 0.11);
      playNote(659.25, 0.1, 0.11);
      playNote(783.99, 0.2, 0.11);
      playNote(1046.5, 0.3, 0.28);
      break;
    case 'fanfare':
      playNote(523.25, 0, 0.11, 'triangle', 0.11);
      playNote(659.25, 0.09, 0.11, 'triangle', 0.11);
      playNote(783.99, 0.18, 0.13, 'triangle', 0.12);
      playNote(1046.5, 0.28, 0.48, 'triangle', 0.12);
      playNote(1318.5, 0.34, 0.44, 'sine', 0.08);
      playNote(1567.98, 0.4, 0.52, 'sine', 0.08);
      break;
  }
}

let cathedralReverbBuffer: AudioBuffer | null = null;
let softAirNoiseBuffer: AudioBuffer | null = null;

/**
 * Builds a lush 2.8-second true-stereo Cathedral / Concert Hall impulse response
 * for a Web Audio ConvolverNode so cinematic chords sound like a real orchestral score.
 */
function getCathedralReverbBuffer(ctx: AudioContext): AudioBuffer {
  if (cathedralReverbBuffer && cathedralReverbBuffer.sampleRate === ctx.sampleRate) {
    return cathedralReverbBuffer;
  }
  const durationSec = 2.8;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      // Smooth pre-delay build-up (0 -> 45ms) + natural exponential hall decay
      const preEnv = Math.min(1, t / 0.045);
      const decay = Math.exp(-t * 2.15);
      const white = Math.random() * 2 - 1;
      // Warm one-pole low-pass damping so the hall tail is velvety, never harsh
      lp = lp * 0.78 + white * 0.22;
      data[i] = lp * preEnv * decay * 0.45;
    }
  }
  cathedralReverbBuffer = buffer;
  return buffer;
}

/**
 * Builds a 2.2-second smooth pink-ish noise buffer for warm cinematic air swells.
 */
function getSoftAirNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (softAirNoiseBuffer && softAirNoiseBuffer.sampleRate === ctx.sampleRate) {
    return softAirNoiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 2.2));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2) * 0.35;
  }
  softAirNoiseBuffer = buffer;
  return buffer;
}

/**
 * Schedules a warm, felted Concert Grand Piano / Harp note with natural harmonic decay.
 */
function scheduleWarmPianoNote(
  ctx: AudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  freq: number,
  when: number,
  duration: number,
  peakGain: number
): void {
  const fund = ctx.createOscillator();
  const harm2 = ctx.createOscillator();
  const harm3 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const harm2Gain = ctx.createGain();
  const harm3Gain = ctx.createGain();

  fund.type = 'sine';
  fund.frequency.setValueAtTime(freq, when);

  harm2.type = 'sine';
  harm2.frequency.setValueAtTime(freq * 2, when);
  harm2Gain.gain.setValueAtTime(0.24, when);
  harm2Gain.gain.exponentialRampToValueAtTime(0.01, when + duration * 0.65);

  harm3.type = 'sine';
  harm3.frequency.setValueAtTime(freq * 3, when);
  harm3Gain.gain.setValueAtTime(0.07, when);
  harm3Gain.gain.exponentialRampToValueAtTime(0.005, when + duration * 0.45);

  // Felted hammer warmth filter
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(2800, freq * 3.8), when);
  filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.3), when + duration);

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(peakGain, when + 0.024);
  env.gain.exponentialRampToValueAtTime(0.0004, when + duration);

  fund.connect(filter);
  harm2.connect(harm2Gain);
  harm2Gain.connect(filter);
  harm3.connect(harm3Gain);
  harm3Gain.connect(filter);
  filter.connect(env);
  env.connect(dryDest);
  env.connect(wetDest);

  fund.start(when);
  harm2.start(when);
  harm3.start(when);
  fund.stop(when + duration + 0.05);
  harm2.stop(when + duration + 0.05);
  harm3.stop(when + duration + 0.05);
}

/**
 * Schedules one lush orchestral string / cathedral choir pad voice (triple-detuned warm ensemble).
 */
function scheduleSymphonyStringVoice(
  ctx: AudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  freq: number,
  when: number,
  attackSec: number,
  holdSec: number,
  releaseSec: number,
  peakGain: number
): void {
  const totalDur = attackSec + holdSec + releaseSec;
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  // Silk string low-pass filter that swells gently open and closes warmly
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.7, when);
  filter.frequency.setValueAtTime(Math.min(520, freq * 1.6), when);
  filter.frequency.exponentialRampToValueAtTime(
    Math.min(1850, freq * 3.6),
    when + attackSec + holdSec * 0.4
  );
  filter.frequency.exponentialRampToValueAtTime(
    Math.min(680, freq * 1.8),
    when + totalDur
  );

  env.gain.setValueAtTime(0.0001, when);
  env.gain.linearRampToValueAtTime(peakGain, when + attackSec);
  env.gain.setValueAtTime(peakGain * 0.92, when + attackSec + holdSec);
  env.gain.exponentialRampToValueAtTime(0.0003, when + totalDur);

  const detunes = [-8, 0, 8];
  for (const cents of detunes) {
    const osc = ctx.createOscillator();
    osc.type = cents === 0 ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);
    osc.detune.setValueAtTime(cents, when);
    osc.connect(filter);
    osc.start(when);
    osc.stop(when + totalDur + 0.05);
  }

  filter.connect(env);
  env.connect(dryDest);
  env.connect(wetDest);
}

/**
 * Synthesizes a true cinema-grade Christmas Orchestral Reveal sound effect (zero game beeps):
 * - Routed through a 2.8-second True-Stereo Cathedral Convolution Reverb (`ConvolverNode`).
 * - Layer 1: Deep cinematic sub-bass bloom (D1 / D2 warm sine swell) + soft velvet air whoosh as the light opens.
 * - Layer 2: Lush 8-voice Symphony Strings & Cathedral Choir Pad in D-Major Add9 (`D2, A2, D3, F#3, A3, D4, E4, F#4`).
 * - Layer 3: Warm Felted Concert Grand Piano motif ringing gently in the cathedral hall.
 */
export function playPalaceDoorSound(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.62, now);
  dryBus.connect(ctx.destination);

  const convolver = ctx.createConvolver();
  convolver.buffer = getCathedralReverbBuffer(ctx);
  const wetBus = ctx.createGain();
  wetBus.gain.setValueAtTime(0.85, now);
  convolver.connect(wetBus);
  wetBus.connect(ctx.destination);

  // ---------------------------------------------------------------------------
  // 1. Warm Cinematic Sub-Bass Bloom & Velvet Air Swell (0.00s - 2.40s)
  // ---------------------------------------------------------------------------
  const subOsc = ctx.createOscillator();
  const subGain = ctx.createGain();
  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(73.42, now); // D2
  subOsc.frequency.exponentialRampToValueAtTime(55.0, now + 2.2);
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.linearRampToValueAtTime(0.14, now + 0.38);
  subGain.gain.exponentialRampToValueAtTime(0.0004, now + 2.35);
  subOsc.connect(subGain);
  subGain.connect(dryBus);
  subOsc.start(now);
  subOsc.stop(now + 2.4);

  // Velvet air light-bloom whoosh
  const airSrc = ctx.createBufferSource();
  airSrc.buffer = getSoftAirNoiseBuffer(ctx);
  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'bandpass';
  airFilter.Q.setValueAtTime(0.9, now);
  airFilter.frequency.setValueAtTime(220, now);
  airFilter.frequency.exponentialRampToValueAtTime(880, now + 0.95);
  airFilter.frequency.exponentialRampToValueAtTime(280, now + 2.1);
  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(0.0001, now);
  airGain.gain.linearRampToValueAtTime(0.055, now + 0.65);
  airGain.gain.exponentialRampToValueAtTime(0.0003, now + 2.15);
  airSrc.connect(airFilter);
  airFilter.connect(airGain);
  airGain.connect(dryBus);
  airGain.connect(convolver);
  airSrc.start(now);
  airSrc.stop(now + 2.2);

  // ---------------------------------------------------------------------------
  // 2. Lush Symphony Strings & Cathedral Choir Swell in D-Major Add9 (0.05s - 3.3s)
  // ---------------------------------------------------------------------------
  const stringVoices: ReadonlyArray<{ freq: number; gain: number; delay: number }> = [
    { freq: 73.42, gain: 0.032, delay: 0.04 }, // D2 Cello/Contrabass
    { freq: 110.0, gain: 0.028, delay: 0.06 }, // A2 Cello
    { freq: 146.83, gain: 0.028, delay: 0.08 }, // D3 Viola
    { freq: 185.0, gain: 0.025, delay: 0.10 }, // F#3 Viola
    { freq: 220.0, gain: 0.025, delay: 0.12 }, // A3 Violin II
    { freq: 293.66, gain: 0.026, delay: 0.15 }, // D4 Violin I
    { freq: 329.63, gain: 0.020, delay: 0.18 }, // E4 Lush Add9 Color
    { freq: 369.99, gain: 0.024, delay: 0.22 }, // F#4 High Strings
    { freq: 440.0, gain: 0.022, delay: 0.26 }, // A4 Shimmer Strings
  ];

  for (const v of stringVoices) {
    scheduleSymphonyStringVoice(
      ctx,
      dryBus,
      convolver,
      v.freq,
      now + v.delay,
      0.68, // slow cinematic swell attack
      0.85, // lush sustain while white light blooms
      1.45, // long cathedral decay
      v.gain
    );
  }

  // ---------------------------------------------------------------------------
  // 3. Warm Felted Concert Grand Piano Motif in the Cathedral Hall
  // ---------------------------------------------------------------------------
  const pianoMotif: ReadonlyArray<{ freq: number; offset: number; dur: number; gain: number }> = [
    { freq: 293.66, offset: 0.12, dur: 1.9, gain: 0.048 }, // D4
    { freq: 440.0, offset: 0.36, dur: 1.85, gain: 0.046 }, // A4
    { freq: 587.33, offset: 0.64, dur: 1.95, gain: 0.052 }, // D5
    { freq: 659.25, offset: 0.94, dur: 1.95, gain: 0.048 }, // E5
    { freq: 739.99, offset: 1.26, dur: 2.3, gain: 0.055 }, // F#5 (warm resolution)
    { freq: 1174.66, offset: 1.56, dur: 2.2, gain: 0.032 }, // D6 soft upper harmonic bloom
  ];

  for (const note of pianoMotif) {
    scheduleWarmPianoNote(ctx, dryBus, convolver, note.freq, now + note.offset, note.dur, note.gain);
  }
}

/**
 * Warm, peaceful cinematic orchestral & concert piano chord played when a guest
 * completes their seat reservation on `/register` (replacing arcade game fanfare).
 */
export function playCinematicConfirmationSound(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.55, now);
  dryBus.connect(ctx.destination);

  const convolver = ctx.createConvolver();
  convolver.buffer = getCathedralReverbBuffer(ctx);
  const wetBus = ctx.createGain();
  wetBus.gain.setValueAtTime(0.8, now);
  convolver.connect(wetBus);
  wetBus.connect(ctx.destination);

  // Warm D-Major Cathedral Pad
  for (const [freq, gain] of [
    [146.83, 0.024], // D3
    [220.0, 0.022], // A3
    [293.66, 0.024], // D4
    [369.99, 0.022], // F#4
  ] as const) {
    scheduleSymphonyStringVoice(ctx, dryBus, convolver, freq, now, 0.42, 0.55, 1.35, gain);
  }

  // Gentle 3-note Felted Concert Piano blessing cadence
  scheduleWarmPianoNote(ctx, dryBus, convolver, 440.0, now + 0.04, 1.5, 0.045); // A4
  scheduleWarmPianoNote(ctx, dryBus, convolver, 587.33, now + 0.22, 1.6, 0.048); // D5
  scheduleWarmPianoNote(ctx, dryBus, convolver, 739.99, now + 0.42, 2.0, 0.052); // F#5
}

/**
 * Whisper-soft felted concert piano harmonic touch for `/register` seat adjustments
 * (never a retro arcade beep).
 */
export function playCinematicSoftTouch(rising = true): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.45, now);
  dryBus.connect(ctx.destination);

  const convolver = ctx.createConvolver();
  convolver.buffer = getCathedralReverbBuffer(ctx);
  const wetBus = ctx.createGain();
  wetBus.gain.setValueAtTime(0.65, now);
  convolver.connect(wetBus);
  wetBus.connect(ctx.destination);

  const freq = rising ? 587.33 : 440.0; // D5 or A4 soft felted piano harmonic
  scheduleWarmPianoNote(ctx, dryBus, convolver, freq, now, 0.85, 0.036);
}

/**
 * Cinematic Royal Christmas Express Train boarding sound:
 * - Warm multi-chime orchestral steam locomotive whistle chord (D Major 6th)
 * - Accelerating velvet steam puffs
 * - Sweeping cathedral strings & felted grand piano arrival cadence
 */
export function playChristmasTrainSound(): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const dryBus = ctx.createGain();
  dryBus.gain.setValueAtTime(0.65, now);
  dryBus.connect(ctx.destination);

  const convolver = ctx.createConvolver();
  convolver.buffer = getCathedralReverbBuffer(ctx);
  const wetBus = ctx.createGain();
  wetBus.gain.setValueAtTime(0.88, now);
  convolver.connect(wetBus);
  wetBus.connect(ctx.destination);

  // 1. Warm 3-chime steam whistle chord ("Whooo — Whoooo!")
  const whistleFreqs = [293.66, 369.99, 440.0, 493.88]; // D4, F#4, A4, B4
  const scheduleWhistleBlast = (startOffset: number, holdSec: number, peakGain: number) => {
    for (const freq of whistleFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t0 = now + startOffset;
      osc.frequency.setValueAtTime(freq * 0.985, t0);
      osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.08);
      osc.frequency.setValueAtTime(freq, t0 + holdSec);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.99, t0 + holdSec + 0.35);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1350, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.07);
      gain.gain.setValueAtTime(peakGain * 0.9, t0 + holdSec);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + holdSec + 0.45);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dryBus);
      gain.connect(convolver);

      osc.start(t0);
      osc.stop(t0 + holdSec + 0.5);
    }
  };

  scheduleWhistleBlast(0.02, 0.34, 0.036);
  scheduleWhistleBlast(0.46, 0.68, 0.042);

  // 2. Gentle accelerating steam chugs (filtered noise puffs)
  const chugOffsets = [0.05, 0.32, 0.55, 0.74, 0.9, 1.04, 1.16, 1.27];
  chugOffsets.forEach((offset, idx) => {
    const dur = Math.max(0.08, 0.16 - idx * 0.01);
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.sin((i / bufLen) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(380 + idx * 45, now + offset);
    filter.Q.setValueAtTime(1.8, now + offset);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.032, now + offset);

    src.connect(filter);
    filter.connect(g);
    g.connect(dryBus);
    g.connect(convolver);
    src.start(now + offset);
  });

  // 3. Sweeping Cathedral Strings & Grand Piano Boarding Fanfare
  for (const [freq, gain] of [
    [146.83, 0.03], // D3
    [220.0, 0.028], // A3
    [293.66, 0.03], // D4
    [369.99, 0.028], // F#4
    [587.33, 0.026], // D5
  ] as const) {
    scheduleSymphonyStringVoice(ctx, dryBus, convolver, freq, now + 0.5, 0.55, 0.9, 1.5, gain);
  }

  const pianoNotes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
  pianoNotes.forEach((freq, i) => {
    scheduleWarmPianoNote(ctx, dryBus, convolver, freq, now + 0.65 + i * 0.14, 1.8, 0.048);
  });
}



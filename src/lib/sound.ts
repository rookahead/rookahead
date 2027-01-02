// Board sounds, synthesised with the Web Audio API, but for the Brilliant landing (a file of CC0 recordings, see `slam`)
// and a move's own sound (see `MOVE`).
// Every sound is built from two parts: a "tap" (a wooden piece meeting the board) and
// a "chime" (a soft bell, for the moments that deserve a little ceremony).
import slamFile from '../assets/legendary.wav'

export type SoundKind = 'move' | 'premove' | 'capture' | 'castle' | 'check' | 'promote' | 'end' | 'success' | 'fail' | 'lowtime' | 'start' | 'gameover'

/** The sound for a move, read off its SAN. A check outranks everything else it might also be. */
export function moveSoundKind(san: string): SoundKind {
  if (/[+#]/.test(san)) return 'check'
  if (san.includes('=')) return 'promote'
  if (san.startsWith('O-O')) return 'castle'
  if (san.includes('x')) return 'capture'
  return 'move'
}

/** A position on the board, with the position before it (to tell a real step from a lookalike). */
export interface Step {
  id: string
  parentId: string | null
  fen: string
  san?: string
  parentFen?: string
}

/**
 * The move to hear when the board goes from `prev` to `next`: one step forward plays the
 * move just made, one step back replays the move taken back. Jumps are silent.
 */
export function stepSound(prev: Step, next: Step): { san: string; forward: boolean } | null {
  // Ids come from the move path, so a newly loaded game can reuse them: check the positions too.
  if (next.parentId === prev.id && next.parentFen === prev.fen && next.san) return { san: next.san, forward: true }
  if (prev.parentId === next.id && prev.parentFen === next.fen && prev.san) return { san: prev.san, forward: false }
  return null
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null
/** Strikes by length in milliseconds: a shorter contact is a harder, brighter hit. */
const pulses = new Map<number, AudioBuffer>()
/** The last move's sound, faded out when the next one starts. */
let voice: GainNode | null = null

/** How long a cut-off sound takes to fade: quick enough not to smear into the next move, slow enough not to click. */
const CUT_S = 0.012

function audio() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    // Half a second of white noise, for the grain of each strike.
    noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  // Browsers start the context suspended until a user gesture; moves always follow one.
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, master: master!, noise: noise! }
}

/** The strike itself: a bump `ms` long, the same every time, so taps sound alike. */
function pulse(ctx: AudioContext, ms: number) {
  let buffer = pulses.get(ms)
  if (!buffer) {
    const width = Math.max(2, Math.round((ctx.sampleRate * ms) / 1000))
    buffer = ctx.createBuffer(1, width, ctx.sampleRate)
    const bump = buffer.getChannelData(0)
    for (let i = 0; i < width; i++) bump[i] = Math.sin((Math.PI * i) / width)
    pulses.set(ms, buffer)
  }
  return buffer
}

/** A gain envelope: near-silent, a fast attack to `peak`, then an exponential decay. */
function envelope(ctx: AudioContext, t: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  return g
}

interface TapOptions {
  /** Loudness. */
  gain?: number
  /** Pitch of the wood: above 1 is a smaller, harder piece. */
  pitch?: number
  /** Weight of the upper resonance and the contact click: above 1 is a sharper hit. */
  bright?: number
  /** How long the wood rings: above 1 is longer. */
  ring?: number
  /** Length of the contact in ms: shorter is harder, and reaches higher resonances. */
  contact?: number
}

/**
 * The resonances of a piece meeting the board, as [frequency Hz, Q, level]. A wooden "tok" lives
 * between 400 Hz and 2 kHz, which is also where ears and small speakers are most sensitive. Q sets
 * how long each rings: about Q / (π·f) seconds, a few milliseconds here.
 */
const WOOD: [number, number, number][] = [
  [510, 9, 1],
  [1030, 12, 1.5],
]
/** The contact itself: a broad click above the wood. */
const CLICK: [number, number, number] = [2600, 1.2, 0.05]
/** A little weight underneath, so it doesn't sound like plastic. */
const THUD: [number, number, number] = [230, 4, 0.9]
/** Brings a move's peak to about -3 dB at full volume, a little louder on small speakers than Chess.com's move sound. */
const LOUDNESS = 0.36

/** A piece landing: a short strike ringing through the resonances of a block of wood. */
function tap(out: AudioNode, t: number, { gain = 1, pitch = 1, bright = 1, ring = 1, contact = 1 }: TapOptions = {}) {
  const { ctx, noise } = audio()
  // A touch of variety: no two pieces land exactly alike.
  const tune = pitch * (1 + (Math.random() - 0.5) * 0.04)
  const strike = ctx.createGain()
  const bump = ctx.createBufferSource()
  bump.buffer = pulse(ctx, contact)
  // A shorter strike carries less energy: make up for it.
  strike.gain.value = 1 / contact
  bump.connect(strike)
  bump.start(t)
  const grain = ctx.createBufferSource()
  grain.buffer = noise
  grain.connect(envelope(ctx, t, 0.15, 0.0005, 0.003)).connect(strike)
  grain.start(t, Math.random() * 0.4)
  grain.stop(t + 0.01)
  const modes: [number, number, number][] = [
    [WOOD[0][0] * tune, WOOD[0][1] * ring, WOOD[0][2]],
    [WOOD[1][0] * tune, WOOD[1][1] * ring, WOOD[1][2] * bright],
    [CLICK[0], CLICK[1], CLICK[2] * bright],
    [THUD[0] * tune, THUD[1], THUD[2]],
  ]
  for (const [freq, q, level] of modes) {
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = freq
    band.Q.value = q
    const g = ctx.createGain()
    // A narrower band passes less of the strike: scale by Q to keep each mode at its level.
    g.gain.value = level * gain * q * LOUDNESS
    strike.connect(band).connect(g).connect(out)
  }
}

/**
 * A move's own sound: 16-bit mono samples at 24 kHz, in base64. Its licence lets it play here but not be passed on, so it
 * isn't in this repository: the site's build gets it from its settings. Without it a move is a wooden tap.
 */
const MOVE: string | undefined = import.meta.env.VITE_MOVE_SOUND
const MOVE_RATE = 24000
/** Fills the room that the Normal volume leaves. */
const MOVE_GAIN = 1.2
let recorded: AudioBuffer | null = null

/** A piece landing on a quiet move, always the same. */
function land(out: AudioNode, t: number, volume: number) {
  if (!MOVE) return tap(out, t)
  const { ctx } = audio()
  if (!recorded) {
    const samples = new Int16Array(Uint8Array.from(atob(MOVE), (c) => c.charCodeAt(0)).buffer)
    recorded = ctx.createBuffer(1, samples.length, MOVE_RATE)
    recorded.getChannelData(0).set(Float32Array.from(samples, (v) => v / 32768))
  }
  const source = ctx.createBufferSource()
  source.buffer = recorded
  const g = ctx.createGain()
  // Loud has no room left: any more would distort.
  g.gain.value = Math.min(MOVE_GAIN, 1 / volume)
  source.connect(g).connect(out)
  source.start(t)
}

/** A soft bell: a sine with a quieter octave above it. */
function chime(out: AudioNode, t: number, freq: number, gain = 0.14, decay = 0.45) {
  const { ctx } = audio()
  for (const [mult, level] of [
    [1, 1],
    [2, 0.25],
  ]) {
    const osc = ctx.createOscillator()
    osc.frequency.value = freq * mult
    osc.connect(envelope(ctx, t, gain * level, 0.006, decay)).connect(out)
    osc.start(t)
    osc.stop(t + decay + 0.05)
  }
}

/**
 * A muffled metal strike, like two blades meeting: a low note with a slightly sour metal partial above it, all of
 * it rolled off above ~1.5 kHz, and a short thump of weight underneath.
 */
function clank(out: AudioNode, t: number, freq: number, gain: number, ring: number) {
  const { ctx, noise } = audio()
  const muffle = ctx.createBiquadFilter()
  muffle.type = 'lowpass'
  muffle.frequency.value = 1500
  muffle.Q.value = 0.7
  muffle.connect(out)
  for (const [ratio, level, decay] of [
    [1, 1, ring],
    [1.34, 0.22, ring * 0.7],
    [2.01, 0.07, ring * 0.45],
    [2.71, 0.04, ring * 0.3],
  ]) {
    const osc = ctx.createOscillator()
    // It lands a hair sharp and settles, as struck metal does.
    osc.frequency.setValueAtTime(freq * ratio * 1.006, t)
    osc.frequency.exponentialRampToValueAtTime(freq * ratio, t + 0.05)
    osc.connect(envelope(ctx, t, gain * level * 0.45, 0.006, decay)).connect(muffle)
    osc.start(t)
    osc.stop(t + decay + 0.05)
  }
  const thump = ctx.createOscillator()
  thump.frequency.setValueAtTime(190, t)
  thump.frequency.exponentialRampToValueAtTime(90, t + 0.08)
  thump.connect(envelope(ctx, t, gain * 0.36, 0.004, 0.1)).connect(muffle)
  thump.start(t)
  thump.stop(t + 0.15)
  const hit = ctx.createBufferSource()
  hit.buffer = noise
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = freq * 1.5
  band.Q.value = 2
  hit.connect(band).connect(envelope(ctx, t, gain * 0.4, 0.001, 0.03)).connect(muffle)
  hit.start(t, Math.random() * 0.5)
  hit.stop(t + 0.05)
}

/**
 * The Brilliant landing: a chess piece as big as a house, slammed on its board. Real recordings slowed down, as bigger
 * things sound slower and deeper, all CC0 from freesound.org: a chess piece on a wooden board (707342), a dropped plank
 * (723568), an old door kicked (452609) and a stamp on a wooden floor (336491).
 */
let slam: AudioBuffer | null = null
let fetching = false

/**
 * A Brilliant move: a whoosh as the piece shoots up, a low hum while it hangs there, an instant of nothing, and then at
 * `hit` the landing.
 */
function legendary(out: AudioNode, t: number, hit: number) {
  const { ctx, noise } = audio()
  const filter = (type: BiquadFilterType, freq: number, q: number) => {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }
  /** A level that goes through these points, [seconds from `from`, level], smoothly. */
  const shape = (from: number, points: [number, number][]) => {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, from)
    for (const [at, level] of points) g.gain.exponentialRampToValueAtTime(level || 0.0001, from + at)
    return g
  }
  const air = (from: number, to: number) => {
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.start(from, Math.random() * 0.4)
    source.stop(to)
    return source
  }
  const length = hit - t
  if (length > 0.2) {
    const whoosh = shape(t, [[length * 0.16, 0.08], [length * 0.42, 1.5], [length * 0.5, 0.4], [length * 0.64, 0]])
    const deep = filter('bandpass', 210, 1.8)
    deep.frequency.setValueAtTime(210, t)
    deep.frequency.exponentialRampToValueAtTime(330, t + length * 0.42)
    const wind = air(t, hit)
    const high = ctx.createGain()
    high.gain.value = 0.004
    wind.connect(deep).connect(whoosh)
    wind.connect(filter('lowpass', 3200, 0)).connect(high).connect(whoosh)
    whoosh.connect(out)
    air(t, hit)
      .connect(filter('lowpass', 95, 0))
      .connect(filter('lowpass', 130, 0))
      .connect(shape(t, [[length * 0.3, 0.4], [length * 0.55, 2.6], [length * 0.78, 2.1], [length * 0.95, 0]]))
      .connect(out)
  }

  // Not here yet, or no connection: a heavy tap of our own.
  if (!slam) return tap(out, hit, { gain: 1.4, pitch: 0.7, bright: 0.6, ring: 1.4, contact: 1.6 })
  const landing = ctx.createBufferSource()
  landing.buffer = slam
  landing.connect(out)
  landing.start(hit)
}

/** The sounds of a move on the board: a new one cuts the last one short, so fast stepping never piles them up. */
const MOVE_KINDS: SoundKind[] = ['move', 'capture', 'castle', 'check', 'promote']

/** When (performance.now()) a Brilliant move took over from the sound of its move, which would come in this same moment. */
let hushedAt = -Infinity
/** When (the audio clock) the last Brilliant move lands. */
let boomAt = -Infinity

/** Fetches the Brilliant landing, so it's there before the first one. */
export async function readyLegendary() {
  if (slam || fetching || typeof OfflineAudioContext === 'undefined') return
  fetching = true
  try {
    const file = await (await fetch(slamFile)).arrayBuffer()
    slam = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(file)
  } catch {
    // Tried again at the next game.
  }
  fetching = false
}

/** A Brilliant move has its own sound: the tap of the move that's just been made is left out. */
export const hushMove = () => void (hushedAt = performance.now())

/**
 * The sound of a Brilliant move whose piece lands at `landsAt` (performance.now()), so that you hear it land as you see it:
 * the time the sound takes to reach the speakers is allowed for. Returns what ends it, when you move on.
 */
export function playLegendary(volume: number, landsAt: number): () => void {
  if (volume <= 0 || typeof AudioContext === 'undefined') return () => {}
  let stopped = false
  let out: GainNode | null = null
  const play = (ctx: AudioContext, master: GainNode) => {
    if (stopped) return
    master.gain.value = volume
    const now = ctx.currentTime + 0.005
    // What's coming out of the speakers now, and since when. (All zeros until the first of it does.)
    const heard = ctx.getOutputTimestamp?.()
    const hit = heard?.contextTime && heard.performanceTime ? heard.contextTime + (landsAt - heard.performanceTime) / 1000 : now + (landsAt - performance.now()) / 1000
    boomAt = Math.max(now, hit)
    out = ctx.createGain()
    out.connect(master)
    legendary(out, now, boomAt)
  }
  try {
    const { ctx, master } = audio()
    // Only once the clock runs, or it would all come late.
    if (ctx.state === 'running') play(ctx, master)
    else void ctx.resume().then(() => play(ctx, master), () => {})
  } catch {
    // Audio unavailable: as below.
  }
  return () => {
    stopped = true
    if (!ctx || !out) return
    // Once it has landed it fades under the next move; before that it's over at once.
    const fade = ctx.currentTime >= boomAt ? 0.45 : CUT_S * 3
    boomAt = -Infinity
    out.gain.setValueAtTime(1, ctx.currentTime)
    out.gain.linearRampToValueAtTime(0, ctx.currentTime + fade)
    const gone = out
    setTimeout(() => gone.disconnect(), fade * 1000 + 100)
  }
}

/** Plays a sound at `volume` (0–1; 0 is silent). Safe to call where Web Audio is missing. */
export function playSound(kind: SoundKind, volume: number) {
  if (volume <= 0 || typeof AudioContext === 'undefined') return
  if (MOVE_KINDS.includes(kind) && performance.now() - hushedAt < 100) return
  try {
    const { ctx, master } = audio()
    master.gain.value = volume
    let t = ctx.currentTime + 0.005
    // A game that ends on a Brilliant move: not before it has landed.
    if (kind === 'end') t = Math.max(t, boomAt + 0.7)
    const out = ctx.createGain()
    out.connect(master)
    if (MOVE_KINDS.includes(kind)) {
      if (voice) {
        voice.gain.setValueAtTime(1, t)
        voice.gain.linearRampToValueAtTime(0, t + CUT_S)
      }
      voice = out
    }
    switch (kind) {
      case 'move':
        land(out, t, volume)
        break
      case 'premove':
        // A light, high click: the move is queued, not played.
        tap(out, t, { gain: 0.35, pitch: 1.7, bright: 1.6, contact: 0.5 })
        break
      case 'capture':
        // Two pieces meeting: a harder, brighter, higher crack.
        tap(out, t, { gain: 0.16, pitch: 1.35, bright: 2.2, ring: 3, contact: 0.35 })
        break
      case 'castle':
        // The king, then the rook a beat later.
        tap(out, t, { gain: 0.35, pitch: 0.95 })
        tap(out, t + 0.09, { gain: 1, pitch: 1.05 })
        break
      case 'check':
        tap(out, t, { gain: 0.85, bright: 1.4 })
        chime(out, t + 0.01, 1318.5, 0.08, 0.28)
        break
      case 'promote':
        tap(out, t)
        chime(out, t + 0.04, 784, 0.18, 0.25)
        chime(out, t + 0.12, 1174.7, 0.18, 0.4)
        break
      case 'end':
        // A gentle open fifth plus octave, slightly rolled.
        chime(out, t, 523.25, 0.24, 1.2)
        chime(out, t + 0.05, 784, 0.2, 1.1)
        chime(out, t + 0.1, 1046.5, 0.14, 1)
        break
      case 'success':
        // A quick, bright rising pair: puzzle solved.
        chime(out, t, 880, 0.22, 0.35)
        chime(out, t + 0.09, 1318.5, 0.22, 0.6)
        break
      case 'fail':
        // One low, short note: not the move.
        chime(out, t, 220, 0.32, 0.3)
        break
      case 'start':
        // The game is on: two blades meet, then again, softer.
        clank(out, t, 523.25, 1, 0.42)
        clank(out, t + 0.24, 523.25, 0.55, 0.3)
        break
      case 'gameover':
        // It's over, however it ended: the same strikes, the second one lower, closing rather than opening.
        clank(out, t, 523.25, 0.9, 0.35)
        clank(out, t + 0.2, 392, 0.7, 0.45)
        break
      case 'lowtime':
        // A soft tick-tock: your time is running low.
        tap(out, t, { gain: 0.3, pitch: 1.5, bright: 1.8, contact: 0.4 })
        chime(out, t + 0.01, 1567.98, 0.07, 0.12)
        tap(out, t + 0.22, { gain: 0.3, pitch: 1.2, bright: 1.8, contact: 0.4 })
        chime(out, t + 0.23, 1174.66, 0.07, 0.12)
        break
    }
  } catch {
    // Audio unavailable (e.g. too many contexts): sounds are a nicety, never an error.
  }
}

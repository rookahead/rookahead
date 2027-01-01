// Maia-3 in a worker of its own, so the page stays smooth while it loads and thinks.
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import model from './maia3-5m.fp16.onnx?url'
import { shareOf, tokensOf } from './position'

export interface Ask {
  id: number
  fen: string
  uci: string
  legal: string[]
  rating: number
}
export interface Answer {
  id: number
  /** Null when it couldn't say. */
  share: number | null
}

// One thread: a move takes a fraction of a second, and threads would take more memory than a phone gives a page.
env.wasm.numThreads = 1
env.wasm.wasmPaths = { wasm }

let session: Promise<InferenceSession> | undefined
// The fuller optimisations can't read this model's half-precision numbers.
const load = () => (session ??= InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'basic' }))

async function answer({ fen, uci, legal, rating }: Ask): Promise<number> {
  const maia = await load()
  const elo = () => new Tensor('float32', Float32Array.of(rating), [1])
  const out = await maia.run({ tokens: new Tensor('float32', tokensOf(fen), [1, 64, 12]), elo_self: elo(), elo_oppo: elo() })
  return shareOf(out.logits_move.data as Float32Array, fen, uci, legal)
}

// One at a time, in order.
let last: Promise<void> = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Ask>) => {
  last = last.then(async () => {
    const share = await answer(data).catch(() => null)
    self.postMessage({ id: data.id, share } satisfies Answer)
  })
}

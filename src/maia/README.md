# Maia-3

`maia3-5m.fp16.onnx` is the small Maia-3 model by the University of Toronto's [CSSLab](https://github.com/CSSLab/maia3): given a position and a rating, how likely players of that rating are to choose each move. It's under the GNU AGPL v3 (`LICENSE` here), and unchanged but for its format ([ONNX export](https://huggingface.co/bqrio/maia3-onnx)). `moves.json` gives each move's place in its answer.

Rookahead uses it for one thing: whether a sacrifice is Legendary (`src/lib/hardToFind.ts`).

# Can Play Chess

Play a two-player game on one device, or choose **Play Stockfish** to play
White against the computer. Changing modes starts a new game. In Stockfish
mode, Undo takes back both your move and Stockfish's reply.

Run the site from an HTTP server, for example:

```sh
python3 -m http.server 4173
```

Visit http://localhost:4173. The Stockfish worker and WebAssembly file must be
served from `vendor/stockfish/`, with the `.wasm` file served as
`application/wasm`. Stockfish runs in the browser; moves are not sent to an
engine service.

## Stockfish license and source

The bundled engine is the unmodified Stockfish.js 19.0.2 lite single-threaded
release, licensed under GPL version 3. Its license is in
[`vendor/stockfish/COPYING.txt`](vendor/stockfish/COPYING.txt). The
[corresponding source and build instructions](https://github.com/nmrugg/stockfish.js/tree/v19.0.2)
and [release binaries](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2)
are available upstream.

Run the focused tests with `node --test tests/app.test.js`.

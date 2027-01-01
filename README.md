# Can Play Chess

Create an account or sign in to play a two-player game on one device, or choose
**Play Stockfish** to play White against the computer. Changing modes starts a
new game. In Stockfish mode, Undo takes back both your move and Stockfish's
reply.

## Development

The full site uses an Express server for accounts and administration, and a
Python chess service for the **Check position** control. For installation,
environment settings, local email testing, and admin setup, see
[`BACKEND.md`](BACKEND.md).

Playing requires the Express server and an active account session; a static
file server cannot authorize games. The Stockfish worker and WebAssembly file must be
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

The Python position service uses [python-chess](https://github.com/niklasf/python-chess),
which is also distributed under GPL version 3.

The source stylesheet is `styles.scss`; compile it with `npm run build:css`.
The chess guide and original PNG artwork are included locally.

Run the chess tests with `node --test tests/app.test.js` and
`.venv/bin/python -m unittest discover -s tests -p test_chess_service.py`.

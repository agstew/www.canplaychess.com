'use strict';

// Adapted from CodeByPartho/chess-multiplayer; see vendor/freechess/LICENSE.
const { randomUUID } = require('node:crypto');
const { withTransaction } = require('./database');

class OnlineError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

function colorOf(game, userId) {
  return game.white_id === userId ? 'white' : game.black_id === userId ? 'black' : null;
}

function describe(game, userId) {
  return {
    id: game.id, mode: game.mode, status: game.status, revision: game.revision,
    color: colorOf(game, userId), moves: game.moves, position: game.position,
    result: game.result, drawOffer: game.draw_offer ? colorOf(game, game.draw_offer) : null
  };
}

async function currentGame(client, userId) {
  const { rows: [game] } = await client.query(`SELECT * FROM online_games
    WHERE (white_id = $1 OR black_id = $1) AND status IN ('waiting', 'active')
    ORDER BY created_at DESC LIMIT 1`, [userId]);
  return game || null;
}

async function lockPlayer(client, userId) {
  await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
}

async function lockGame(client, id) {
  const { rows: [game] } = await client.query('SELECT * FROM online_games WHERE id = $1 FOR UPDATE', [id]);
  if (!game) throw new OnlineError('Game not found.', 404);
  return game;
}

function registerOnlineRoutes(app, { db, authenticate, evaluateChess, limiter, exactBody }) {
  app.use('/api/online', authenticate);
  const changeLimit = limiter(60, 60000);
  const route = action => async (req, res, next) => {
    try {
      if (req.params.id && !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(req.params.id)) {
        throw new OnlineError('Invalid game link.', 400);
      }
      const game = await action(req);
      res.json({ game: game ? describe(game, req.user.id) : null });
    } catch (error) {
      if (error instanceof OnlineError) return res.status(error.status).json({ error: error.message });
      if ([422, 502, 503, 504].includes(error.status)) {
        return res.status(error.status).json({ error: error.status === 422
          ? 'That move is not legal in the current position.'
          : 'The chess service could not validate the position. Please retry.' });
      }
      next(error);
    }
  };

  app.get('/api/online/current', route(req => currentGame(db, req.user.id)));
  app.get('/api/online/games/:id', route(async req => {
    const { rows: [game] } = await db.query('SELECT * FROM online_games WHERE id = $1', [req.params.id]);
    if (!game || !colorOf(game, req.user.id)) throw new OnlineError('Game not found.', 404);
    if (game.status === 'waiting' && game.mode === 'match') {
      await db.query('UPDATE online_games SET last_seen = NOW() WHERE id = $1', [game.id]);
    }
    return game;
  }));

  app.post('/api/online/games', changeLimit, route(async req => {
    if (!exactBody(req.body, ['mode']) || !['invite', 'match'].includes(req.body.mode)) {
      throw new OnlineError('Choose an invitation or matchmaking game.', 400);
    }
    return withTransaction(db, async client => {
      if (req.body.mode === 'match') {
        // Serialize queue admission, including two players arriving at an empty queue.
        await client.query("SELECT pg_advisory_xact_lock(hashtext('cpcc-match:' || current_schema()))");
        await client.query(`UPDATE online_games SET status = 'cancelled', revision = revision + 1
          WHERE mode = 'match' AND status = 'waiting' AND last_seen < NOW() - INTERVAL '30 seconds'`);
      }
      await lockPlayer(client, req.user.id);
      if (await currentGame(client, req.user.id)) {
        throw new OnlineError('Finish or cancel your current online game first.');
      }
      if (req.body.mode === 'match') {
        const { rows: [waiting] } = await client.query(`SELECT * FROM online_games
          WHERE mode = 'match' AND status = 'waiting' AND white_id <> $1
          AND last_seen >= NOW() - INTERVAL '30 seconds'
          ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`, [req.user.id]);
        if (waiting) {
          const { rows: [game] } = await client.query(`UPDATE online_games
            SET black_id = $2, status = 'active', revision = revision + 1
            WHERE id = $1 RETURNING *`, [waiting.id, req.user.id]);
          return game;
        }
      }
      const position = await evaluateChess([]);
      const { rows: [game] } = await client.query(`INSERT INTO online_games
        (id, mode, status, white_id, position) VALUES ($1, $2, 'waiting', $3, $4) RETURNING *`,
      [randomUUID(), req.body.mode, req.user.id, JSON.stringify(position)]);
      return game;
    });
  }));

  app.post('/api/online/games/:id/join', changeLimit, route(async req => {
    if (!exactBody(req.body, [])) throw new OnlineError('Invalid join request.', 400);
    return withTransaction(db, async client => {
      await lockPlayer(client, req.user.id);
      const game = await lockGame(client, req.params.id);
      if (colorOf(game, req.user.id)) return game;
      if (game.mode !== 'invite' || game.status !== 'waiting') {
        throw new OnlineError('This invitation is no longer available.');
      }
      if (await currentGame(client, req.user.id)) {
        throw new OnlineError('Finish or cancel your current online game first.');
      }
      const { rows: [joined] } = await client.query(`UPDATE online_games
        SET black_id = $2, status = 'active', revision = revision + 1 WHERE id = $1 RETURNING *`,
      [game.id, req.user.id]);
      return joined;
    });
  }));

  app.post('/api/online/games/:id/action', changeLimit, route(async req => {
    const move = req.body?.action === 'move';
    if (!exactBody(req.body, move ? ['action', 'revision', 'uci'] : ['action', 'revision']) ||
        !['move', 'resign', 'draw', 'cancel'].includes(req.body.action) ||
        !Number.isInteger(req.body.revision) || req.body.revision < 0 ||
        (move && (typeof req.body.uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(req.body.uci)))) {
      throw new OnlineError('Invalid game action.', 400);
    }
    return withTransaction(db, async client => {
      const game = await lockGame(client, req.params.id);
      const color = colorOf(game, req.user.id);
      if (!color) throw new OnlineError('Game not found.', 404);
      if (game.revision !== req.body.revision) throw new OnlineError('The position changed. Refresh and try again.');
      if (req.body.action === 'cancel') {
        if (game.status !== 'waiting') throw new OnlineError('Only waiting games can be cancelled.');
        game.status = 'cancelled';
      } else {
        if (game.status !== 'active') throw new OnlineError('The game is not active.');
        switch (req.body.action) {
          case 'move':
            if (game.position.turn !== color) throw new OnlineError('It is your opponent\'s turn.');
            if (game.moves.length >= 512) throw new OnlineError('The supported game length has been reached.');
            game.moves = [...game.moves, req.body.uci];
            game.position = await evaluateChess(game.moves);
            game.draw_offer = null;
            if (game.position.status !== 'in_progress') {
              game.status = 'finished';
              game.result = game.position.status === 'checkmate'
                ? color : 'draw';
            }
            break;
          case 'resign':
            game.status = 'finished';
            game.result = color === 'white' ? 'black' : 'white';
            break;
          case 'draw':
            if (game.draw_offer === req.user.id) throw new OnlineError('Your draw offer is already pending.');
            if (game.draw_offer && game.draw_offer !== req.user.id) {
              game.status = 'finished';
              game.result = 'draw';
              game.draw_offer = null;
            } else game.draw_offer = req.user.id;
            break;
        }
      }
      const { rows: [updated] } = await client.query(`UPDATE online_games
        SET status = $2, moves = $3, position = $4, result = $5, draw_offer = $6,
        revision = revision + 1 WHERE id = $1 RETURNING *`,
      [game.id, game.status, JSON.stringify(game.moves), JSON.stringify(game.position), game.result, game.draw_offer]);
      return updated;
    });
  }));
}

module.exports = { registerOnlineRoutes };

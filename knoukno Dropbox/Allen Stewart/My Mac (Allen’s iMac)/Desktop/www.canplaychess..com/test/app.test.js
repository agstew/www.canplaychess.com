const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { server, JWT_SECRET } = require('../server');

let baseUrl = '';

test.before(async () => {
  await new Promise((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('GET /api/health returns www.canplaychess.com JWT health info', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.site, 'www.canplaychess.com');

  // Verify index.html href links, stylesheet, favicon, and script references
  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const htmlText = await htmlRes.text();
  assert.ok(htmlText.includes('id="homeBrandLogo"'), 'Expected clickable homeBrandLogo link');
  assert.ok(htmlText.includes('id="appBrandLogo"'), 'Expected clickable appBrandLogo link');
  assert.ok(htmlText.includes('class="brand-logo-svg"'), 'Expected SVG brand logo');
  assert.ok(htmlText.includes('Welcome to Can Play Chess'), 'Expected Welcome to Can Play Chess header');
  assert.ok(htmlText.includes('Continue with Apple'), 'Expected Continue with Apple button');
  assert.ok(htmlText.includes('Continue with Google'), 'Expected Continue with Google button');
  assert.ok(htmlText.includes('Continue with Facebook'), 'Expected Continue with Facebook button');
  assert.ok(htmlText.includes('./terms-of-use.html'), 'Expected Can Play Chess Terms of Use link');
  assert.ok(htmlText.includes('./fair-play-policy.html'), 'Expected Can Play Chess Fair Play Policy link');
  assert.ok(htmlText.includes('./cookie-policy.html'), 'Expected Can Play Chess Cookie Policy link');
  assert.ok(htmlText.includes('href="./favicon.svg"'), 'Expected favicon link');
  assert.ok(htmlText.includes('styles.css'), 'Expected styles.css link');

  // Verify MongoDB status & Social OAuth endpoints
  const mongoRes = await fetch(`${baseUrl}/api/mongodb/status`);
  assert.equal(mongoRes.status, 200);
  const mongoData = await mongoRes.json();
  assert.equal(mongoData.driver, 'mongodb');
  assert.equal(mongoData.database, 'canplaychess');

  const oauthRes = await fetch(`${baseUrl}/api/auth/oauth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider: 'google', username: 'CanPlayChess_GM' })
  });
  assert.equal(oauthRes.status, 201);
  const oauthData = await oauthRes.json();
  assert.ok(oauthData.token);
  assert.equal(oauthData.user.username, 'CanPlayChess_GM');

  // Verify linked assets resolve with 200 OK
  for (const assetPath of ['/styles.css', '/app.js', '/favicon.svg', '/favicon.ico', '/robots.txt', '/sitemap.xml', '/vendor/chess.js', '/ads.txt', '/terms-of-use.html', '/fair-play-policy.html', '/cookie-policy.html']) {
    const assetRes = await fetch(`${baseUrl}${assetPath}`);
    assert.equal(assetRes.status, 200, `Expected 200 OK for ${assetPath}`);
  }
});

test('User registration, JWT verification, login, and protected /api/auth/me', async () => {
  const uniqueUser = `TestGM_${Date.now()}`;
  const email = `${uniqueUser.toLowerCase()}@canplaychess.com`;

  // 1. Register
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: uniqueUser,
      email,
      password: 'secretpassword123'
    })
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token, 'Expected signed JWT token');
  assert.equal(regData.user.username, uniqueUser);
  assert.equal(regData.user.rating, 1400);

  // Verify token signature and claims
  const decoded = jwt.verify(regData.token, JWT_SECRET);
  assert.equal(decoded.username, uniqueUser);
  assert.equal(decoded.iss, 'www.canplaychess.com');

  // 2. Call protected /api/auth/me without token -> 401
  const unauthRes = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthRes.status, 401);

  // 3. Call protected /api/auth/me with Bearer JWT -> 200
  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${regData.token}` }
  });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.user.username, uniqueUser);

  // 4. Record an AI match and verify ELO rating update + match history
  const matchRes = await fetch(`${baseUrl}/api/matches`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`
    },
    body: JSON.stringify({
      mode: 'ai',
      playerColor: 'w',
      opponentName: 'Super GM / Maximum Engine',
      opponentRating: 3000,
      result: 'win',
      reason: 'Checkmate',
      pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#',
      movesCount: 7
    })
  });
  assert.equal(matchRes.status, 201);
  const matchData = await matchRes.json();
  assert.ok(matchData.user.rating > 1400, 'Winning against 3000 ELO should increase rating above 1400');
  assert.ok(matchData.match.ratingDelta > 0);

  // 5. Fetch user match history
  const histRes = await fetch(`${baseUrl}/api/matches`, {
    headers: { Authorization: `Bearer ${matchData.token}` }
  });
  assert.equal(histRes.status, 200);
  const histData = await histRes.json();
  assert.equal(histData.matches.length, 1);
  assert.equal(histData.matches[0].reason, 'Checkmate');

  // 6. Leaderboard contains the registered player
  const lbRes = await fetch(`${baseUrl}/api/leaderboard`);
  assert.equal(lbRes.status, 200);
  const lbData = await lbRes.json();
  assert.ok(lbData.leaderboard.some((p) => p.username === uniqueUser));
});

test('Backend Play Arena endpoints (/api/arena/start, /api/arena/move, /api/arena/undo, /api/arena/resign)', async () => {
  // Register a player to access the protected Backend Play Arena
  const arenaUser = `ArenaGM_${Date.now()}`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: arenaUser,
      email: `${arenaUser.toLowerCase()}@canplaychess.com`,
      password: 'secretpassword123'
    })
  });
  const { token } = await regRes.json();

  // Start a new AI game at ELO 3000 (difficulty 5)
  const startRes = await fetch(`${baseUrl}/api/arena/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ mode: 'ai', aiDifficulty: 5, playerColor: 'w' })
  });
  assert.equal(startRes.status, 201);
  const startData = await startRes.json();
  assert.ok(startData.game.gameId);
  assert.equal(startData.game.aiInfo.elo, 3000);
  assert.equal(startData.game.turn, 'w');

  // Make move e2 -> e4 and verify Backend AI replies automatically
  const moveRes = await fetch(`${baseUrl}/api/arena/move`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      gameId: startData.game.gameId,
      from: 'e2',
      to: 'e4'
    })
  });
  assert.equal(moveRes.status, 200);
  const moveData = await moveRes.json();
  assert.equal(moveData.playerMove.san, 'e4');
  assert.ok(moveData.aiMove, 'Backend AI should compute and play its response');
  assert.equal(moveData.game.history.length, 2);

  // Undo move
  const undoRes = await fetch(`${baseUrl}/api/arena/undo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ gameId: startData.game.gameId })
  });
  assert.equal(undoRes.status, 200);
  const undoData = await undoRes.json();
  assert.equal(undoData.game.history.length, 0);

  // Resign game
  const resignRes = await fetch(`${baseUrl}/api/arena/resign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ gameId: startData.game.gameId })
  });
  assert.equal(resignRes.status, 200);
  const resignData = await resignRes.json();
  assert.equal(resignData.game.isGameOver, true);
  assert.equal(resignData.game.reason, 'Resignation');
});

test('API Directory, Engine Analysis, Open Seeks (Create/Accept/Delete), Plans, FIDE Tournaments, Email & Admin', async () => {
  const userObj = `FullTest_${Date.now()}`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: userObj,
      email: `${userObj.toLowerCase()}@canplaychess.com`,
      password: 'secretpassword123',
      plan: 'free_ads'
    })
  });
  assert.equal(regRes.status, 201);
  const { token, user } = await regRes.json();
  assert.equal(user.fideVerified, true);
  assert.equal(user.rating, 1400);

  // 1. Root /api specification
  const apiRes = await fetch(`${baseUrl}/api`);
  assert.equal(apiRes.status, 200);
  const apiSpec = await apiRes.json();
  assert.ok(Array.isArray(apiSpec.endpoints));
  assert.ok(apiSpec.endpoints.length >= 20);

  // 2. Engine analysis endpoint (/api/engine/analyze)
  const analyzeRes = await fetch(`${baseUrl}/api/engine/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ depth: 2 })
  });
  assert.equal(analyzeRes.status, 200);
  const analyzeData = await analyzeRes.json();
  assert.ok(analyzeData.bestMove?.san);

  // 3. Open Seeks: Create with Name, Email, Rating, Color, Board, Custom Timer
  const createSeekRes = await fetch(`${baseUrl}/api/challenges`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      customName: 'Allen Stewart',
      customEmail: 'agstew1@gmail.com',
      customRating: 1450,
      colorPref: 'w',
      boardTheme: 'emerald',
      timeControl: '12|5',
      timeLabel: '12 | 5 (Custom)'
    })
  });
  assert.equal(createSeekRes.status, 201);
  const createSeekData = await createSeekRes.json();
  const seekId = createSeekData.challenge.id;
  assert.equal(createSeekData.challenge.email, 'agstew1@gmail.com');
  assert.equal(createSeekData.challenge.boardTheme, 'emerald');

  // Accept the seek
  const acceptSeekRes = await fetch(`${baseUrl}/api/challenges/accept`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ challengeId: seekId })
  });
  assert.equal(acceptSeekRes.status, 200);
  const acceptSeekData = await acceptSeekRes.json();
  assert.equal(acceptSeekData.boardTheme, 'emerald');
  assert.equal(acceptSeekData.game.initialSeconds, 720);
  assert.equal(acceptSeekData.game.incrementSeconds, 5);

  // Delete the seek
  const delSeekRes = await fetch(`${baseUrl}/api/challenges/${seekId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(delSeekRes.status, 200);

  // 4. Membership plans & upgrade to No-Ads ($30/year)
  const plansRes = await fetch(`${baseUrl}/api/plans`);
  assert.equal(plansRes.status, 200);
  const subRes = await fetch(`${baseUrl}/api/subscription/select`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ plan: 'noads_yearly' })
  });
  assert.equal(subRes.status, 200);
  const subData = await subRes.json();
  assert.equal(subData.user.hasAds, false);

  // 5. FIDE Rating Sync & FIDE Tournament Join
  const fideRes = await fetch(`${baseUrl}/api/fide/rate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ federation: 'USA', currentElo: 2800 })
  });
  assert.equal(fideRes.status, 200);
  const fideData = await fideRes.json();
  assert.equal(fideData.user.fideVerified, true);
  assert.equal(fideData.user.rating, 2800);

  const joinTourneyRes = await fetch(`${baseUrl}/api/tournaments/join`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ tournamentId: 'fide_candidates_2026' })
  });
  assert.equal(joinTourneyRes.status, 200);

  // 6. Email Send & Outbox
  const emailRes = await fetch(`${baseUrl}/api/email/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      to: 'agstew1@gmail.com',
      subject: 'Test Chess Invite',
      message: 'Let us play a game on www.canplaychess.com!'
    })
  });
  assert.equal(emailRes.status, 201);
  const outboxRes = await fetch(`${baseUrl}/api/email/outbox`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(outboxRes.status, 200);
  const outboxData = await outboxRes.json();
  assert.ok(outboxData.outbox.some((e) => e.to === 'agstew1@gmail.com'));

  // 7. Admin Access Restriction: Non-admin user gets 403, only Allen Stewart (agstew1@gmail.com) gets 200
  const nonAdminRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(nonAdminRes.status, 403);

  const adminToken = jwt.sign(
    {
      sub: 'u_admin_allen',
      username: 'Allen Stewart',
      email: 'agstew1@gmail.com',
      isAdmin: true,
      iss: 'www.canplaychess.com'
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(adminRes.status, 200);
  const adminData = await adminRes.json();
  assert.ok(adminData.stats.totalUsers >= 1);

  const adminUpdateRes = await fetch(`${baseUrl}/api/admin/users/${user.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`
    },
    body: JSON.stringify({ rating: 1650, plan: 'inside_yearly' })
  });
  assert.equal(adminUpdateRes.status, 200);
  const adminUpdateData = await adminUpdateRes.json();
  assert.equal(adminUpdateData.user.rating, 1650);
  assert.equal(adminUpdateData.user.plan, 'inside_yearly');
});


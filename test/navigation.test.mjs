import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('all main site pages offer the same navigation links and icons', async () => {
  const expected = [
    ['#arena', '♞ Play Arena'], ['#play-ai', '🤖 Play AI'], ['#players', '🌐 Play Online'],
    ['#playing-now', '♟️ Playing Now'], ['#leaderboard', '🏆 Leaderboard'], ['#plans', '💳 Membership'],
    ['membership-application.html', '📝 Membership Application'],
    ['#tournaments', '🏛️ Tournaments & TV'], ['#player-admin', '⚙️ Player Admin'], ['about.html', 'ℹ️ About']
  ];
  for (const page of ['index.html', 'about.html', 'cookie-policy.html', 'fair-play-policy.html', 'terms-of-use.html', 'membership-application.html']) {
    const html = await readFile(new URL(`../${page}`, import.meta.url), 'utf8');
    const nav = html.match(/<nav class="nav-links[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(nav, `${page} has a main navbar`);
    const links = [...nav[1].matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
      .map(([, href, text]) => [href, text.replace(/<[^>]+>/g, '').replace('&#9822;', '♞').replace('&amp;', '&').trim()]);
    assert.match(nav[1], /<span class="playing-now-icon" aria-hidden="true">♟️<\/span>/, page);
    assert.equal(links.length >= expected.length, true, page);
    for (let i = 0; i < expected.length; i++) {
      const target = expected[i][0] === 'membership-application.html' ? links[i][0].split('#')[0] : links[i][0];
      assert.ok(target.endsWith(expected[i][0]), `${page}: ${expected[i][1]} target`);
      assert.equal(links[i][1], expected[i][1], page);
    }
  }
});

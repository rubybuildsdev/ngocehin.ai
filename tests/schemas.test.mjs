import test from 'node:test';
import assert from 'node:assert/strict';

// Pengujian ringan aturan validasi mode Arcade vs Classic Chat
function validateTurns(mode, userTurns) {
  const totalWords = userTurns
    .map((t) => t.trim().split(/\s+/).filter(Boolean).length)
    .reduce((a, b) => a + b, 0);

  if (mode === 'classic_chat') return userTurns.length >= 2;
  return totalWords >= 15;
}

test('classic_chat membutuhkan minimal 2 giliran user', () => {
  assert.equal(validateTurns('classic_chat', ['Hello there']), false);
  assert.equal(validateTurns('classic_chat', ['Hello', 'I am fine']), true);
});

test('mode Arcade (monolog 1 giliran) valid jika >= 15 kata', () => {
  const shortMonologue = ['I like coffee very much'];
  const validMonologue = [
    'Yesterday I went to the park with my friends and we talked about our favorite movies for an hour',
  ];
  assert.equal(validateTurns('speak_or_die', shortMonologue), false);
  assert.equal(validateTurns('speak_or_die', validMonologue), true);
});

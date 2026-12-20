import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_COLOR_PRESETS,
  ARENA_CSS_TOKEN_KEYS,
  deriveArenaCustomTokens,
  getArenaColorLabel,
  getArenaColorPreset,
  getNextArenaColorPreset,
  normalizeArenaColorId,
  normalizeHexColor,
  parseStoredArenaColorState
} from './arenaColorPresets';

test('ARENA_COLOR_PRESETS contains the exact 5 ordered presets', () => {
  assert.deepEqual(
    ARENA_COLOR_PRESETS.map(p => p.id),
    ['emerald', 'cobalt', 'crimson', 'amber', 'slate']
  );
  assert.deepEqual(
    ARENA_COLOR_PRESETS.map(p => p.label),
    ['Emerald', 'Cobalt', 'Crimson', 'Amber', 'Slate']
  );
});

test('normalizeArenaColorId accepts valid ids and defaults safely to emerald', () => {
  assert.equal(normalizeArenaColorId('cobalt'), 'cobalt');
  assert.equal(normalizeArenaColorId('  CRIMSON '), 'crimson');
  assert.equal(normalizeArenaColorId('unknown'), 'emerald');
  assert.equal(normalizeArenaColorId(null), 'emerald');
  assert.equal(normalizeArenaColorId(undefined), 'emerald');
  assert.equal(normalizeArenaColorId(42), 'emerald');
});

test('getNextArenaColorPreset cycles cleanly and wraps from slate back to emerald', () => {
  assert.equal(getNextArenaColorPreset('emerald').id, 'cobalt');
  assert.equal(getNextArenaColorPreset('cobalt').id, 'crimson');
  assert.equal(getNextArenaColorPreset('crimson').id, 'amber');
  assert.equal(getNextArenaColorPreset('amber').id, 'slate');
  assert.equal(getNextArenaColorPreset('slate').id, 'emerald');
  assert.equal(getArenaColorPreset('emerald').accentHex, '#4ade80');
});

test('normalizeHexColor validates 3-digit, 6-digit, and bare hex inputs', () => {
  assert.equal(normalizeHexColor('#7C3AED'), '#7c3aed');
  assert.equal(normalizeHexColor('#F0A'), '#ff00aa');
  assert.equal(normalizeHexColor('0ea5e9'), '#0ea5e9');
  assert.equal(normalizeHexColor('#12345'), null);
  assert.equal(normalizeHexColor('not-a-color'), null);
  assert.equal(normalizeHexColor(''), null);
});

test('deriveArenaCustomTokens returns all required CSS vars for vibrant and neutral colors', () => {
  for (const hex of ['#7c3aed', '#ff00ff', '#808080', '#000000', '#ffffff']) {
    const tokens = deriveArenaCustomTokens(hex);
    for (const key of ARENA_CSS_TOKEN_KEYS) {
      assert.ok(tokens[key] && tokens[key].length > 0, `Missing token ${key} for ${hex}`);
    }
    assert.match(tokens['--arena-accent'], /^#[0-9a-f]{6}$/);
    assert.match(tokens['--arena-sq-dark-1'], /^#[0-9a-f]{6}$/);
    assert.match(tokens['--arena-sq-light-1'], /^#[0-9a-f]{6}$/);
    assert.match(tokens['--arena-trim-w'], /^#[0-9a-f]{6}$/);
    assert.equal(tokens['--arena-trim-b'], tokens['--arena-accent']);
    assert.match(tokens['--arena-accent-rgb'], /^\d+, \d+, \d+$/);
  }
});

test('parseStoredArenaColorState preserves legacy strings and validates custom JSON', () => {
  assert.deepEqual(parseStoredArenaColorState('amber'), {
    mode: 'amber',
    customHex: '#4ade80'
  });
  assert.deepEqual(
    parseStoredArenaColorState(JSON.stringify({ mode: 'custom', customHex: '#8B5CF6' })),
    { mode: 'custom', customHex: '#8b5cf6' }
  );
  assert.deepEqual(parseStoredArenaColorState('{bad json'), {
    mode: 'emerald',
    customHex: '#4ade80'
  });
  assert.equal(getArenaColorLabel({ mode: 'custom', customHex: '#8b5cf6' }), 'Custom');
  assert.equal(getArenaColorLabel({ mode: 'cobalt', customHex: '#8b5cf6' }), 'Cobalt');
});

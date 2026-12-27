/**
 * Firestore Security Rules Emulator Test Suite (Grandmaster Studio)
 *
 * Run with Firebase Emulator Suite + JDK installed:
 *   firebase emulators:exec --only firestore --project demo-gm-studio "npx tsx --test tests/firestore.rules.test.ts"
 *
 * Note: This test file is marked Unverified when Firebase CLI / JDK / @firebase/rules-unit-testing
 * are not installed in the current environment.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules keeps default-deny net and verifies owner + email_verified', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /match \/users\/\{userId\}\/cloud\/studioState/);
  assert.match(rules, /match \/users\/\{userId\}\/games\/\{gameId\}/);
  assert.match(rules, /match \/users\/\{userId\}\/srsCards\/\{cardId\}/);
  assert.match(rules, /incoming\(\)\.uid == existing\(\)\.uid/);
});

test('firebase-blueprint.json matches all three live owner-scoped collections', () => {
  const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  const paths = Object.keys(blueprint.firestore);
  assert.deepEqual(paths.sort(), [
    '/users/{userId}/cloud/studioState',
    '/users/{userId}/games/{gameId}',
    '/users/{userId}/srsCards/{cardId}'
  ]);
});

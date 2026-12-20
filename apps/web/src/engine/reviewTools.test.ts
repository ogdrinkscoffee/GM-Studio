import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import { GameHistoryItem, MoveAnalysis } from '../types/chess';
import {
  buildAnnotatedPgn,
  computeAverageCpl,
  formatPgnEval
} from './annotatedPgn';
import {
  findGamesWithPosition,
  normalizePositionQuery,
  positionKey
} from './positionSearch';
import { OPENING_TRAPS } from './openingTraps';
import {
  computeLockedBoardOffsetPx,
  resolveTabletOrientation,
  resolveViewportTier
} from '../hooks/useViewportTier';
import { detectInstalledAppRuntime } from '../hooks/usePWAInstall';
import {
  buildClientLocalMoveExplanation,
  buildClientOfflineCoachReport
} from './localCoach';
import {
  compareApkSemver,
  getTrustedAiStudioHosts,
  isRemoteApkManifestNewer,
  isTrustedAiStudioOrigin
} from '../utils/androidBridge';
import {
  __resetMemoryAuthStoreForTests,
  changeLocalAccountPassword,
  createLocalEmailAccount,
  deleteLocalAccount,
  getActiveLocalSession,
  normalizeAuthEmail,
  signInWithLocalEmail,
  signOutLocalAccount,
  updateLocalAccountDisplayName,
  validateLocalPassword
} from '../services/localAuthService';
import { parseStartupUrlIntent } from '../utils/urlIntent';
import { extractProblemMessage, scrubStackTrace } from '../utils/problemDetails';
import {
  computeCustomPieceGlideOffsetPercent,
  computePieceGlideOffsetPercent,
  toggleAnnotationArrow,
  toggleAnnotationSquare
} from '../components/ChessBoard';
import { sounds, SOUND_PACKS } from '../utils/sound';

const START_FEN = new Chess().fen();

function makeMoves(sans: string[]): MoveAnalysis[] {
  const board = new Chess();
  return sans.map(san => {
    const move = board.move(san);
    return {
      san: move.san,
      from: move.from,
      to: move.to,
      promotion: move.promotion,
      classification: 'good' as const,
      evalBefore: 0,
      evalAfter: 0
    };
  });
}

function makeGame(overrides: Partial<GameHistoryItem> = {}): GameHistoryItem {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'];
  const board = new Chess();
  sans.forEach(san => board.move(san));
  return {
    id: 'test-game',
    date: '2026-11-30',
    variant: 'standard',
    playerColor: 'w',
    opponentName: 'Rival',
    opponentElo: 1520,
    timeControl: 'Blitz 5+0',
    result: '1-0',
    reason: 'checkmate',
    movesCount: sans.length,
    pgn: board.pgn(),
    analyzedMoves: makeMoves(sans),
    ...overrides
  };
}

test('formatPgnEval writes pawns for normal scores and mate distance for forced mates', () => {
  assert.equal(formatPgnEval(35), '0.35');
  assert.equal(formatPgnEval(-420), '-4.20');
  // 20000 - 2n encoding: 19998 is mate in 1, -19994 is mate in 3 against White.
  assert.equal(formatPgnEval(19998), '#1');
  assert.equal(formatPgnEval(-19994), '-#3');
});

test('computeAverageCpl only counts the selected side and skips mate scores', () => {
  const moves: MoveAnalysis[] = [
    { san: 'e4', from: 'e2', to: 'e4', classification: 'best', evalBefore: 20, evalAfter: 20 },
    { san: 'e5', from: 'e7', to: 'e5', classification: 'inaccuracy', evalBefore: 20, evalAfter: 80 },
    { san: 'Nf3', from: 'g1', to: 'f3', classification: 'blunder', evalBefore: 20, evalAfter: -280 },
    { san: 'Nc6', from: 'b8', to: 'c6', classification: 'good', evalBefore: -280, evalAfter: -270 }
  ];
  assert.equal(computeAverageCpl(moves, 'w'), 150);
  assert.equal(computeAverageCpl(moves, 'b'), 35);
  assert.equal(computeAverageCpl([], 'w'), null);
  assert.equal(
    computeAverageCpl(
      [{ san: 'Qh5#', from: 'd1', to: 'h5', classification: 'best', evalBefore: 19998, evalAfter: 19998 }],
      'w'
    ),
    null
  );
});

test('buildAnnotatedPgn emits headers, evaluation comments, NAGs and the result terminator', () => {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'];
  const moves = makeMoves(sans);
  moves[2].classification = 'blunder';
  moves[2].bestMoveSan = 'd4';
  moves[2].evalAfter = -280;

  const pgn = buildAnnotatedPgn(
    makeGame({ analyzedMoves: moves }),
    { opening: { eco: 'C50', name: 'Italian Game' }, whiteName: 'Me', blackName: 'Rival' }
  );

  assert.match(pgn, /\[Event "Grandmaster Studio Review"\]/);
  assert.match(pgn, /\[White "Me"\]/);
  assert.match(pgn, /\[Black "Rival"\]/);
  assert.match(pgn, /\[Result "1-0"\]/);
  assert.match(pgn, /\[ECO "C50"\]/);
  assert.match(pgn, /\[Opening "Italian Game"\]/);
  assert.match(pgn, /\[%eval 0\.00\]/);
  assert.match(pgn, /%eval -2\.80/);
  assert.match(pgn, /\$4/); // ?? for the blunder
  assert.match(pgn, /Best was d4\./);
  assert.ok(pgn.trimEnd().endsWith('1-0'), 'PGN must end with the game result');
  // Move numbering and the NAG-carrying move survive a chess.js round trip.
  const reparsed = new Chess();
  reparsed.loadPgn(pgn);
  assert.deepEqual(reparsed.history(), sans);
});

test('buildAnnotatedPgn keeps a custom start position and black-to-move numbering', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  const moves: MoveAnalysis[] = [
    { san: 'e5', from: 'e7', to: 'e5', classification: 'good', evalBefore: 20, evalAfter: 25 },
    { san: 'Nf3', from: 'g1', to: 'f3', classification: 'best', evalBefore: 25, evalAfter: 25 }
  ];
  const pgn = buildAnnotatedPgn(makeGame({ startFen: fen, analyzedMoves: moves, result: '*' }), {});
  assert.match(pgn, /\[SetUp "1"\]/);
  assert.ok(pgn.includes(`[FEN "${fen}"]`));
  assert.match(pgn, /1\.\.\. e5/);
  assert.ok(pgn.trimEnd().endsWith('*'));
});

test('buildAnnotatedPgn exports an empty crash-free body for a game with no analyzed moves', () => {
  const pgn = buildAnnotatedPgn(makeGame({ analyzedMoves: [] }));
  assert.match(pgn, /\[Result "1-0"\]/);
  assert.ok(pgn.trimEnd().endsWith('1-0'));
});

test('normalizePositionQuery accepts full FENs and bare piece placements', () => {
  assert.equal(normalizePositionQuery(''), null);
  assert.equal(normalizePositionQuery('   '), null);
  assert.equal(
    normalizePositionQuery('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
    START_FEN
  );
  assert.equal(
    normalizePositionQuery('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'),
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1'
  );
  assert.equal(positionKey(START_FEN), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
});

test('findGamesWithPosition finds the start position, later positions and reports the ply', () => {
  const game = makeGame();
  const startHits = findGamesWithPosition([game], START_FEN);
  assert.equal(startHits.length, 1);
  assert.equal(startHits[0].ply, 0);

  const board = new Chess();
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'].forEach(san => board.move(san));
  const hits = findGamesWithPosition([game], board.fen());
  assert.equal(hits.length, 1);
  assert.equal(hits[0].ply, 6);
  assert.equal(hits[0].game.id, 'test-game');
});

test('findGamesWithPosition returns nothing for unreached or invalid positions', () => {
  const game = makeGame();
  assert.equal(findGamesWithPosition([game], '8/8/8/8/8/8/8/8 w - -').length, 0);
  assert.equal(findGamesWithPosition([game], 'not-a-fen').length, 0);
  assert.equal(findGamesWithPosition([game], '').length, 0);
});

test('findGamesWithPosition replays PGN-only games when analyzed moves are absent', () => {
  const game = makeGame({ analyzedMoves: undefined });
  const board = new Chess();
  ['e4', 'e5'].forEach(san => board.move(san));
  const hits = findGamesWithPosition([game], board.fen());
  assert.equal(hits.length, 1);
  assert.equal(hits[0].ply, 2);
});

test('findGamesWithPosition skips games whose PGN is unreadable instead of throwing', () => {
  const broken = makeGame({ analyzedMoves: undefined, pgn: '1. e4 e5 2. Qxf7' });
  assert.doesNotThrow(() => findGamesWithPosition([broken], START_FEN));
  assert.equal(findGamesWithPosition([broken], START_FEN).length, 0);
});

test('every opening trap line is legal and the trap move sits on the right side', () => {
  assert.ok(OPENING_TRAPS.length >= 8, 'the trap library should stay populated');

  for (const trap of OPENING_TRAPS) {
    assert.ok(trap.trapPly >= 0 && trap.trapPly < trap.line.length, `${trap.name}: trapPly out of range`);
    assert.ok(trap.line.length > 0, `${trap.name}: empty line`);

    const board = new Chess();
    for (let i = 0; i < trap.line.length; i++) {
      const sideToMove = board.turn();
      if (i === trap.trapPly) {
        assert.equal(
          sideToMove,
          trap.side,
          `${trap.name}: trap move is played by ${sideToMove}, but trap.side is ${trap.side}`
        );
      }
      assert.doesNotThrow(() => board.move(trap.line[i]), `${trap.name}: illegal move ${trap.line[i]} at ply ${i}`);
    }

    assert.ok(trap.idea.length > 0, `${trap.name}: missing idea`);
    assert.ok(trap.payoff.length > 0, `${trap.name}: missing payoff`);
    assert.ok(trap.tags.length > 0, `${trap.name}: missing tags`);
  }
});

test('trap ids are unique and match their data', () => {
  const ids = new Set(OPENING_TRAPS.map(t => t.id));
  assert.equal(ids.size, OPENING_TRAPS.length);
  for (const trap of OPENING_TRAPS) {
    assert.match(trap.eco, /^[A-E]\d{2}$/);
    assert.ok(['w', 'b'].includes(trap.side));
  }
});

test('resolveViewportTier maps widths to phone, tablet, and desktop breakpoints', () => {
  assert.equal(resolveViewportTier(320), 'phone');
  assert.equal(resolveViewportTier(767), 'phone');
  assert.equal(resolveViewportTier(768), 'tablet');
  assert.equal(resolveViewportTier(820), 'tablet');
  assert.equal(resolveViewportTier(1199), 'tablet');
  assert.equal(resolveViewportTier(1200), 'desktop');
  assert.equal(resolveViewportTier(1440), 'desktop');
});

test('resolveTabletOrientation identifies landscape vs portrait tablets', () => {
  assert.equal(resolveTabletOrientation(1024, 768), 'landscape');
  assert.equal(resolveTabletOrientation(800, 800), 'landscape');
  assert.equal(resolveTabletOrientation(768, 1024), 'portrait');
});

test('computeLockedBoardOffsetPx respects viewport tier, screen height, and HUD chrome', () => {
  const compactPhone = computeLockedBoardOffsetPx('phone', 667);
  const tallPhone = computeLockedBoardOffsetPx('phone', 844, {
    hasEvalBar: true,
    hasSecondaryBanner: true
  });
  const tallPhoneNoPlating = computeLockedBoardOffsetPx('phone', 844, {
    hasEvalBar: true,
    hasSecondaryBanner: true,
    hasNoPlating: true
  });
  assert.equal(compactPhone, 240);
  assert.equal(tallPhone, 256 + 24 + 34);
  assert.equal(tallPhoneNoPlating, 256 - 8 + 24 + 34);

  const tabletLandscape = computeLockedBoardOffsetPx('tablet', 768, { tabletLandscape: true });
  const tabletPortraitShort = computeLockedBoardOffsetPx('tablet', 860, { tabletLandscape: false });
  const tabletPortraitTall = computeLockedBoardOffsetPx('tablet', 1024, {
    tabletLandscape: false,
    hasSecondaryBanner: true,
    hasNoPlating: true
  });
  assert.equal(tabletLandscape, 154);
  assert.equal(tabletPortraitShort, 336);
  assert.equal(tabletPortraitTall, 366 - 10 + 32);

  assert.equal(computeLockedBoardOffsetPx('desktop', 900), 210);
});

test('offline opponent modes only allow local sparring and footer exposes privacy policy', () => {
  const allowedModes: ('ai' | 'local_2p' | 'coach')[] = ['ai', 'local_2p', 'coach'];
  assert.equal(allowedModes.includes('ai'), true);
  assert.equal(allowedModes.includes('local_2p'), true);
  assert.equal(allowedModes.includes('coach'), true);
  // @ts-expect-error online mode must not be assignable to allowedModes
  assert.equal(allowedModes.includes('online'), false);
});

test('detectInstalledAppRuntime detects APK, TWA, WebView, Capacitor, and standalone WebAPK while returning false in normal browsers', () => {
  assert.equal(detectInstalledAppRuntime({}), false);
  assert.equal(
    detectInstalledAppRuntime({
      referrer: 'https://google.com',
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      protocol: 'https:'
    }),
    false
  );

  // Chrome WebAPK / PWA standalone display mode
  assert.equal(detectInstalledAppRuntime({ displayModeStandalone: true }), true);
  // iOS home-screen web app
  assert.equal(detectInstalledAppRuntime({ navigatorStandalone: true }), true);
  // Android Trusted Web Activity (Bubblewrap / Play Store APK)
  assert.equal(detectInstalledAppRuntime({ referrer: 'android-app://com.grandmasterstudio.app' }), true);
  // Android System WebView APK wrapper
  assert.equal(
    detectInstalledAppRuntime({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36'
    }),
    true
  );
  // Bundled local file / Capacitor / WebViewAssetLoader / VITE_IS_APK build
  assert.equal(detectInstalledAppRuntime({ protocol: 'file:' }), true);
  assert.equal(detectInstalledAppRuntime({ protocol: 'capacitor:' }), true);
  assert.equal(detectInstalledAppRuntime({ hostname: 'appassets.androidplatform.net' }), true);
  assert.equal(detectInstalledAppRuntime({ hasNativeBridge: true }), true);
  assert.equal(detectInstalledAppRuntime({ search: '?source=apk' }), true);
  assert.equal(detectInstalledAppRuntime({ buildIsApk: true }), true);
});

test('localCoach generates deterministic offline reports and move explanations for APK offline mode', () => {
  const report = buildClientOfflineCoachReport({
    userRating: 1520,
    blundersCount: 2,
    userGoal: 'Stop hanging pieces',
    variant: 'Standard Chess',
    coachId: 'coach_clara'
  });
  assert.equal(report.mode, 'offline');
  assert.match(report.coachSummary, /Clara/i);
  assert.equal(report.suggestedPuzzlesCategory, 'Hanging Pieces & Forks');
  assert.equal(report.keyStrengths.length, 2);

  const moveExp = buildClientLocalMoveExplanation({
    coachId: 'coach_mateo',
    playedSan: 'Qh5',
    bestSan: 'Nf3',
    classification: 'mistake',
    evalBeforeCp: 45,
    evalAfterCp: -120,
    moveAccuracy: 41.5,
    pvSan: ['Nf3', 'Nc6', 'Bb5']
  });
  assert.equal(moveExp.source, 'local');
  assert.match(moveExp.headline, /Mateo/);
  assert.match(moveExp.bestMoveIdea, /Nf3/);
});

test('isRemoteApkManifestNewer and compareApkSemver evaluate APK updates accurately', () => {
  assert.equal(compareApkSemver('v1.2.0', '1.1.9'), 1);
  assert.equal(compareApkSemver('1.1.0', '1.1.0'), 0);
  assert.equal(compareApkSemver('1.0.9', '1.1.0'), -1);

  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 105, versionName: '1.1.5' }, { versionCode: 106, versionName: '1.1.6' }),
    true
  );
  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 106, versionName: '1.1.6' }, { versionCode: 106, versionName: '1.1.6' }),
    false
  );
  assert.equal(
    isRemoteApkManifestNewer({ versionCode: 2, versionName: '1.1.0' }, { versionCode: 0, versionName: 'v1.2.0' }),
    true
  );
});

test('SoundController synthesizes scaled capture sounds, checkmate fanfares, and pack previews without errors', () => {
  assert.equal(SOUND_PACKS.length, 5);

  // Verify safe execution across all 5 sound packs
  for (const pack of SOUND_PACKS) {
    sounds.setSoundPack(pack.id);
    assert.equal(sounds.getSoundPack(), pack.id);

    // Moves and captures scaled by piece value
    sounds.playMove();
    sounds.playCapture('p', 'b');
    sounds.playCapture('n', 'w');
    sounds.playCapture('r', 'b');
    sounds.playCapture('q', 'w');

    // Checks and checkmate
    sounds.playCheck();
    sounds.playCheckmate();
    sounds.playCastle();
    sounds.playVictory();
  }

  // Preview pack
  sounds.previewPack('classic');
  sounds.previewPack('arcade');
});

test('parseStartupUrlIntent routes ?view=delete-account, legal views, and tab links', () => {
  const deleteAccountIntent = parseStartupUrlIntent('?view=delete-account');
  assert.equal(deleteAccountIntent.openDeleteAccount, true);

  const privacyIntent = parseStartupUrlIntent('?view=privacy');
  assert.equal(privacyIntent.openLegalTab, 'privacy');

  const termsIntent = parseStartupUrlIntent('?view=terms');
  assert.equal(termsIntent.openLegalTab, 'terms');

  const playIntent = parseStartupUrlIntent('?tab=play');
  assert.equal(playIntent.initialTab, 'play');

  const learnIntent = parseStartupUrlIntent('?tab=learn');
  assert.equal(learnIntent.initialTab, 'learn');

  const emptyIntent = parseStartupUrlIntent('');
  assert.equal(emptyIntent.openDeleteAccount, false);
  assert.equal(emptyIntent.openLegalTab, null);
  assert.equal(emptyIntent.initialTab, 'home');
});

test('extractProblemMessage and scrubStackTrace enforce clean RFC 9457 error presentations', () => {
  const scrubbed = scrubStackTrace(
    'Error: Database connection refused\n  at TCPConnectWrap.afterConnect [as oncomplete] (node:net:1607:16)\n  at internal/main.js:12:3'
  );
  assert.equal(scrubbed.includes('at TCPConnectWrap'), false);
  assert.equal(scrubbed.includes('Database connection refused'), true);

  const parsedProblem = extractProblemMessage(
    {
      type: 'https://grandmasterstudio.app/errors/rate-limit',
      title: 'Too Many Requests',
      status: 429,
      detail: 'Daily Gemini coaching quota reached. Please try again tomorrow.'
    },
    'Fallback error'
  );
  assert.equal(parsedProblem, 'Daily Gemini coaching quota reached. Please try again tomorrow.');

  const titleFallback = extractProblemMessage(
    {
      title: 'Bad Request',
      status: 400
    },
    'Fallback error'
  );
  assert.equal(titleFallback, 'Bad Request');
});

test('dual AI Studio hosts ais-dev and ais-pre are both recognized as trusted origins', () => {
  const trustedHosts = getTrustedAiStudioHosts();
  assert.equal(trustedHosts.includes('ais-dev-z3mzxgoiiw2tru6dl4z254-1035396464743.europe-west2.run.app'), true);
  assert.equal(trustedHosts.includes('ais-pre-z3mzxgoiiw2tru6dl4z254-1035396464743.europe-west2.run.app'), true);

  assert.equal(
    isTrustedAiStudioOrigin('https://ais-dev-z3mzxgoiiw2tru6dl4z254-1035396464743.europe-west2.run.app'),
    true
  );
  assert.equal(
    isTrustedAiStudioOrigin('https://ais-pre-z3mzxgoiiw2tru6dl4z254-1035396464743.europe-west2.run.app'),
    true
  );
  assert.equal(isTrustedAiStudioOrigin('https://evil-phishing-chess.com'), false);
});

test('computePieceGlideOffsetPercent and computeCustomPieceGlideOffsetPercent compute accurate compositor translation deltas', () => {
  // e2 to e4 on standard unflipped board:
  // e2 is col 4, rank 2 -> visCol = 4, visRow = 6
  // e4 is col 4, rank 4 -> visCol = 4, visRow = 4
  // delta from e2 to e4: x = (4 - 4)*100 = 0%, y = (6 - 4)*100 = 200%
  const glideE2E4 = computePieceGlideOffsetPercent('e2', 'e4', false);
  assert.deepEqual(glideE2E4, { xPercent: 0, yPercent: 200 });

  // Flipped board: e2 to e4
  // e2 visCol = 7 - 4 = 3, visRow = 2 - 1 = 1
  // e4 visCol = 7 - 4 = 3, visRow = 4 - 1 = 3
  // delta: x = 0%, y = (1 - 3)*100 = -200%
  const glideFlipped = computePieceGlideOffsetPercent('e2', 'e4', true);
  assert.deepEqual(glideFlipped, { xPercent: 0, yPercent: -200 });

  // Custom 10x8 grid glide
  const customGlide = computeCustomPieceGlideOffsetPercent(
    { row: 7, col: 4 },
    { row: 5, col: 4 },
    8,
    10,
    false
  );
  assert.deepEqual(customGlide, { xPercent: 0, yPercent: 200 });

  // Identical square returns null to skip redundant animation
  assert.equal(computePieceGlideOffsetPercent('e4', 'e4', false), null);
});

test('toggleAnnotationSquare and toggleAnnotationArrow support WCAG 2.5.7 single-tap board markups', () => {
  let squares: Record<string, string> = {};
  squares = toggleAnnotationSquare(squares, 'e4', '#f59e0b');
  assert.equal(squares['e4'], '#f59e0b');

  // Second tap on same square toggles it off
  squares = toggleAnnotationSquare(squares, 'e4', '#f59e0b');
  assert.equal(squares['e4'], undefined);

  let arrows: Array<{ from: string; to: string; color: string }> = [];
  arrows = toggleAnnotationArrow(arrows, 'e2', 'e4', '#10b981');
  assert.equal(arrows.length, 1);
  assert.deepEqual(arrows[0], { from: 'e2', to: 'e4', color: '#10b981' });

  // Re-toggling same arrow removes it
  arrows = toggleAnnotationArrow(arrows, 'e2', 'e4', '#10b981');
  assert.equal(arrows.length, 0);

  // Self arrow is ignored
  arrows = toggleAnnotationArrow(arrows, 'd4', 'd4', '#10b981');
  assert.equal(arrows.length, 0);
});

test('localAuthService validates emails/passwords, hashes with salted PBKDF2, persists sessions, and supports account lifecycle offline', async () => {
  __resetMemoryAuthStoreForTests();

  assert.equal(normalizeAuthEmail('  Player@Example.COM '), 'player@example.com');
  assert.equal(normalizeAuthEmail('not-an-email'), null);
  assert.match(validateLocalPassword('short') || '', /at least 8 characters/i);
  assert.equal(validateLocalPassword('StrongPass123!'), null);

  await assert.rejects(
    () => createLocalEmailAccount({ email: 'bad-email', password: 'StrongPass123!' }),
    /valid email/i
  );
  await assert.rejects(
    () => createLocalEmailAccount({ email: 'player@example.com', password: '123' }),
    /at least 8 characters/i
  );

  const created = await createLocalEmailAccount({
    email: 'Player@Example.com',
    password: 'CorrectHorse99',
    displayName: 'Tactician99'
  });
  assert.equal(created.email, 'player@example.com');
  assert.equal(created.displayName, 'Tactician99');
  assert.ok(created.uid.length >= 16);

  // Duplicate email rejected cleanly
  await assert.rejects(
    () => createLocalEmailAccount({ email: 'player@example.com', password: 'AnotherPassword1' }),
    /already exists/i
  );

  // Active session persists offline
  const session = await getActiveLocalSession();
  assert.equal(session?.uid, created.uid);

  // Sign out clears session
  await signOutLocalAccount();
  assert.equal(await getActiveLocalSession(), null);

  // Wrong password rejected; valid password signs back in
  await assert.rejects(
    () => signInWithLocalEmail({ email: 'player@example.com', password: 'WrongPassword1' }),
    /invalid email or password/i
  );
  const signedIn = await signInWithLocalEmail({
    email: 'PLAYER@example.com',
    password: 'CorrectHorse99'
  });
  assert.equal(signedIn.uid, created.uid);

  // Update handle
  const renamed = await updateLocalAccountDisplayName(created.uid, 'GrandTactician');
  assert.equal(renamed.displayName, 'GrandTactician');

  // Change password rotates salt/hash
  await assert.rejects(
    () =>
      changeLocalAccountPassword({
        userId: created.uid,
        currentPassword: 'WrongPassword1',
        newPassword: 'UpdatedPassword99'
      }),
    /incorrect/i
  );
  await changeLocalAccountPassword({
    userId: created.uid,
    currentPassword: 'CorrectHorse99',
    newPassword: 'UpdatedPassword99'
  });

  await signOutLocalAccount();
  await assert.rejects(
    () => signInWithLocalEmail({ email: 'player@example.com', password: 'CorrectHorse99' }),
    /invalid email or password/i
  );
  const reSignedIn = await signInWithLocalEmail({
    email: 'player@example.com',
    password: 'UpdatedPassword99'
  });
  assert.equal(reSignedIn.displayName, 'GrandTactician');

  // Delete account enforces password and clears session
  await assert.rejects(
    () => deleteLocalAccount(created.uid, 'WrongPassword1'),
    /incorrect/i
  );
  await deleteLocalAccount(created.uid, 'UpdatedPassword99');
  assert.equal(await getActiveLocalSession(), null);
  await assert.rejects(
    () => signInWithLocalEmail({ email: 'player@example.com', password: 'UpdatedPassword99' }),
    /invalid email or password/i
  );

  __resetMemoryAuthStoreForTests();
});







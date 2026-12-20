import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  FULL_STRENGTH_ELO,
  MAX_CALIBRATED_ELO,
  MIN_CALIBRATED_ELO,
  NATIVE_ELO_FLOOR,
  clampUciElo,
  getEloProfile,
  resolveEloStrength,
  selectEloCalibratedCandidate
} from './eloCalibration';
import {
  PLAYSTYLE_IDS,
  PLAYSTYLE_PROFILES,
  getPlaystyleEvalWindow,
  normalizePlayStyle,
  scorePlaystyleCandidate,
  selectMoveWithEloAndPlaystyle
} from './playstyleSelector';
import {
  engineGetAIMove,
  getEngineRuntimeStatus,
  resetEngineWorkers
} from './engineClient';
import { createCustomBotProfile } from './chessEngine';
import { stockfish } from './stockfishClient';
import { fairyStockfish } from './fairyStockfishClient';

test('Elo profiles are monotonic and cover 250..3200 with full strength at 2800+', () => {
  const e400 = getEloProfile(400);
  const e900 = getEloProfile(900);
  const e1200 = getEloProfile(1200);
  const e1500 = getEloProfile(1500);
  const e2200 = getEloProfile(2200);
  const e2600 = getEloProfile(2600);
  const e2800 = getEloProfile(2800);
  const e3200 = getEloProfile(3200);

  assert.equal(e400.targetElo, 400);
  assert.equal(getEloProfile(50).targetElo, MIN_CALIBRATED_ELO);
  assert.equal(e3200.targetElo, MAX_CALIBRATED_ELO);

  assert.ok(e400.maxEpDrop > e900.maxEpDrop);
  assert.ok(e900.maxEpDrop > e1200.maxEpDrop);
  assert.ok(e1200.maxEpDrop > e1500.maxEpDrop);
  assert.ok(e1500.maxEpDrop > e2200.maxEpDrop);
  assert.ok(e2200.maxEpDrop > e2600.maxEpDrop);
  assert.ok(e2600.maxEpDrop > e2800.maxEpDrop);

  assert.ok(e400.temperatureEp > e1200.temperatureEp);
  assert.ok(e1200.temperatureEp > e2200.temperatureEp);
  assert.ok(e2200.temperatureEp > e2800.temperatureEp);

  assert.ok(e400.mateIn1Accuracy < e1200.mateIn1Accuracy);
  assert.ok(e1200.mateIn1Accuracy < e2200.mateIn1Accuracy);
  assert.ok(e2200.mateIn1Accuracy < 1);
  assert.equal(e2800.mateIn1Accuracy, 1);

  assert.equal(e1200.useNativeUciElo, false);
  assert.equal(e1500.useNativeUciElo, true);
  assert.equal(e2200.useNativeUciElo, true);
  assert.equal(e2200.useFullStrength, false);
  assert.equal(e2800.useFullStrength, true);
  assert.equal(e2800.useNativeUciElo, false);
  assert.equal(e3200.useFullStrength, true);
  assert.equal(e2800.band, 'max');
  assert.equal(e2800.multipv, 1);

  // Elo bands broaden windows and never invert
  const w400 = getPlaystyleEvalWindow(400);
  const w1200 = getPlaystyleEvalWindow(1200);
  const w2200 = getPlaystyleEvalWindow(2200);
  const w3200 = getPlaystyleEvalWindow(3200);
  assert.ok(w400.maxEpDrop > w1200.maxEpDrop);
  assert.ok(w1200.maxEpDrop > w2200.maxEpDrop);
  assert.ok(w2200.maxEpDrop > w3200.maxEpDrop);
});

test('Seeded Elo selection: 400 loses more expected points than 1200, which loses more than 2200', () => {
  const drops = [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.35];
  const candidates = drops.map((drop, i) => ({ uci: `m${i}`, expectedPoints: 0.8 - drop }));
  const bounds = { min: NATIVE_ELO_FLOOR, max: 3190 };

  const averageLoss = (elo: number, trials: number = 400): number => {
    let total = 0;
    for (let seed = 1; seed <= trials; seed++) {
      const picked = selectEloCalibratedCandidate({
        candidates,
        targetElo: elo,
        bounds,
        seed,
        applyMateFloor: false
      });
      const found = candidates.find(c => c.uci === picked);
      assert.ok(found, `Seed ${seed} returned unknown candidate ${picked}`);
      total += 0.8 - found.expectedPoints;
    }
    return total / trials;
  };

  const loss400 = averageLoss(400);
  const loss1200 = averageLoss(1200);
  const loss2200 = averageLoss(2200);

  assert.ok(loss400 > loss1200 + 0.01, `400 Elo loss ${loss400} must exceed 1200 Elo loss ${loss1200}`);
  assert.ok(loss1200 > loss2200 + 0.002, `1200 Elo loss ${loss1200} must exceed 2200 Elo loss ${loss2200}`);
  assert.ok(loss2200 <= getEloProfile(2200).maxEpDrop + 1e-9, 'High Elo must respect its eval-drop budget');

  // The same ordering must hold for the full playstyle pipeline (balanced).
  const styleCandidates = candidates.slice(0, 5);
  const avgStyleLoss = (elo: number): number => {
    let total = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const picked = selectMoveWithEloAndPlaystyle({
        candidates: styleCandidates,
        targetElo: elo,
        playStyle: 'balanced',
        bounds,
        seed,
        applyMateFloor: false
      });
      const found = styleCandidates.find(c => c.uci === picked)!;
      total += 0.8 - found.expectedPoints;
    }
    return total / 150;
  };
  assert.ok(avgStyleLoss(400) > avgStyleLoss(1200));
  assert.ok(avgStyleLoss(1200) > avgStyleLoss(2200));
});

test('UCI_Elo clamping respects advertised bounds and MultiPV calibration engages below the engine floor', () => {
  const bounds = { min: 1320, max: 3190 };
  assert.equal(clampUciElo(250, bounds), 1320);
  assert.equal(clampUciElo(1200, bounds), 1320);
  assert.equal(clampUciElo(2000, bounds), 2000);
  assert.equal(clampUciElo(3500, bounds), 3190);
  assert.equal(clampUciElo(5000, { min: 1500, max: 2800 }), 2800);

  const low = resolveEloStrength(400, bounds, 20);
  assert.equal(low.useUciElo, false);
  assert.equal(low.belowEngineFloor, true);
  assert.equal(low.strength.kind, 'skill');
  assert.ok(low.multipv >= 4, 'Below engine floor must query MultiPV candidates');
  assert.equal(low.multipv, Math.min(low.profile.multipv, 20));

  const mid = resolveEloStrength(1200, bounds, 20);
  assert.equal(mid.useUciElo, false);
  assert.equal(mid.belowEngineFloor, true);
  assert.equal(mid.strength.kind, 'skill');
  assert.ok(mid.multipv >= 4);

  const native = resolveEloStrength(1500, bounds, 20);
  assert.equal(native.useUciElo, true);
  assert.equal(native.belowEngineFloor, false);
  assert.deepEqual(native.strength, { kind: 'elo', elo: 1500 });
  assert.ok(native.multipv >= 3);

  // Clamped to a lower advertised max
  const capped = resolveEloStrength(2500, { min: 1320, max: 2100 }, 20);
  assert.equal(capped.useUciElo, true);
  assert.deepEqual(capped.strength, { kind: 'elo', elo: 2100 });

  // Target below a non-default advertised floor: do NOT clamp strength up; use MultiPV calibration
  const belowAdvertised = resolveEloStrength(1400, { min: 1600, max: 3000 }, 20);
  assert.equal(belowAdvertised.belowEngineFloor, true);
  assert.equal(belowAdvertised.useUciElo, false);
  assert.equal(belowAdvertised.strength.kind, 'skill');
  assert.ok(belowAdvertised.multipv >= 4);

  const max = resolveEloStrength(2800, bounds, 20);
  assert.equal(max.profile.useFullStrength, true);
  assert.equal(max.useUciElo, false);
  assert.deepEqual(max.strength, { kind: 'full' });
  assert.equal(max.multipv, 1);

  const legalCap = resolveEloStrength(700, bounds, 3);
  assert.equal(legalCap.multipv, 3);

  const clientBounds = stockfish.getDeclaredEloBounds();
  assert.ok(Number.isFinite(clientBounds.min) && Number.isFinite(clientBounds.max));
  assert.ok(clientBounds.max >= clientBounds.min);
  assert.equal(fairyStockfish.getStatus().usesNnue, false);
  assert.equal(FULL_STRENGTH_ELO, 2800);
});

test('Mate-in-1 conversion probability follows Elo calibration deterministically with injected RNG', () => {
  const candidates = [
    { uci: 'mate1', expectedPoints: 0.998, mate: 1 },
    { uci: 'quiet', expectedPoints: 0.55 }
  ];
  const bounds = { min: 1320, max: 3190 };

  const missedByBeginner = selectEloCalibratedCandidate({
    candidates,
    targetElo: 400,
    bounds,
    rng: () => 0.99
  });
  assert.equal(missedByBeginner, 'quiet', '400 Elo must sometimes miss mate in 1');

  const convertedByExpert = selectEloCalibratedCandidate({
    candidates,
    targetElo: 2200,
    bounds,
    rng: () => 0.001
  });
  assert.equal(convertedByExpert, 'mate1');

  const convertedByMaster = selectEloCalibratedCandidate({
    candidates,
    targetElo: 3200,
    bounds,
    rng: () => 0.99,
    applyMateFloor: false
  });
  assert.equal(convertedByMaster, 'mate1', 'Full-strength engine always takes the best/mating line');
});

test('Playstyles measurably differentiate equal-eval candidates within the Elo eval-drop budget', () => {
  const fen = '3q1brk/1p3pp1/8/8/8/8/5PPP/RNBQK2R w K - 0 9';
  const board = new Chess(fen);
  for (const move of [
    { from: 'd1', to: 'h5' },
    { from: 'e1', to: 'g1' },
    { from: 'd1', to: 'd8' }
  ]) {
    const probe = new Chess(fen);
    assert.ok(probe.move(move), `Expected ${move.from}${move.to} to be legal in fixture`);
  }
  assert.ok(board);

  // Style heuristic directions on equal-eval candidates:
  // Qh5+ = attacking/checking queen sortie; O-O = safe/solid; Qxd8 = simplification/queen trade.
  assert.ok(
    scorePlaystyleCandidate(fen, 'd1h5', 'aggressive') > scorePlaystyleCandidate(fen, 'e1g1', 'aggressive'),
    'Aggressive must prefer the king attack over castling'
  );
  assert.ok(
    scorePlaystyleCandidate(fen, 'd1h5', 'tactical') > scorePlaystyleCandidate(fen, 'e1g1', 'tactical'),
    'Tactical must prefer the forcing check'
  );
  assert.ok(
    scorePlaystyleCandidate(fen, 'e1g1', 'solid') > scorePlaystyleCandidate(fen, 'd1h5', 'solid'),
    'Solid must prefer castling over a queen sortie'
  );
  assert.ok(
    scorePlaystyleCandidate(fen, 'd1d8', 'endgame') > scorePlaystyleCandidate(fen, 'd1h5', 'endgame'),
    'Endgame grinder must prefer the queen trade'
  );
  assert.ok(
    scorePlaystyleCandidate(fen, 'd1h5', 'defensive') === scorePlaystyleCandidate(fen, 'd1h5', 'solid'),
    'Defensive alias maps to solid'
  );
  assert.equal(scorePlaystyleCandidate(fen, 'd1h5', 'balanced'), 0);
  assert.equal(normalizePlayStyle('chaotic'), 'gambiteer');

  const candidates = [
    { uci: 'd1h5', expectedPoints: 0.62 },
    { uci: 'e1g1', expectedPoints: 0.62 },
    { uci: 'd1d8', expectedPoints: 0.62 }
  ];
  const bounds = { min: 1320, max: 3190 };
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

  const counts = (playStyle: string, elo = 2500) => {
    const out: Record<string, number> = { d1h5: 0, e1g1: 0, d1d8: 0 };
    for (const seed of seeds) {
      const picked = selectMoveWithEloAndPlaystyle({
        candidates,
        targetElo: elo,
        playStyle,
        fen,
        bounds,
        seed,
        applyMateFloor: false
      });
      assert.ok(picked && picked in out, `Unexpected move ${picked}`);
      out[picked] += 1;
    }
    return out;
  };

  const aggressive = counts('aggressive');
  const tactical = counts('tactical');
  const solid = counts('solid');
  const endgame = counts('endgame');
  assert.ok(aggressive.d1h5 > aggressive.e1g1 + aggressive.d1d8, `Aggressive counts: ${JSON.stringify(aggressive)}`);
  assert.ok(tactical.d1h5 > tactical.e1g1 + tactical.d1d8, `Tactical counts: ${JSON.stringify(tactical)}`);
  assert.ok(solid.e1g1 > solid.d1h5 + solid.d1d8, `Solid counts: ${JSON.stringify(solid)}`);
  assert.ok(endgame.d1d8 > endgame.d1h5 + endgame.e1g1, `Endgame counts: ${JSON.stringify(endgame)}`);

  // Elo fidelity: at 2200 a style-preferred move that drops > maxEpDrop is NOT selectable.
  assert.ok(getEloProfile(2200).maxEpDrop < 0.03);
  const budgetCandidates = [
    { uci: 'd1h5', expectedPoints: 0.62 },
    { uci: 'd1d8', expectedPoints: 0.59 }
  ];
  for (const style of ['aggressive', 'solid', 'endgame', 'tactical']) {
    for (let seed = 1; seed <= 25; seed++) {
      const picked = selectMoveWithEloAndPlaystyle({
        candidates: budgetCandidates,
        targetElo: 2200,
        playStyle: style,
        fen,
        bounds,
        seed,
        applyMateFloor: false
      });
      assert.equal(picked, 'd1h5', `${style} at 2200 must not exceed its Elo eval-drop budget`);
    }
  }

  // Full-strength Max tier ignores style bias for non-equal eval lines.
  const maxPick = selectMoveWithEloAndPlaystyle({
    candidates: [
      { uci: 'd1h5', expectedPoints: 0.61 },
      { uci: 'd1d8', expectedPoints: 0.62 }
    ],
    targetElo: 3200,
    playStyle: 'aggressive',
    fen,
    bounds,
    seed: 1,
    applyMateFloor: false
  });
  assert.equal(maxPick, 'd1d8');

  // Metadata completeness for all six canonical playstyles.
  assert.equal(PLAYSTYLE_IDS.length, 6);
  for (const id of PLAYSTYLE_IDS) {
    const def = PLAYSTYLE_PROFILES[id];
    assert.equal(def.id, id);
    assert.ok(def.label.length > 0);
    assert.ok(def.description.length > 0);
    assert.ok(def.aliases.includes(id));
  }
});

test('Runtime diagnostics expose honest isolation, lane health, and active Elo/playstyle configuration', async () => {
  resetEngineWorkers();
  const status = getEngineRuntimeStatus();
  assert.equal(
    status.crossOriginIsolated,
    typeof crossOriginIsolated !== 'undefined' ? Boolean(crossOriginIsolated) : false
  );
  assert.equal(typeof status.workersSupported, 'boolean');
  assert.equal(status.fairyStockfish.usesNnue, false);
  for (const lane of ['search', 'analysis', 'review', 'hint', 'play'] as const) {
    const laneState = status.lanes[lane];
    assert.equal(typeof laneState.inCooldown, 'boolean');
    assert.equal(typeof laneState.hasWorker, 'boolean');
    assert.equal(typeof laneState.pending, 'number');
  }
  assert.equal(status.eloCalibration.minElo, 250);
  assert.equal(status.eloCalibration.maxElo, 3200);
  assert.equal(status.eloCalibration.nativeFloor, 1320);
  assert.equal(status.eloCalibration.fullStrengthAt, 2800);
  assert.deepEqual(status.eloCalibration.playstyles, [
    'aggressive',
    'solid',
    'tactical',
    'gambiteer',
    'endgame',
    'balanced'
  ]);

  try {
    const bot = {
      ...createCustomBotProfile(400),
      playStyle: 'aggressive' as const,
      blunderRate: 0,
      depth: 1
    };
    const move = await engineGetAIMove(new Chess(), bot, { allowStockfish: false });
    assert.ok(move, 'Fallback engine must return a legal move');
    const after = getEngineRuntimeStatus();
    assert.ok(after.activeBotConfig);
    assert.equal(after.activeBotConfig?.elo, 400);
    assert.equal(after.activeBotConfig?.targetElo, 400);
    assert.equal(after.activeBotConfig?.playStyle, 'aggressive');
    assert.equal(after.activeBotConfig?.belowEngineFloor, true);
    assert.equal(after.activeBotConfig?.useNativeUciElo, false);
    assert.equal(after.activeBotConfig?.useFullStrength, false);
    assert.ok((after.activeBotConfig?.multipv ?? 0) >= 4);
  } finally {
    resetEngineWorkers();
  }
});

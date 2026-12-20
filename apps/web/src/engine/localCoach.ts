export interface ClientOfflineCoachReport {
  coachSummary: string;
  keyStrengths: string[];
  areasForImprovement: string[];
  tacticalTakeaway: string;
  suggestedPuzzlesCategory: string;
  openingTip: string;
  mode: 'offline';
}

export interface ClientMoveCoachExplanation {
  headline: string;
  whyMoveWorkedOrFailed: string;
  bestMoveIdea: string;
  coachTip: string;
  source: 'local';
}

const CLIENT_COACH_PERSONAS: Record<
  string,
  { name: string; title: string; focusTagline: string }
> = {
  coach_mateo: {
    name: 'Mateo',
    title: 'Grandmaster Tactician',
    focusTagline: 'forcing calculation and tactical alertness'
  },
  coach_helena: {
    name: 'Helena',
    title: 'Positional Strategist',
    focusTagline: 'prophylaxis, pawn structure, and central outposts'
  },
  coach_kenji: {
    name: 'Kenji',
    title: 'Opening Specialist',
    focusTagline: 'repertoire move orders and opening tempo'
  },
  coach_soraya: {
    name: 'Soraya',
    title: 'Endgame Master',
    focusTagline: 'king activation, opposition, and endgame conversion'
  },
  coach_clara: {
    name: 'Clara',
    title: 'Practical Mentor',
    focusTagline: 'blunder-check habits and practical decision making'
  }
};

const CLIENT_COACH_GUIDANCE: Record<
  string,
  {
    suggestedCategory: string;
    takeaway: string;
    openingTip: string;
    strengthNote: string;
    improveNote: string;
  }
> = {
  coach_mateo: {
    suggestedCategory: 'Pin & Skewer',
    takeaway: 'List every forcing check, capture, and direct threat one ply deeper before choosing a variation.',
    openingTip: 'Aim piece activity early at f7/f2 and open central lines when the opponent delays castling.',
    strengthNote: 'Alertness to tactical targets around exposed kings',
    improveNote: 'Verify intermediate zwischenzug replies inside forcing exchanges'
  },
  coach_helena: {
    suggestedCategory: 'Positional Outposts',
    takeaway: 'When no immediate tactic exists, improve your worst minor piece toward a permanent central outpost.',
    openingTip: 'Keep central pawn tension flexible until you know which file belongs to your rooks.',
    strengthNote: 'Disciplined early piece coordination and structural patience',
    improveNote: 'Anticipate opponent pawn breaks (...c5 or ...f5) before expanding on the wings'
  },
  coach_kenji: {
    suggestedCategory: 'Development & Tempo',
    takeaway: 'Connect every opening pawn advance directly to piece activation and timely castling.',
    openingTip: 'Anchor two clear move-order setups against 1.e4 and 1.d4 to enter middlegames ahead on the clock.',
    strengthNote: 'Willingness to contest central territory from move one',
    improveNote: 'Avoid moving the same minor piece twice before finishing development'
  },
  coach_soraya: {
    suggestedCategory: 'Rook Endgames',
    takeaway: 'Keep your rook active behind passed pawns and march your king to the center as soon as queens come off.',
    openingTip: 'Favor clean exchanges that leave your opponent with fragmented pawn islands for the endgame.',
    strengthNote: 'Composure when simplifying into technical endgames',
    improveNote: 'Create a second weakness on the opposite flank instead of pushing prematurely'
  },
  coach_clara: {
    suggestedCategory: 'Hanging Pieces & Forks',
    takeaway: 'Take a 3-second blunder check before every release: verify undefended pieces and back-rank checks.',
    openingTip: 'Choose cohesive classical setups where every minor piece protects a neighbor.',
    strengthNote: 'Resilience and fighting spirit in practical positions',
    improveNote: 'Scan destination squares twice before releasing pieces in sharp positions'
  }
};

function resolveClientCoach(coachId?: string) {
  if (coachId && CLIENT_COACH_PERSONAS[coachId]) {
    return { id: coachId, ...CLIENT_COACH_PERSONAS[coachId] };
  }
  return { id: 'coach_mateo', ...CLIENT_COACH_PERSONAS.coach_mateo };
}

export function buildClientOfflineCoachReport(params: {
  userRating?: number;
  blundersCount?: number;
  userGoal?: string;
  variant?: string;
  playerColor?: string;
  coachId?: string;
}): ClientOfflineCoachReport {
  const coach = resolveClientCoach(params.coachId);
  const guidance = CLIENT_COACH_GUIDANCE[coach.id] || CLIENT_COACH_GUIDANCE.coach_mateo;
  const rating = Number(params.userRating) || 1200;
  const blunders = Number(params.blundersCount) || 0;
  const goal = (params.userGoal || '').toLowerCase();
  const variant = params.variant || 'Standard Chess';

  let suggestedPuzzlesCategory = guidance.suggestedCategory;
  let tacticalTakeaway = guidance.takeaway;
  let openingTip =
    variant === 'Standard Chess'
      ? guidance.openingTip
      : `In ${variant}, ${guidance.openingTip.charAt(0).toLowerCase()}${guidance.openingTip.slice(1)}`;
  let summaryFocus = coach.focusTagline;

  if (goal.includes('endgame') || goal.includes('rook') || goal.includes('pawn')) {
    suggestedPuzzlesCategory = 'Rook Endgames';
    tacticalTakeaway =
      'In rook endgames, place your rook behind passed pawns and activate your King toward the center immediately.';
    openingTip =
      'Aim for clean pawn structures with minimal isolated islands so your endgame remains resilient.';
    summaryFocus = 'king activation and pawn-race calculation in simplified positions';
  } else if (goal.includes('opening') || goal.includes('trap') || goal.includes('development')) {
    suggestedPuzzlesCategory = 'Development & Tempo';
    tacticalTakeaway =
      'Avoid moving the same minor piece twice in the opening unless winning material or forcing a structural concession.';
    openingTip = `In ${variant}, fight directly for central squares (d4/e4/d5/e5) and castle early before opening central files.`;
    summaryFocus = 'opening development tempo and early king safety';
  } else if (goal.includes('chaturanga') || goal.includes('variant') || goal.includes('custom')) {
    suggestedPuzzlesCategory = 'Tactical Motif';
    tacticalTakeaway =
      'Map out leaping piece ranges (like Knights and Gajas) two moves ahead—they bypass pawn chains.';
    openingTip =
      'In historical and fairy variants, coordinate non-linear jumpers with central pawns before trading major pieces.';
    summaryFocus = 'piece coordination and asymmetric threat calculation';
  } else if (goal.includes('blunder') || goal.includes('mistake') || blunders > 0) {
    suggestedPuzzlesCategory = 'Hanging Pieces & Forks';
    tacticalTakeaway =
      'Run a 3-second blunder check before clicking: verify that your destination square and back rank stay defended.';
    openingTip =
      'Choose solid, well-protected piece posts over sharp gambits until your tactical scan becomes automatic.';
    summaryFocus = `eliminating unforced tactical oversights (${blunders} flagged recently)`;
  }

  return {
    coachSummary: `Coach ${coach.name} (${coach.title}) assessment for ${rating} Elo (${variant}): prioritize ${summaryFocus}. Consistent repetition in ${suggestedPuzzlesCategory.toLowerCase()} yields the fastest rating climb.`,
    keyStrengths: [
      rating >= 1400 ? guidance.strengthNote : 'Willingness to contest central territory early',
      blunders === 0
        ? 'Clean tactical discipline across recent turns'
        : 'Resourcefulness in dynamic middlegame positions'
    ],
    areasForImprovement: [
      guidance.improveNote,
      `Deepen pattern recognition around ${suggestedPuzzlesCategory.toLowerCase()}`
    ],
    tacticalTakeaway,
    suggestedPuzzlesCategory,
    openingTip,
    mode: 'offline'
  };
}

export function buildClientLocalMoveExplanation(params: {
  coachId?: string;
  playedSan?: string;
  bestSan?: string;
  classification?: string;
  evalBeforeCp?: number;
  evalAfterCp?: number;
  moveAccuracy?: number;
  pvSan?: string[];
  threats?: string[];
}): ClientMoveCoachExplanation {
  const coach = resolveClientCoach(params.coachId);
  const guidance = CLIENT_COACH_GUIDANCE[coach.id] || CLIENT_COACH_GUIDANCE.coach_mateo;
  const played = params.playedSan || 'Your move';
  const best = params.bestSan || played;
  const cls = (params.classification || 'good').toLowerCase();
  const hasAcc = typeof params.moveAccuracy === 'number';
  const acc = hasAcc ? `${params.moveAccuracy!.toFixed(1)}%` : null;
  const beforePawns = ((params.evalBeforeCp || 0) / 100).toFixed(1);
  const afterPawns = ((params.evalAfterCp || 0) / 100).toFixed(1);
  const pvText = Array.isArray(params.pvSan) && params.pvSan.length > 0 ? params.pvSan.join(' ') : best;
  const threatText =
    Array.isArray(params.threats) && params.threats.length > 0
      ? `Watch targets on ${params.threats.join(', ')}.`
      : 'Keep pieces mutually defended and control central squares.';

  if (cls === 'brilliant') {
    return {
      headline: acc ? `${coach.name}: ${played} is Brilliant (${acc})` : `${coach.name}: ${played} is Brilliant!`,
      whyMoveWorkedOrFailed: `${played} sacrifices material or steps into tension to seize lasting initiative (${beforePawns} → ${afterPawns}).`,
      bestMoveIdea: `The critical follow-up line is ${pvText}, maintaining active piece pressure.`,
      coachTip: `${guidance.takeaway} ${threatText}`,
      source: 'local'
    };
  }
  if (cls === 'great' || cls === 'best' || cls === 'book') {
    return {
      headline: acc ? `${coach.name}: ${played} hits ${acc}` : `${coach.name}: ${played} is top choice`,
      whyMoveWorkedOrFailed: `${played} keeps optimal evaluation (${beforePawns} → ${afterPawns}) aligned with ${coach.focusTagline}.`,
      bestMoveIdea: `Continuation idea: ${pvText}.`,
      coachTip: `${guidance.takeaway} ${threatText}`,
      source: 'local'
    };
  }
  if (cls === 'excellent' || cls === 'good') {
    return {
      headline: acc ? `${coach.name}: ${played} is solid (${acc})` : `${coach.name}: ${played} is solid`,
      whyMoveWorkedOrFailed: `${played} preserves structural balance (${beforePawns} → ${afterPawns}), though ${best} put slightly more pressure on the position.`,
      bestMoveIdea: `Comparing ${played} vs ${best}: ${pvText} gains an extra tempo on active squares.`,
      coachTip: `${guidance.takeaway} ${threatText}`,
      source: 'local'
    };
  }

  return {
    headline: acc
      ? `${coach.name}: ${played} dropped to ${acc}`
      : best !== played
      ? `${coach.name}: ${played} overlooks ${best}`
      : `${coach.name}: ${played} weakens the position`,
    whyMoveWorkedOrFailed: `${played} shifted the evaluation from ${beforePawns} to ${afterPawns}, allowing the opponent cleaner counterplay or tactical targets.`,
    bestMoveIdea: `${best} was best here — continuing with ${pvText} neutralizes threats and preserves coordination.`,
    coachTip: `${guidance.takeaway} ${threatText}`,
    source: 'local'
  };
}

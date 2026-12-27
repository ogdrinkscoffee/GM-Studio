import { GameHistoryItem, CoachId } from '../types/chess';
import { isGameUnreviewed } from './batchAudit';
import { extractBlunderDrills } from './blunderBuster';
import { getCoachDefinition } from './coaches';
import {
  OPENING_REPERTOIRE,
  RepertoireLine,
  loadCustomRepertoire,
  loadOpeningProgress
} from './openingRepertoire';
import {
  SrsCard,
  computeSrsDailySummary,
  syncSrsCardsWithMatches
} from './spacedRepetition';

export interface GuidedPlanStep {
  id: 'mistakes' | 'daily_puzzle' | 'opening_coach';
  title: string;
  subtitle: string;
  ctaLabel: string;
  completed: boolean;
  badgeText: string;
}

export interface GuidedDailyPlanSummary {
  completedCount: number;
  totalCount: number;
  completionPct: number;
  dueMistakeCount: number;
  unreviewedGamesCount: number;
  focusLine: RepertoireLine;
  steps: GuidedPlanStep[];
}

export function buildGuidedDailyPlan(params: {
  matches: GameHistoryItem[];
  srsCards: SrsCard[];
  dailySolvedToday: boolean;
  dailyPuzzleRating: number;
  dailyStreak: number;
  activeCoachId?: CoachId;
  nowMs?: number;
}): GuidedDailyPlanSummary {
  const {
    matches,
    srsCards,
    dailySolvedToday,
    dailyPuzzleRating,
    dailyStreak,
    activeCoachId,
    nowMs = Date.now()
  } = params;

  const synced = syncSrsCardsWithMatches(srsCards, matches, nowMs);
  const srsSummary = computeSrsDailySummary(synced.cards, nowMs);
  const unreviewedGamesCount = matches.filter(
    m => m.variant === 'standard' && !m.startCustomConfig && isGameUnreviewed(m)
  ).length;
  const blunderDrillsCount = extractBlunderDrills(matches, {
    includeMistakes: true,
    minWinDropPct: 12
  }).length;

  // Step 1: Mistake Review Loop (Blunder Buster / SM-2 Queue)
  const mistakesCompleted =
    (srsSummary.totalCards > 0 && srsSummary.dueNowCount === 0 && srsSummary.reviewedTodayCount > 0) ||
    (blunderDrillsCount === 0 && unreviewedGamesCount === 0 && matches.length > 0 && srsSummary.reviewedTodayCount > 0);

  let step1Title = 'Clear Mistake Queue';
  let step1Subtitle = 'Zero errors due — play or review games to build fresh drills.';
  let step1Cta = 'Open Drills';
  let step1Badge = '0 due';

  if (srsSummary.dueNowCount > 0) {
    step1Title = 'Review Due Mistakes';
    step1Subtitle = `${srsSummary.dueNowCount} ${
      srsSummary.dueNowCount === 1 ? 'position' : 'positions'
    } scheduled for active recall today.`;
    step1Cta = `Drill (${srsSummary.dueNowCount})`;
    step1Badge = `${srsSummary.dueNowCount} due`;
  } else if (unreviewedGamesCount > 0) {
    step1Title = 'Audit Unreviewed Games';
    step1Subtitle = `Scan ${unreviewedGamesCount} saved ${
      unreviewedGamesCount === 1 ? 'game' : 'games'
    } to auto-build mistake drills.`;
    step1Cta = 'Auto-Audit';
    step1Badge = `${unreviewedGamesCount} new`;
  } else if (mistakesCompleted) {
    step1Title = 'Mistake Queue Cleared';
    step1Subtitle = `Reviewed ${srsSummary.reviewedTodayCount} card(s) · ${srsSummary.masteredCount} mastered.`;
    step1Cta = 'Review All';
    step1Badge = 'Done';
  }

  // Step 2: Daily Tactical Challenge
  const step2Completed = dailySolvedToday;
  const step2Badge = step2Completed
    ? 'Done'
    : dailyStreak > 0
    ? `${dailyStreak}d streak`
    : `${dailyPuzzleRating} Elo`;

  // Step 3: Opening Repertoire & Coach Focus
  const customLines = loadCustomRepertoire();
  const allLines = [...customLines, ...OPENING_REPERTOIRE];
  const openingProgress = loadOpeningProgress();
  const unpracticedLine =
    allLines.find(line => (openingProgress[line.id]?.attempts ?? 0) === 0) ?? allLines[0];
  const practicedToday = allLines.some(line => {
    const rec = openingProgress[line.id];
    if (!rec?.lastPracticed) return false;
    const todayIso = new Date(nowMs).toISOString().split('T')[0];
    return rec.lastPracticed.startsWith(todayIso);
  });
  const coach = getCoachDefinition(activeCoachId);

  const steps: GuidedPlanStep[] = [
    {
      id: 'mistakes',
      title: step1Title,
      subtitle: step1Subtitle,
      ctaLabel: step1Cta,
      completed: mistakesCompleted,
      badgeText: step1Badge
    },
    {
      id: 'daily_puzzle',
      title: step2Completed ? 'Daily Tactic Solved' : 'Daily Tactical Check',
      subtitle: step2Completed
        ? `Rated ${dailyPuzzleRating} · Keep your calculation sharp with Rush.`
        : `Rated ${dailyPuzzleRating} · One key tactical motif to warm up.`,
      ctaLabel: step2Completed ? 'Replay' : 'Solve',
      completed: step2Completed,
      badgeText: step2Badge
    },
    {
      id: 'opening_coach',
      title: practicedToday ? 'Repertoire Sharp Today' : `Drill: ${unpracticedLine.name}`,
      subtitle: practicedToday
        ? `Spar against Coach ${coach.name} or sharpen another line.`
        : `${unpracticedLine.eco} (${unpracticedLine.side === 'w' ? 'White' : 'Black'}) · Build automatic recall.`,
      ctaLabel: practicedToday ? 'Spar Coach' : 'Practice',
      completed: practicedToday,
      badgeText: practicedToday ? 'Done' : unpracticedLine.eco
    }
  ];

  const completedCount = steps.filter(s => s.completed).length;

  return {
    completedCount,
    totalCount: steps.length,
    completionPct: Math.round((completedCount / steps.length) * 100),
    dueMistakeCount: srsSummary.dueNowCount,
    unreviewedGamesCount,
    focusLine: unpracticedLine,
    steps
  };
}

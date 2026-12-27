import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  BOARD_STAGE_FRAME_CLASSES,
  BOARD_WORKSPACE_COLUMNS_CLASSES,
  BOARD_WORKSPACE_RAIL_CLASSES,
  BOARD_WORKSPACE_SHELL_CLASSES,
  BOARD_WORKSPACE_STAGE_CLASSES,
  BoardWorkspaceSkeleton,
  CardsWorkspaceSkeleton,
  ChessStudioSkeleton,
  CoachCardSkeleton,
  DEFAULT_ANTI_FLASH_MS,
  DLC_PACK_CARD_CLASSES,
  EVAL_BAR_HORIZONTAL_FRAME_CLASSES,
  EVAL_BAR_VERTICAL_FRAME_CLASSES,
  EvalBarSkeleton,
  InlineRefreshHairline,
  ListItemSkeleton,
  ModalContentSkeleton,
  MoveListSkeleton,
  REVIEW_TIMELINE_FRAME_CLASSES,
  Skeleton,
  SkeletonCard,
  SkeletonRow,
  SkeletonText,
  SyncRegion,
  resolveStudioSkeletonKind,
  resolveSubsystemLoadingView
} from './Skeleton';
import { BoardWorkspaceLayout } from '../BoardWorkspaceLayout';
import {
  AndroidUpdateBannerModal,
  shouldDisplayAndroidUpdateModal
} from '../AndroidUpdateBanner';
import type { AndroidUpdateState } from '../../utils/androidBridge';
import {
  buildStudioBackupJson,
  decryptVaultPayload,
  deriveVaultAuthToken,
  encryptVaultPayload,
  parseStudioBackupJson
} from '../../utils/cloudSyncClient';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  resolveInitialCookieConsent
} from '../CookieConsentBanner';
import { resolveBoardFlippedForMatch } from '../../hooks/useActiveMatchPersistence';
import type { UserProfile } from '../../types/chess';

function render(node: React.ReactElement): string {
  return renderToStaticMarkup(node);
}

const TEST_PROFILE: UserProfile = {
  id: 'vault-tester',
  username: 'VaultTester',
  title: 'FM',
  avatarSeed: 'n',
  ratings: { bullet: 1600, blitz: 1700, rapid: 1800, puzzles: 1950, variants: 1500 },
  ratingHistory: { bullet: [], blitz: [], rapid: [], puzzles: [], variants: [] },
  stats: {
    gamesPlayed: 12,
    wins: 7,
    draws: 2,
    losses: 3,
    puzzlesSolved: 40,
    puzzlesAttempted: 50,
    highestRating: 1950,
    currentStreak: 3
  },
  settings: {
    appTheme: 'studio_charcoal',
    colorMode: 'dark',
    boardTheme: 'wood',
    matchBoardToPieces: false,
    customBoards: [],
    pieceSet: 'classic',
    kingFinial: 'crescent',
    soundEnabled: true,
    soundVolume: 0.7,
    hapticsEnabled: true,
    batterySaver: false,
    evalBarPosition: 'left',
    boardSize: 100,
    showLiveEval: true,
    showCoordinates: 'inside',
    showBestMoveArrow: true,
    autoQueen: true,
    moveInputMethod: 'both',
    keyboardControl: false,
    notationInput: false,
    autoFlipLocal2P: false,
    premoveMode: '2',
    aiThinkingMode: 'human',
    highlightLegalMoves: true,
    engineMaxDepth: 10
  }
};

test('Skeleton primitives emit theme-aware tokens and aria attributes without light/dark hex leaks', () => {
  const primHtml = render(React.createElement(Skeleton, { width: 120, height: 20 }));
  assert.match(primHtml, /aria-hidden="true"/);
  assert.match(primHtml, /gm-skeleton/);

  const staticHtml = render(React.createElement(Skeleton, { width: 80, height: 14, variant: 'static' }));
  assert.match(staticHtml, /gm-skeleton-static/);

  const textHtml = render(React.createElement(SkeletonText, { lines: 3 }));
  assert.match(textHtml, /aria-hidden="true"/);

  const cardHtml = render(React.createElement(SkeletonCard, { lines: 2 }));
  assert.match(cardHtml, /var\(--gm-card-2\)/);
  assert.match(cardHtml, /var\(--gm-border\)/);

  const rowHtml = render(React.createElement(SkeletonRow, { compact: true }));
  assert.match(rowHtml, /min-h-\[42px\]/);

  const evalHtml = render(React.createElement(EvalBarSkeleton, { horizontal: false }));
  assert.match(evalHtml, /gm-skeleton/);
  assert.match(evalHtml, /var\(--gm-card-2\)/);

  const movesHtml = render(React.createElement(MoveListSkeleton, { rows: 4 }));
  assert.match(movesHtml, /aria-busy="true"/);
  assert.match(movesHtml, /var\(--gm-card\)/);

  const coachHtml = render(React.createElement(CoachCardSkeleton, { lines: 2 }));
  assert.match(coachHtml, /aria-busy="true"/);
  assert.match(coachHtml, /Generating coach breakdown/);

  const listHtml = render(React.createElement(ListItemSkeleton, { count: 3, label: 'Loading puzzles' }));
  assert.match(listHtml, /aria-busy="true"/);
  assert.match(listHtml, /Loading puzzles/);

  const modalHtml = render(React.createElement(ModalContentSkeleton, { rows: 2 }));
  assert.match(modalHtml, /aria-busy="true"/);
});

test('Route-aware ChessStudioSkeleton picks board vs cards layout matching active workspace', () => {
  assert.equal(resolveStudioSkeletonKind('play', { playSection: 'hub' }), 'board');
  assert.equal(resolveStudioSkeletonKind('play', { playSection: 'variants' }), 'cards');
  assert.equal(resolveStudioSkeletonKind('play', { playSection: 'tournaments' }), 'cards');
  assert.equal(resolveStudioSkeletonKind('play', { playSection: 'engines' }), 'board');
  assert.equal(resolveStudioSkeletonKind('puzzles', { puzzlesSection: 'tactics' }), 'board');
  assert.equal(resolveStudioSkeletonKind('puzzles', { puzzlesSection: 'battle' }), 'board');
  assert.equal(resolveStudioSkeletonKind('learn', { learnSection: 'puzzles' }), 'board');
  assert.equal(resolveStudioSkeletonKind('learn', { learnSection: 'coaches' }), 'cards');
  assert.equal(resolveStudioSkeletonKind('analyze', { analyzeSection: 'board' }), 'board');
  assert.equal(resolveStudioSkeletonKind('analyze', { analyzeSection: 'editor' }), 'board');
  assert.equal(resolveStudioSkeletonKind('analyze', { analyzeSection: 'overview' }), 'cards');
  assert.equal(resolveStudioSkeletonKind('analyze', { analyzeSection: 'scouting' }), 'cards');
  assert.equal(resolveStudioSkeletonKind('courses'), 'cards');

  const boardHtml = render(React.createElement(ChessStudioSkeleton, { activeTab: 'play', playSection: 'bots' }));
  assert.match(boardHtml, /Loading play board workspace/);
  assert.match(boardHtml, /aspect-square/);
  // Phone branch renders mobile top bar, horizontal eval bar, and bottom dock placeholders
  assert.match(boardHtml, /md:hidden/);
  assert.match(boardHtml, /grid-cols-4/);

  const noSubNavBoardHtml = render(
    React.createElement(ChessStudioSkeleton, { activeTab: 'play', playSection: 'arena', showSubNav: false })
  );
  assert.doesNotMatch(noSubNavBoardHtml, /h-11 w-full rounded-xl border p-1\.5/);

  const cardsHtml = render(React.createElement(ChessStudioSkeleton, { activeTab: 'courses' }));
  assert.match(cardsHtml, /Loading courses workspace/);
  assert.match(cardsHtml, /grid-cols-1 sm:grid-cols-2 lg:grid-cols-3/);
  // Courses has no hub sub-nav bar
  assert.doesNotMatch(cardsHtml, /h-11 w-full rounded-xl border p-1\.5/);

  assert.match(render(React.createElement(BoardWorkspaceSkeleton)), /aria-busy="true"/);
  assert.match(render(React.createElement(CardsWorkspaceSkeleton)), /aria-busy="true"/);
});

test('AndroidUpdateBanner visibility and determinate download bar vs skeleton states', () => {
  const baseState: AndroidUpdateState = {
    status: 'idle',
    isManual: false,
    currentVersion: '1.0.5',
    currentVersionCode: 10005,
    latestVersion: '1.0.5',
    latestVersionCode: 10005,
    bytesDownloaded: 0,
    totalBytes: 0,
    progressPercent: 0,
    releaseNotes: null,
    expectedSha256: null,
    installerMode: null,
    errorCode: null,
    errorMessage: null,
    isCancelled: false,
    updateSource: null,
    releaseUrl: null
  };

  assert.equal(shouldDisplayAndroidUpdateModal({ ...baseState, status: 'checking', isManual: true }, false), false);
  assert.equal(shouldDisplayAndroidUpdateModal({ ...baseState, status: 'checking', isManual: false }, true), false);
  assert.equal(shouldDisplayAndroidUpdateModal({ ...baseState, status: 'up_to_date', isManual: false }, true), false);

  assert.equal(shouldDisplayAndroidUpdateModal({ ...baseState, status: 'checking', isManual: true }, true), true);
  assert.equal(shouldDisplayAndroidUpdateModal({ ...baseState, status: 'up_to_date', isManual: true }, true), true);
  assert.equal(shouldDisplayAndroidUpdateModal({ ...baseState, status: 'available' }, true, true), false);

  const checkingHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: { ...baseState, status: 'checking', isManual: true }
    })
  );
  assert.match(checkingHtml, /Checking for updates/);
  assert.match(checkingHtml, /aria-busy="true"/);

  const upToDateHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: { ...baseState, status: 'up_to_date', isManual: true }
    })
  );
  assert.match(upToDateHtml, /You are up to date/);
  assert.match(upToDateHtml, /build 10005/);

  const determinateHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'downloading',
        bytesDownloaded: 4_200_000,
        totalBytes: 10_000_000,
        progressPercent: 42
      }
    })
  );
  assert.match(determinateHtml, /data-testid="apk-download-determinate-bar"/);
  assert.match(determinateHtml, /width:42%/);

  const indeterminateHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'downloading',
        bytesDownloaded: 0,
        totalBytes: 0,
        progressPercent: 0
      }
    })
  );
  assert.doesNotMatch(indeterminateHtml, /data-testid="apk-download-determinate-bar"/);
  assert.match(indeterminateHtml, /gm-skeleton/);

  const githubFallbackHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'available',
        latestVersion: '1.2.30',
        latestVersionCode: null,
        updateSource: 'github_release',
        releaseUrl: 'https://github.com/ogdrinkscoffee/GM-Studio/releases/tag/v1.2.30'
      }
    })
  );
  assert.match(githubFallbackHtml, /data-testid="apk-open-github-release"/);
  assert.match(githubFallbackHtml, /Open Release/);
  assert.match(githubFallbackHtml, /→ v1\.2\.30/);

  const conflictHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'error',
        isManual: true,
        errorCode: 'installer_conflict',
        errorMessage: 'Signing key mismatch.',
        releaseUrl: 'https://github.com/ogdrinkscoffee/GM-Studio/releases/latest'
      }
    })
  );
  assert.match(conflictHtml, /data-testid="apk-error-open-release"/);
  assert.match(conflictHtml, /Open Release/);

  const webUpdateHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'available',
        latestVersion: '1.2.40',
        latestVersionCode: 240,
        updateSource: 'in_app_manifest',
        updateDelivery: 'web_bundle',
        downloadBytes: 2_500_000,
        fullApkBytes: 250_000_000,
        totalBytes: 2_500_000
      }
    })
  );
  assert.match(webUpdateHtml, /Web update/);
  assert.match(webUpdateHtml, /2\.4 MB · saves 236\.0 MB/);
  assert.match(webUpdateHtml, /Update \(2\.4 MB\)/);

  const deltaUpdateHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'available',
        latestVersion: '1.2.41',
        latestVersionCode: 241,
        updateSource: 'in_app_manifest',
        updateDelivery: 'apk_delta',
        downloadBytes: 4_200_000,
        fullApkBytes: 250_000_000,
        totalBytes: 4_200_000,
        patchBaseVersionCode: 240
      }
    })
  );
  assert.match(deltaUpdateHtml, /Delta patch/);
  assert.match(deltaUpdateHtml, /4\.0 MB · saves 234\.4 MB/);

  const webReadyHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'ready',
        latestVersion: '1.2.40',
        latestVersionCode: 240,
        installerMode: 'web_reload',
        updateDelivery: 'web_bundle'
      }
    })
  );
  assert.match(webReadyHtml, /Web update ready/);
  assert.match(webReadyHtml, /data-testid="apk-web-reload-btn"/);
  assert.match(webReadyHtml, /Reload Now/);

  const fallbackErrorHtml = render(
    React.createElement(AndroidUpdateBannerModal, {
      state: {
        ...baseState,
        status: 'error',
        isManual: true,
        errorCode: 'patch_fallback_available',
        errorMessage: 'Delta reconstruction failed.',
        updateDelivery: 'apk_full',
        fullApkBytes: 250_000_000
      }
    })
  );
  assert.match(fallbackErrorHtml, /data-testid="apk-full-fallback-btn"/);
  assert.match(fallbackErrorHtml, /Full APK \(238\.4 MB\)/);
});

test('resolveBoardFlippedForMatch orients resumed and started games to the player side', () => {
  assert.equal(resolveBoardFlippedForMatch('ai', 'b'), true);
  assert.equal(resolveBoardFlippedForMatch('coach', 'b'), true);
  assert.equal(resolveBoardFlippedForMatch('ai', 'w'), false);
  assert.equal(resolveBoardFlippedForMatch('coach', 'w'), false);
  assert.equal(resolveBoardFlippedForMatch('local_2p', 'b'), false);
  assert.equal(resolveBoardFlippedForMatch('local_2p', 'w'), false);
});

test('E2EE cloudSyncClient encrypt/decrypt round-trip, token consistency, and backup JSON validation', async () => {
  const backupJson = buildStudioBackupJson({
    profile: TEST_PROFILE,
    matches: []
  });

  const parsedBackup = parseStudioBackupJson(backupJson);
  assert.equal(parsedBackup.version, 1);
  assert.equal(parsedBackup.profile.username, 'VaultTester');

  const passphrase = 'correct-horse-battery-staple';
  const ciphertext = await encryptVaultPayload(backupJson, passphrase);
  const decrypted = await decryptVaultPayload(ciphertext, passphrase);
  assert.equal(decrypted, backupJson);

  await assert.rejects(() => decryptVaultPayload(ciphertext, 'wrong-passphrase'), /Incorrect passphrase/i);
  assert.throws(() => parseStudioBackupJson('{not valid json'), /not valid JSON/i);
  assert.throws(() => parseStudioBackupJson('{"version":1}'), /missing a valid studio profile/i);

  const tokenA = await deriveVaultAuthToken('my_vault_1', passphrase);
  const tokenB = await deriveVaultAuthToken('my_vault_1', passphrase);
  const tokenOther = await deriveVaultAuthToken('other_vault', passphrase);
  assert.equal(tokenA.length, 64);
  assert.equal(tokenA, tokenB);
  assert.notEqual(tokenA, tokenOther);
});

test('Cookie consent defaults to allowed and hides popup on Android APK first launch', () => {
  const store = new Map<string, string>();
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const mockLocalStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: mockLocalStorage
  });

  try {
    // Web browser with empty storage still opens the banner
    const webInitial = resolveInitialCookieConsent(false);
    assert.equal(webInitial.record, null);
    assert.equal(webInitial.shouldOpenBanner, true);
    assert.equal(store.has(COOKIE_CONSENT_STORAGE_KEY), false);

    // APK first launch silently allows all and persists consent without opening banner
    const apkInitial = resolveInitialCookieConsent(true);
    assert.equal(apkInitial.shouldOpenBanner, false);
    assert.ok(apkInitial.record);
    assert.equal(apkInitial.record.choice, 'all');
    assert.equal(apkInitial.record.functionalStorage, true);
    assert.equal(apkInitial.record.onlineFeatures, true);
    assert.equal(store.has(COOKIE_CONSENT_STORAGE_KEY), true);
    const saved = JSON.parse(store.get(COOKIE_CONSENT_STORAGE_KEY) || '{}');
    assert.equal(saved.choice, 'all');

    // Existing user preference (e.g., essential) is respected and banner remains closed
    store.set(
      COOKIE_CONSENT_STORAGE_KEY,
      JSON.stringify({
        choice: 'essential',
        functionalStorage: true,
        onlineFeatures: false,
        updatedAt: '2026-12-20T00:00:00.000Z'
      })
    );
    const apkExisting = resolveInitialCookieConsent(true);
    assert.equal(apkExisting.shouldOpenBanner, false);
    assert.equal(apkExisting.record?.choice, 'essential');
    assert.equal(apkExisting.record?.onlineFeatures, false);
  } finally {
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', prevDescriptor);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});

test('Shared geometry Single Source of Truth matches loading skeletons with ready containers (0px class drift)', () => {
  const readyWorkspaceHtml = render(
    React.createElement(BoardWorkspaceLayout, {
      boardStage: React.createElement('div', { className: BOARD_STAGE_FRAME_CLASSES }, 'board'),
      rail: React.createElement('div', null, 'rail')
    })
  );
  const loadingWorkspaceHtml = render(
    React.createElement(BoardWorkspaceSkeleton, { showSubNav: false })
  );

  for (const sharedTrack of [
    BOARD_WORKSPACE_SHELL_CLASSES,
    BOARD_WORKSPACE_COLUMNS_CLASSES,
    BOARD_WORKSPACE_STAGE_CLASSES,
    BOARD_WORKSPACE_RAIL_CLASSES,
    BOARD_STAGE_FRAME_CLASSES
  ]) {
    assert.ok(
      readyWorkspaceHtml.includes(sharedTrack),
      `BoardWorkspaceLayout ready markup missing shared track: ${sharedTrack}`
    );
    assert.ok(
      loadingWorkspaceHtml.includes(sharedTrack),
      `BoardWorkspaceSkeleton loading markup missing shared track: ${sharedTrack}`
    );
  }

  const evalVerticalHtml = render(React.createElement(EvalBarSkeleton, { horizontal: false }));
  const evalHorizontalHtml = render(React.createElement(EvalBarSkeleton, { horizontal: true }));
  assert.ok(evalVerticalHtml.includes(EVAL_BAR_VERTICAL_FRAME_CLASSES));
  assert.ok(evalHorizontalHtml.includes(EVAL_BAR_HORIZONTAL_FRAME_CLASSES));

  // Verify ready EvalBar, DlcManagerPanel, and GameReviewView reference the exact same exported constants
  const evalBarSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/components/EvalBar.tsx'), 'utf8');
  assert.match(evalBarSrc, /EVAL_BAR_VERTICAL_FRAME_CLASSES/);
  assert.match(evalBarSrc, /EVAL_BAR_HORIZONTAL_FRAME_CLASSES/);

  const dlcPanelSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/components/DlcManagerPanel.tsx'), 'utf8');
  assert.ok(DLC_PACK_CARD_CLASSES.length > 0);
  assert.match(dlcPanelSrc, /DLC_PACK_CARD_CLASSES/);

  const reviewSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/components/GameReviewView.tsx'), 'utf8');
  assert.ok(REVIEW_TIMELINE_FRAME_CLASSES.includes('min-h-[106px]'));
  assert.match(reviewSrc, /REVIEW_TIMELINE_FRAME_CLASSES/);
});

test('Deterministic subsystem state sync: 120ms threshold, cold-start skeleton, and zero revert of ready views', () => {
  assert.equal(DEFAULT_ANTI_FLASH_MS, 120);

  // 1. Cold start with zero cache -> immediate skeleton
  const coldStart = resolveSubsystemLoadingView({
    state: 'LOADING',
    isLoading: true,
    hasCachedData: false,
    pastThreshold: false,
    immediateOnColdStart: true
  });
  assert.equal(coldStart.showSkeleton, true);
  assert.equal(coldStart.showInlineRefresh, false);
  assert.equal(coldStart.isBusy, true);

  // 2. Gated load under 120ms threshold -> suppresses skeleton flash
  const underThreshold = resolveSubsystemLoadingView({
    state: 'LOADING',
    isLoading: true,
    hasCachedData: false,
    pastThreshold: false,
    immediateOnColdStart: false
  });
  assert.equal(underThreshold.showSkeleton, false);
  assert.equal(underThreshold.isBusy, true);

  const overThreshold = resolveSubsystemLoadingView({
    state: 'LOADING',
    isLoading: true,
    hasCachedData: false,
    pastThreshold: true,
    immediateOnColdStart: false
  });
  assert.equal(overThreshold.showSkeleton, true);

  // 3. Background refresh / cursor scrub with cached data -> NEVER reverts to skeleton
  const backgroundRefresh = resolveSubsystemLoadingView({
    state: 'LOADING',
    isLoading: true,
    hasCachedData: true,
    pastThreshold: true,
    immediateOnColdStart: true
  });
  assert.equal(backgroundRefresh.showSkeleton, false);
  assert.equal(backgroundRefresh.showInlineRefresh, true);
  assert.equal(backgroundRefresh.isBusy, true);

  // 4. READY / ERROR / DEGRADED terminal transitions clear busy flags
  for (const terminal of ['READY', 'DEGRADED', 'ERROR'] as const) {
    const res = resolveSubsystemLoadingView({
      state: terminal,
      isLoading: false,
      hasCachedData: true,
      pastThreshold: false
    });
    assert.equal(res.showSkeleton, false);
    assert.equal(res.showInlineRefresh, false);
    assert.equal(res.isBusy, false);
  }
});

test('InlineRefreshHairline, SyncRegion, and CSS enforce GPU transform-only animations and reduced motion', () => {
  const activeHairline = render(
    React.createElement(InlineRefreshHairline, { active: true, reserveSpace: true, label: 'Updating evaluation' })
  );
  const idleHairline = render(
    React.createElement(InlineRefreshHairline, { active: false, reserveSpace: true, label: 'Updating evaluation' })
  );
  assert.match(activeHairline, /h-\[2px\]/);
  assert.match(activeHairline, /gm-skeleton-hairline/);
  assert.match(activeHairline, /aria-busy="true"/);
  assert.match(activeHairline, /aria-live="polite"/);
  assert.match(idleHairline, /h-\[2px\]/);
  assert.match(idleHairline, /opacity-0/);

  const syncHtml = render(
    React.createElement(SyncRegion, {
      isBusy: true,
      liveMessage: 'Engine lines ready.',
      label: 'Engine panel',
      children: React.createElement('div', null, 'content')
    })
  );
  assert.match(syncHtml, /aria-busy="true"/);
  assert.match(syncHtml, /aria-live="polite"/);
  assert.match(syncHtml, /Engine lines ready\./);

  const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/src/index.css'), 'utf8');
  const skeletonCssStart = cssSrc.indexOf('Theme-Aware Skeleton Loading System');
  assert.ok(skeletonCssStart >= 0, 'Skeleton CSS section must exist');
  const skeletonCss = cssSrc.slice(skeletonCssStart);
  assert.doesNotMatch(skeletonCss, /background-position:/, 'Skeleton CSS must not animate background-position');
  assert.match(skeletonCss, /\.gm-skeleton-hairline::after/);
  assert.match(skeletonCss, /transform:\s*translateX/);
  assert.match(skeletonCss, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(skeletonCss, /\[data-battery-saver='true'\] \.gm-skeleton-hairline::after/);
});

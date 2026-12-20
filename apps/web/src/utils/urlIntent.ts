import type { AppTab } from '../components/AppViewProps';
import type { LegalTab } from '../components/LegalModal';

export interface StartupUrlIntent {
  initialTab: AppTab;
  openDeleteAccount: boolean;
  openLegalTab: LegalTab | null;
}

const VALID_TABS: ReadonlySet<string> = new Set([
  'home',
  'play',
  'puzzles',
  'learn',
  'analyze',
  'courses'
]);

export function parseStartupUrlIntent(search: string): StartupUrlIntent {
  const params = new URLSearchParams(search || '');

  const rawView = (params.get('view') || params.get('action') || '').trim().toLowerCase();
  const openDeleteAccount =
    rawView === 'delete-account' ||
    rawView === 'delete_account' ||
    rawView === 'account-delete';

  let openLegalTab: LegalTab | null = null;
  if (rawView === 'privacy') openLegalTab = 'privacy';
  else if (rawView === 'terms') openLegalTab = 'terms';
  else if (rawView === 'refund' || rawView === 'refunds') openLegalTab = 'refund';
  else if (rawView === 'sdks') openLegalTab = 'sdks';
  else if (rawView === 'copyright' || rawView === 'licenses') openLegalTab = 'copyright';

  let initialTab: AppTab = 'home';
  if (params.get('autostart') === '1') {
    initialTab = 'play';
  } else {
    const rawTab = (params.get('tab') || '').trim().toLowerCase();
    if (VALID_TABS.has(rawTab)) {
      initialTab = rawTab as AppTab;
    }
  }

  return {
    initialTab,
    openDeleteAccount,
    openLegalTab
  };
}

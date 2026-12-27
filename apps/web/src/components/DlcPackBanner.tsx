import React, { useEffect, useState } from 'react';
import { Download, HardDrive } from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { DlcPackId, DlcPackRecord, formatDlcBytes } from '../core/dlc/dlcManifest';
import { requestOpenDlcSettings, studioDlcManager } from '../core/dlc/dlcManager';

interface DlcPackBannerProps {
  packId: Extract<DlcPackId, 'book_full' | 'maia3_79m' | 'puzzles_full'>;
  compact?: boolean;
  onOpenPacks?: () => void;
}

export const DlcPackBanner: React.FC<DlcPackBannerProps> = ({
  packId,
  compact = false,
  onOpenPacks
}) => {
  const { theme } = useAppTheme();
  const [record, setRecord] = useState<DlcPackRecord>(() => studioDlcManager.getRecord(packId));
  const pack = studioDlcManager.getPack(packId);

  useEffect(() => {
    return studioDlcManager.subscribe((snapshot) => {
      const next = snapshot.records[packId];
      if (next) setRecord(next);
    });
  }, [packId]);

  if (!pack || record.state === 'READY') {
    return null;
  }

  const sizeLabel = pack.compressedBytes > 0 ? formatDlcBytes(pack.compressedBytes) : 'Optional';
  const baseSubtitle =
    packId === 'book_full'
      ? 'Native Base builds bundle book.bin offline; use Offline Packs to stage or repair custom web paths.'
      : packId === 'puzzles_full'
        ? 'Using Base curated starter puzzles offline. Install optional 6.2M+ DLC pack for complete database coverage.'
        : 'Using Stockfish 19 Base engine. Download optional Maia-3 79M pack for human-style neural emulation.';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border flex flex-wrap items-center justify-between gap-2.5 min-h-[44px] ${
        compact ? 'px-2.5 py-2' : 'px-3.5 py-2.5'
      }`}
      style={{
        backgroundColor: theme.cardSecondaryHex,
        borderColor: theme.cardBorderHex,
        color: theme.textSecondary
      }}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <HardDrive
          className="w-3.5 h-3.5 shrink-0 mt-0.5"
          style={{ color: theme.accentHex }}
          aria-hidden={true}
        />
        <div className="min-w-0 text-[11px] leading-snug">
          <span className="font-semibold" style={{ color: theme.textPrimary }}>
            {pack.name} not installed
          </span>{' '}
          <span className="font-mono tabular-nums" style={{ color: theme.textMutedHex }}>
            ({sizeLabel} · {pack.license})
          </span>
          {!compact && (
            <span className="block mt-0.5" style={{ color: theme.textSecondary }}>
              {baseSubtitle}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          onOpenPacks?.();
          requestOpenDlcSettings(packId);
        }}
        className="min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{
          backgroundColor: theme.cardHex,
          borderColor: theme.accentHex,
          color: theme.textPrimary
        }}
      >
        <Download className="w-3 h-3 shrink-0" aria-hidden={true} />
        <span>Offline Packs</span>
      </button>
    </div>
  );
};

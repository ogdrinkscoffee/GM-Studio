import React from 'react';
import { MoveClassification } from '../types/chess';
import { MOVE_CLASSIFICATION_META } from '../engine/moveClassifier';

export interface ClassificationMeta {
  label: string;
  symbol: string;
  hex: string;
  gradientTopHex: string;
  gradientBottomHex: string;
  borderHex: string;
  textHex: string;
  shortDesc: string;
}

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = Object.fromEntries(
  (Object.keys(MOVE_CLASSIFICATION_META) as MoveClassification[]).map(key => {
    const m = MOVE_CLASSIFICATION_META[key];
    return [
      key,
      {
        label: m.label,
        symbol: m.symbol,
        hex: m.color,
        gradientTopHex: m.gradientTopHex,
        gradientBottomHex: m.gradientBottomHex,
        borderHex: m.borderHex,
        textHex: m.textHex,
        shortDesc: m.description
      }
    ];
  })
) as Record<MoveClassification, ClassificationMeta>;

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'missed_win',
  'blunder'
];

export const MoveClassificationGlyph: React.FC<{
  type: MoveClassification;
  color?: string;
  sizePx?: number;
}> = ({ type, color = '#FFFFFF', sizePx = 14 }) => {
  switch (type) {
    case 'brilliant':
      // Precision twin exclamation marks with subtle tapered stems
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6.4 4.4C6.4 3.6 7.1 3 7.9 3H8.5C9.3 3 10 3.6 9.9 4.4L9.3 13.4C9.2 14.1 8.7 14.6 8.2 14.6C7.6 14.6 7.1 14.1 7 13.4L6.4 4.4Z"
            fill={color}
          />
          <circle cx="8.2" cy="18.3" r="1.85" fill={color} />
          <path
            d="M14.1 4.4C14.1 3.6 14.8 3 15.6 3H16.2C17 3 17.7 3.6 17.6 4.4L17 13.4C16.9 14.1 16.4 14.6 15.9 14.6C15.3 14.6 14.8 14.1 14.7 13.4L14.1 4.4Z"
            fill={color}
          />
          <circle cx="15.9" cy="18.3" r="1.85" fill={color} />
        </svg>
      );

    case 'great':
      // Architectural single exclamation mark
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M10 4.4C10 3.5 10.7 2.9 11.6 2.9H12.4C13.3 2.9 14 3.5 13.9 4.4L13.3 13.6C13.2 14.3 12.7 14.8 12 14.8C11.3 14.8 10.8 14.3 10.7 13.6L10 4.4Z"
            fill={color}
          />
          <circle cx="12" cy="18.5" r="2.05" fill={color} />
        </svg>
      );

    case 'best':
      // Sharp faceted 5-point star with crisp inner geometry
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.1L14.55 8.35L20.35 9.18L16.14 13.25L17.16 19.02L12 16.28L6.84 19.02L7.86 13.25L3.65 9.18L9.45 8.35L12 3.1Z"
            fill={color}
            stroke={color}
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'excellent':
      // Crisp geometric upward triangle (▲) matching the Excellent badge symbol
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 4.6L20.1 18.4C20.5 19.1 20 19.9 19.2 19.9H4.8C4 19.9 3.5 19.1 3.9 18.4L12 4.6Z"
            fill={color}
            stroke={color}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'good':
      // Clean geometric checkmark
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5.4 12.6L9.9 17.1L18.7 7.3"
            stroke={color}
            strokeWidth="3.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'book':
      // Crisp open repertoire book with spine notch and page edge
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.3 6.2C4.3 5.3 5.1 4.7 6 4.9C8.2 5.2 10.2 6 11.4 7.1V18.6C10 17.5 8 16.9 5.7 16.7C4.9 16.6 4.3 16 4.3 15.2V6.2Z"
            fill={color}
          />
          <path
            d="M19.7 6.2C19.7 5.3 18.9 4.7 18 4.9C15.8 5.2 13.8 6 12.6 7.1V18.6C14 17.5 16 16.9 18.3 16.7C19.1 16.6 19.7 16 19.7 15.2V6.2Z"
            fill={color}
          />
        </svg>
      );

    case 'inaccuracy':
      // Harmonized '? !' typographic mark
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.8 8.3C4.8 6 6.5 4.4 9.1 4.4C11.6 4.4 13.2 5.8 13.2 7.9C13.2 9.6 12.2 10.7 10.8 11.5C9.9 12 9.6 12.5 9.6 13.5V14H7.1V13.2C7.1 11.6 7.9 10.7 9.1 10C10.1 9.4 10.6 8.9 10.6 8.1C10.6 7.1 9.9 6.6 9 6.6C8 6.6 7.4 7.2 7.3 8.4L4.8 8.3Z"
            fill={color}
          />
          <circle cx="8.35" cy="18" r="1.65" fill={color} />
          <path
            d="M15.4 4.8C15.4 4.1 15.9 3.6 16.6 3.6H17.1C17.8 3.6 18.3 4.1 18.3 4.8L17.9 13.3C17.8 13.9 17.4 14.3 16.85 14.3C16.3 14.3 15.9 13.9 15.8 13.3L15.4 4.8Z"
            fill={color}
          />
          <circle cx="16.85" cy="18" r="1.65" fill={color} />
        </svg>
      );

    case 'mistake':
      // Crisp single question mark
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7.6 8.4C7.6 5.6 9.6 3.9 12.4 3.9C15.3 3.9 17.2 5.6 17.2 8.1C17.2 10.1 16 11.4 14.3 12.4C13.3 13 13 13.5 13 14.6V15.1H10.1V14.2C10.1 12.3 10.9 11.3 12.3 10.5C13.5 9.8 14.1 9.2 14.1 8.2C14.1 7.1 13.3 6.5 12.3 6.5C11.1 6.5 10.4 7.2 10.3 8.5L7.6 8.4Z"
            fill={color}
          />
          <circle cx="11.55" cy="18.6" r="1.95" fill={color} />
        </svg>
      );

    case 'missed_win':
      // Crisp geometric cross with precision caps
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6.8 6.8L17.2 17.2M17.2 6.8L6.8 17.2"
            stroke={color}
            strokeWidth="3.1"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'blunder':
    default:
      // Balanced twin question marks with clear horizontal separation
      return (
        <svg width={sizePx} height={sizePx} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.5 8.3C3.5 6 5.1 4.6 7.5 4.6C9.8 4.6 11.3 5.9 11.3 7.9C11.3 9.5 10.4 10.6 9.1 11.3C8.3 11.8 8 12.3 8 13.3V13.8H5.6V13.1C5.6 11.5 6.3 10.6 7.4 10C8.3 9.4 8.8 8.9 8.8 8.1C8.8 7.2 8.2 6.7 7.4 6.7C6.5 6.7 6 7.3 5.9 8.4L3.5 8.3Z"
            fill={color}
          />
          <circle cx="6.8" cy="17.8" r="1.6" fill={color} />
          <path
            d="M12.7 8.3C12.7 6 14.3 4.6 16.7 4.6C19 4.6 20.5 5.9 20.5 7.9C20.5 9.5 19.6 10.6 18.3 11.3C17.5 11.8 17.2 12.3 17.2 13.3V13.8H14.8V13.1C14.8 11.5 15.5 10.6 16.6 10C17.5 9.4 18 8.9 18 8.1C18 7.2 17.4 6.7 16.6 6.7C15.7 6.7 15.2 7.3 15.1 8.4L12.7 8.3Z"
            fill={color}
          />
          <circle cx="16" cy="17.8" r="1.6" fill={color} />
        </svg>
      );
  }
};

interface MoveClassificationBadgeProps {
  type: MoveClassification;
  variant?: 'board' | 'inline' | 'chip';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

export const MoveClassificationBadge: React.FC<MoveClassificationBadgeProps> = ({
  type,
  variant = 'inline',
  size = 'sm',
  showLabel = false,
  className = ''
}) => {
  const meta = CLASSIFICATION_META[type] || CLASSIFICATION_META.good;
  const emblemSurfaceStyle: React.CSSProperties = {
    background: `linear-gradient(155deg, ${meta.gradientTopHex} 0%, ${meta.gradientBottomHex} 100%)`,
    border: `1px solid ${meta.borderHex}`,
    boxShadow:
      'inset 0 1px 0.5px rgba(255, 255, 255, 0.42), inset 0 -1px 1px rgba(0, 0, 0, 0.18), 0 1px 3px rgba(0, 0, 0, 0.30)'
  };

  if (variant === 'board') {
    const dim =
      size === 'xs'
        ? 'w-4 h-4'
        : size === 'lg'
        ? 'w-6 h-6 sm:w-7 sm:h-7'
        : 'w-[19px] h-[19px] sm:w-[23px] sm:h-[23px]';
    const glyphSize = size === 'xs' ? 10 : size === 'lg' ? 16 : 13;

    return (
      <span
        data-testid={`board-eval-badge-${type}`}
        title={`${meta.label} (${meta.symbol}) — ${meta.shortDesc}`}
        aria-label={`${meta.label} (${meta.symbol})`}
        className={`absolute top-[-1px] right-[-1px] sm:top-[-1.5px] sm:right-[-1.5px] z-30 ${dim} rounded-full flex items-center justify-center pointer-events-none ${className}`}
        style={{
          background: `linear-gradient(155deg, ${meta.gradientTopHex} 0%, ${meta.gradientBottomHex} 100%)`,
          border: '1.5px solid rgba(255, 255, 255, 0.94)',
          boxShadow:
            'inset 0 1px 0.5px rgba(255, 255, 255, 0.48), 0 3px 8px rgba(0, 0, 0, 0.44), 0 1px 2px rgba(0, 0, 0, 0.32)'
        }}
      >
        <MoveClassificationGlyph type={type} color={meta.textHex} sizePx={glyphSize} />
      </span>
    );
  }

  if (variant === 'chip') {
    const px = size === 'lg' ? 14 : size === 'md' ? 12 : 10;
    const dimPx = size === 'lg' ? 22 : size === 'md' ? 19 : 16;
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-bold whitespace-nowrap leading-none ${className}`}
        title={`${meta.label} (${meta.symbol}) — ${meta.shortDesc}`}
        aria-label={`${meta.label} (${meta.symbol})`}
      >
        <span
          className="inline-flex items-center justify-center rounded-full shrink-0"
          style={{
            width: dimPx,
            height: dimPx,
            ...emblemSurfaceStyle
          }}
        >
          <MoveClassificationGlyph type={type} color={meta.textHex} sizePx={px} />
        </span>
        {showLabel && (
          <span className="text-xs font-bold tracking-tight" style={{ color: meta.hex }}>
            {meta.label}
          </span>
        )}
      </span>
    );
  }

  // 'inline' sculpted circular emblem
  const circlePx = size === 'xs' ? 15 : size === 'lg' ? 22 : size === 'md' ? 19 : 17;
  const glyphPx = size === 'xs' ? 9.5 : size === 'lg' ? 13.5 : size === 'md' ? 12 : 10.5;

  return (
    <span
      className={`inline-flex items-center gap-1.5 shrink-0 leading-none ${className}`}
      title={`${meta.label} (${meta.symbol})`}
      aria-label={`${meta.label} (${meta.symbol})`}
    >
      <span
        className="inline-flex items-center justify-center rounded-full shrink-0"
        style={{
          width: circlePx,
          height: circlePx,
          ...emblemSurfaceStyle
        }}
      >
        <MoveClassificationGlyph type={type} color={meta.textHex} sizePx={glyphPx} />
      </span>
      {showLabel && (
        <span className="text-xs font-bold tracking-tight whitespace-nowrap" style={{ color: meta.hex }}>
          {meta.label}
        </span>
      )}
    </span>
  );
};

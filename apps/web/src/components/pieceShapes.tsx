import React from 'react';
import {
  ClippedCircle,
  ClippedEllipse,
  ClippedRect,
  ClippedShape,
  PieceRenderProps,
  neoTokens,
  plinthRightShade,
  tournamentTokens
} from './pieces/pieceTypes';
import {
  isThemedGroupA,
  renderThemedKingFinialA,
  renderThemedPawnA,
  renderThemedRookA,
  renderThemedKnightA,
  renderThemedBishopA,
  renderThemedQueenA,
  renderThemedKingBodyA
} from './pieces/themedPiecesA';
import {
  isThemedGroupB,
  renderThemedKingFinialB,
  renderThemedPawnB,
  renderThemedRookB,
  renderThemedKnightB,
  renderThemedBishopB,
  renderThemedQueenB,
  renderThemedKingBodyB
} from './pieces/themedPiecesB';

export type { PieceRenderProps };

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

export function renderKingFinial(props: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, inner, sw, join, cap, isWhite, kingFinial } = props;
  if (isThemedGroupA(set)) return renderThemedKingFinialA(props);
  if (isThemedGroupB(set)) return renderThemedKingFinialB(props);

  const isBasicStyle =
    set === 'basic' ||
    set === 'basic_neo' ||
    set === 'basic_cburnett' ||
    set === 'basic_merida' ||
    set === 'basic_cases';

  const finSw = thinBorder(sw, 0.92);

  if (set === 'neo') {
    const { shadowSide } = tournamentTokens(isWhite);
    if (kingFinial === 'star') {
      const starD =
        'M22.50 1.80L23.76 5.36L27.54 5.46L24.54 7.76L25.62 11.39L22.50 9.25L19.38 11.39L20.46 7.76L17.46 5.46L21.24 5.36Z';
      return (
        <ClippedShape uid={uid} part="k_fin_star" d={starD} fill={fillRef} stroke={stroke} sw={finSw} join={join} cap={cap}>
          <path d="M22.50 1.80L23.76 5.36L27.54 5.46L24.54 7.76L25.62 11.39L22.50 9.25Z" fill={shadowSide} />
        </ClippedShape>
      );
    }
    if (kingFinial === 'crescent_star') {
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_fin_cresc"
            d="M17.75 4.43A5.5 5.5 0 1 0 27.25 4.43A4.85 4.85 0 1 1 17.75 4.43Z"
            fill={fillRef}
            stroke={stroke}
            sw={finSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="k_fin_smstar"
            d="M22.50 2.30L23.31 4.48L25.64 4.58L23.81 6.03L24.44 8.27L22.50 6.98L20.56 8.27L21.19 6.03L19.36 4.58L21.69 4.48Z"
            fill={fillRef}
            stroke={stroke}
            sw={finSw}
            join={join}
            cap={cap}
          />
        </g>
      );
    }
    return (
      <ClippedShape
        uid={uid}
        part="k_fin_cresc"
        d="M17.97 4.17A5.4 5.4 0 1 0 27.03 4.17A4.65 4.65 0 1 1 17.97 4.17Z"
        fill={fillRef}
        stroke={stroke}
        sw={finSw}
        join={join}
        cap={cap}
      />
    );
  }

  if (kingFinial === 'star') {
    const starD =
      'M22.50 1.80L23.76 5.36L27.54 5.46L24.54 7.76L25.62 11.39L22.50 9.25L19.38 11.39L20.46 7.76L17.46 5.46L21.24 5.36Z';
    return (
      <ClippedShape uid={uid} part="k_fin_star" d={starD} fill={fillRef} stroke={stroke} sw={finSw} join={join} cap={cap}>
        {!isBasicStyle && <circle cx="22.5" cy="7.1" r="1.1" fill={inner} opacity="0.85" />}
      </ClippedShape>
    );
  }

  if (kingFinial === 'crescent_star') {
    return (
      <g strokeLinejoin={join} strokeLinecap={cap}>
        <ClippedShape
          uid={uid}
          part="k_fin_cresc"
          d="M17.75 4.43A5.5 5.5 0 1 0 27.25 4.43A4.85 4.85 0 1 1 17.75 4.43Z"
          fill={fillRef}
          stroke={stroke}
          sw={finSw}
          join={join}
          cap={cap}
        />
        <ClippedShape
          uid={uid}
          part="k_fin_smstar"
          d="M22.50 2.30L23.31 4.48L25.64 4.58L23.81 6.03L24.44 8.27L22.50 6.98L20.56 8.27L21.19 6.03L19.36 4.58L21.69 4.48Z"
          fill={fillRef}
          stroke={stroke}
          sw={finSw}
          join={join}
          cap={cap}
        />
      </g>
    );
  }

  return (
    <ClippedShape
      uid={uid}
      part="k_fin_cresc"
      d="M17.97 4.17A5.4 5.4 0 1 0 27.03 4.17A4.65 4.65 0 1 1 17.97 4.17Z"
      fill={fillRef}
      stroke={stroke}
      sw={finSw}
      join={join}
      cap={cap}
    />
  );
}

/**
 * Distinct per-style Pawn Renderer across ALL 15 piece styles.
 */
export function renderStyledPawn(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, sw, join, cap, isWhite } = p;
  if (isThemedGroupA(set)) return renderThemedPawnA(p);
  if (isThemedGroupB(set)) return renderThemedPawnB(p);

  switch (set) {
    case 'basic': {
      const sh = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const collar = 'M16.6 17.6c0-.9 2.4-1.35 5.9-1.35s5.9.45 5.9 1.35-2.4 1.35-5.9 1.35-5.9-.45-5.9-1.35z';
      const stem = 'M19.5 18.95c-.3 4.8-2.3 9.0-5.2 12.6-.65.85-.9 1.75-.9 2.85h18.2c0-1.1-.25-2.0-.9-2.85-2.9-3.6-4.9-7.8-5.2-12.6z';
      const base1 = 'M13.0 34.4h19.0l1.1 2.4H11.9z';
      const base2 = 'M11.9 36.8h21.2l.6 3.4H11.3z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.5} r={3.9} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.6a3.9 3.9 0 0 1 0 7.8c1.4-1.0 2.0-2.5 2.0-3.9s-.6-2.9-2.0-3.9z" fill={sh} />
          </ClippedCircle>
          <ClippedShape uid={uid} part="p_collar" d={collar} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="p_stem" d={stem} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.6 18.95h1.9c.3 4.8 2.3 9.0 5.2 12.6.65.85.9 1.75.9 2.85h-4.6c-1.4-4.5-2.6-9.4-3.4-15.45z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b1" d={base1} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.9, y: 34.4, w: 21.2, h: 2.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b2" d={base2} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.3, y: 36.8, w: 22.4, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow, highGleam } = tournamentTokens(isWhite);
      const collar =
        'M17.4 16.5h10.2c1.1 0 1.8.55 1.8 1.25s-.7 1.25-1.8 1.25H17.4c-1.1 0-1.8-.55-1.8-1.25s.7-1.25 1.8-1.25z';
      const stem = 'M18.8 19.0c.1 5.0-1.7 9.6-6.2 14.8h19.8c-4.5-5.2-6.3-9.8-6.2-14.8z';
      const upperRing =
        'M12.6 33.8h19.8c1.3 0 2.0.72 2.0 1.55s-.7 1.55-2.0 1.55H12.6c-1.3 0-2.0-.72-2.0-1.55s.7-1.55 2.0-1.55z';
      const plinth = 'M8.6 40.4v-1.8c0-1.0.9-1.7 2.1-1.7h23.6c1.2 0 2.1.7 2.1 1.7v1.8z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.2} r={4.55} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.8 7.6a4.55 4.55 0 0 1 0 9.2c1.7-1.2 2.4-3.0 2.4-4.6s-.7-3.4-2.4-4.6z" fill={shadowSide} />
            <ellipse cx="20.6" cy="10.4" rx="1.25" ry="0.82" transform="rotate(-26 20.6 10.4)" fill={highGleam} />
          </ClippedCircle>
          <ClippedShape uid={uid} part="p_collar" d={collar} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.94)} join={join} cap={cap}>
            <path d="M23.5 16.5h4.1c1.1 0 1.8.55 1.8 1.25s-.7 1.25-1.8 1.25h-3.4c.5-.8.6-1.7-.7-2.5z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_stem" d={stem} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M24.4 19.0h1.8c-.1 5.0 1.7 9.6 6.2 14.8h-5.6c-1.7-4.6-2.5-9.6-2.4-14.8z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_ring" d={upperRing} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.95)} join={join} cap={cap}>
            <path d="M26.6 33.8h5.8c1.3 0 2.0.72 2.0 1.55s-.7 1.55-2.0 1.55h-4.4c-.3-1.2-.7-2.2-1.4-3.1z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_plinth" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.6 36.9h6.7c1.2 0 2.1.7 2.1 1.7v1.8h-6.2c-.5-1.4-1.4-2.6-2.6-3.5z" fill={deepShadow} />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_neo':
    default: {
      const { celShadow, celHighlight } = neoTokens(isWhite);
      const plinth = 'M11.7 40.3V37.4c0-1.9 1.3-3.3 3.3-3.3h15.0c2.0 0 3.3 1.4 3.3 3.3v2.9z';
      const skirt = 'M19.0 19.8c-.2 4.8-2.2 9.4-6.2 14.3h19.4c-4.0-4.9-6.0-9.5-6.2-14.3z';
      const collar = 'M16.9 18.5c0-.95 2.4-1.45 5.6-1.45s5.6.5 5.6 1.45-2.4 1.35-5.6 1.35-5.6-.4-5.6-1.35z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.9} r={4.4} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.5a4.4 4.4 0 0 1 0 8.8 3.5 4.2 0 0 0 0-8.8z" fill={celShadow} opacity="0.9" />
            <path d="M20.0 11.9a2.6 2.6 0 0 1 2.0-1.7" stroke={celHighlight} strokeWidth="0.95" fill="none" />
          </ClippedCircle>
          <ClippedShape uid={uid} part="p_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M24.0 19.8h2.0c.2 4.8 2.2 9.4 6.2 14.3h-5.4c-1.6-4.5-2.5-9.2-2.8-14.3z" fill={celShadow} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_collar" d={collar} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.5 17.0c2.5.1 4.6.6 4.6 1.5s-2.1 1.25-4.6 1.35c1.1-.5 1.5-.95 1.5-1.35s-.4-.9-1.5-1.5z" fill={celShadow} opacity="0.88" />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_plinth" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.8 34.1h3.2c2.0 0 3.3 1.4 3.3 3.3v2.9h-5.2c0-2.4-.4-4.6-1.3-6.2z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cburnett': {
      const sh = isWhite ? 'rgba(130, 118, 90, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const d =
        'M22.5 9.0c-2.2 0-4.0 1.8-4.0 4.0 0 .9.3 1.7.8 2.4-2.0 1.1-3.3 3.2-3.3 5.6 0 2.0.9 3.8 2.4 5.0-3.0 1.1-7.4 5.2-7.4 13.8h23.0c0-8.6-4.4-12.7-7.4-13.8 1.5-1.2 2.4-3.0 2.4-5.0 0-2.4-1.3-4.5-3.3-5.6.5-.7.8-1.5.8-2.4 0-2.2-1.8-4.0-4.0-4.0z';
      return (
        <ClippedShape uid={uid} part="p_body" d={d} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
          <path
            d="M23.8 9.0c1.4.4 2.7 1.8 2.7 4.0 0 .9-.3 1.7-.8 2.4 2.0 1.1 3.3 3.2 3.3 5.6 0 2.0-.9 3.8-2.4 5.0 3.0 1.1 7.4 5.2 7.4 13.8h-5.6c-.2-7.4-2.2-11.8-4.8-13.8 1.2-1.3 1.7-3.0 1.7-5.0 0-2.4-.7-4.5-2.0-5.6.5-.7.5-1.5.5-2.4 0-1.6 0-3.0 0-4.0z"
            fill={sh}
          />
        </ClippedShape>
      );
    }

    case 'basic_merida': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const collar = 'M17.3 17.8c0-.85 2.1-1.25 5.2-1.25s5.2.4 5.2 1.25-2.1 1.25-5.2 1.25-5.2-.4-5.2-1.25z';
      const stem =
        'M20.2 19.0c-.3 4.0-2.1 7.2-4.6 9.5-1.9 1.7-3.0 3.4-3.0 5.5 0 .95.5 1.75 1.3 2.2h17.2c.8-.45 1.3-1.25 1.3-2.2 0-2.1-1.1-3.8-3.0-5.5-2.5-2.3-4.3-5.5-4.6-9.5z';
      const base = 'M12.5 36.2h20.0l1.1 3.9H11.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.8} r={3.75} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.5 9.0a3.75 3.75 0 0 1 0 7.6c1.3-1.0 1.8-2.4 1.8-3.8s-.5-2.8-1.8-3.8z" fill={sh} />
          </ClippedCircle>
          <ClippedShape uid={uid} part="p_collar" d={collar} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="p_stem" d={stem} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M23.5 19.0h1.3c.3 4.0 2.1 7.2 4.6 9.5 1.9 1.7 3.0 3.4 3.0 5.5 0 .95-.5 1.75-1.3 2.2h-4.6c-.8-3.8-2.0-9.5-3.0-17.2z"
              fill={sh}
            />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_base" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.4, y: 36.2, w: 22.2, h: 3.9 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cases': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const collar = 'M16.2 17.6c0-1.05 2.7-1.6 6.3-1.6s6.3.55 6.3 1.6c0 .9-2.7 1.4-6.3 1.4s-6.3-.5-6.3-1.4z';
      const stem =
        'M20.0 19.0c-.2 5.0-2.1 8.8-6.2 12.2-1.2.95-1.8 2.4-1.8 4.4h21.0c0-2.0-.6-3.45-1.8-4.4-4.1-3.4-6.0-7.2-6.2-12.2z';
      const base = 'M11.7 35.6h21.6l.8 4.5H10.9z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.6} r={3.65} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.9a3.65 3.65 0 0 1 0 7.4c1.3-1.0 1.8-2.3 1.8-3.7s-.5-2.7-1.8-3.7z" fill={sh} />
          </ClippedCircle>
          <ClippedShape uid={uid} part="p_collar" d={collar} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="p_stem" d={stem} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M23.6 19.0h1.4c.2 5.0 2.1 8.8 6.2 12.2 1.2.95 1.8 2.4 1.8 4.4h-5.0c-1.4-4.6-2.8-10.2-4.4-16.6z"
              fill={sh}
            />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_base" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.9, y: 35.6, w: 23.2, h: 4.5 })}
          </ClippedShape>
        </g>
      );
    }
  }
}

/**
 * Distinct per-style Rook Renderer across ALL 15 piece styles.
 * Proportions: sturdy medium height ~30.5px (y=9.8..40.4), base ~25px wide (x=10..35).
 */
export function renderStyledRook(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, sw, join, cap, isWhite } = p;
  if (isThemedGroupA(set)) return renderThemedRookA(p);
  if (isThemedGroupB(set)) return renderThemedRookB(p);

  switch (set) {
    case 'basic': {
      const sh = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const batt = 'M11.4 9.4h4.4v3.4h4.2V9.4h5.0v3.4h4.2V9.4h4.4v6.2H11.4z';
      const corbel = 'M11.6 15.6h21.8l-2.8 2.8H14.4z';
      const tower = 'M14.4 18.4h16.2l1.4 14.0H13.0z';
      const upper = 'M13.0 32.4h19.0l2.0 3.2H11.0z';
      const base = 'M9.8 35.6h25.4l.8 4.5H9.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="r_batt" d={batt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M29.2 9.4h4.4v6.2h-5.0l.6-6.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_corb" d={corbel} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.6, y: 15.6, w: 21.8, h: 2.8 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="r_twr" d={tower} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 18.4h4.4l1.4 14.0h-5.0l-.8-14.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.0, y: 32.4, w: 23.0, h: 3.2 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 35.6, w: 27.0, h: 4.5 })}
          </ClippedShape>
        </g>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow, mortarLine } = tournamentTokens(isWhite);
      const battlements = 'M11.4 9.0h4.2v3.6h4.3V9.0h5.2v3.6h4.3V9.0h4.2v6.8H11.4z';
      const cornice =
        'M11.2 15.8h22.6c1.0 0 1.6.6 1.6 1.35s-.6 1.35-1.6 1.35H11.2c-1.0 0-1.6-.6-1.6-1.35s.6-1.35 1.6-1.35z';
      const tower = 'M13.5 18.5h18.0l1.9 15.3H11.6z';
      const upperRing =
        'M11.4 33.8h22.2c1.4 0 2.2.72 2.2 1.55s-.8 1.55-2.2 1.55H11.4c-1.4 0-2.2-.72-2.2-1.55s.8-1.55 2.2-1.55z';
      const plinth = 'M7.2 40.4v-1.8c0-1.0.9-1.7 2.2-1.7h26.2c1.3 0 2.2.7 2.2 1.7v1.8z';
      const ringSw = thinBorder(sw, 0.95);
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="r_batt" d={battlements} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M29.4 9.0h4.2v6.8h-5.0c.4-2.3.7-4.5.8-6.8z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_corb" d={cornice} fill={fillRef} stroke={stroke} sw={ringSw} join={join} cap={cap}>
            <path d="M28.2 15.8h5.6c1.0 0 1.6.6 1.6 1.35s-.6 1.35-1.6 1.35h-4.4c-.3-.9-.7-1.8-1.2-2.7z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_twr" d={tower} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.6 18.5h4.9l1.9 15.3h-5.4c-.6-5.1-.9-10.2-1.4-15.3z" fill={shadowSide} />
            <line x1="13.0" y1="22.3" x2="32.0" y2="22.3" stroke={mortarLine} strokeWidth="0.82" />
            <line x1="12.6" y1="26.1" x2="32.4" y2="26.1" stroke={mortarLine} strokeWidth="0.82" />
            <line x1="12.1" y1="29.9" x2="32.9" y2="29.9" stroke={mortarLine} strokeWidth="0.82" />
            <line x1="19.3" y1="18.5" x2="19.3" y2="22.3" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="25.7" y1="18.5" x2="25.7" y2="22.3" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="16.0" y1="22.3" x2="16.0" y2="26.1" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="22.5" y1="22.3" x2="22.5" y2="26.1" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="29.0" y1="22.3" x2="29.0" y2="26.1" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="19.1" y1="26.1" x2="19.1" y2="29.9" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="25.9" y1="26.1" x2="25.9" y2="29.9" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="15.6" y1="29.9" x2="15.6" y2="33.8" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="22.5" y1="29.9" x2="22.5" y2="33.8" stroke={mortarLine} strokeWidth="0.78" />
            <line x1="29.4" y1="29.9" x2="29.4" y2="33.8" stroke={mortarLine} strokeWidth="0.78" />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d={upperRing} fill={fillRef} stroke={stroke} sw={ringSw} join={join} cap={cap}>
            <path d="M27.8 33.8h5.8c1.4 0 2.2.72 2.2 1.55s-.8 1.55-2.2 1.55h-4.4c-.3-1.2-.7-2.2-1.4-3.1z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 36.9h7.2c1.3 0 2.2.7 2.2 1.7v1.8h-6.8c-.5-1.4-1.4-2.6-2.6-3.5z" fill={deepShadow} />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_neo':
    default: {
      const { celShadow } = neoTokens(isWhite);
      const turret =
        'M12.0 9.6h4.2v3.0h4.2V9.6h4.2v3.0h4.2V9.6h4.2v6.4c-.3 1.3-1.4 2.2-2.7 2.7H14.7c-1.3-.5-2.4-1.4-2.7-2.7z';
      const body = 'M14.7 18.7c.2 5.2-.9 10.3-2.8 15.3h21.2c-1.9-5.0-3.0-10.1-2.8-15.3z';
      const plinth = 'M9.4 40.3V37.4c0-2.0 1.4-3.4 3.6-3.4h19.0c2.2 0 3.6 1.4 3.6 3.4v2.9z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="r_batt" d={turret} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.8 9.6h4.2v6.4c-.3 1.3-1.4 2.2-2.7 2.7h-3.8c1.4-.5 2.3-1.4 2.6-2.7V12.6h-.3z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_twr" d={body} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.6 18.7h3.7c-.2 5.2.9 10.3 2.8 15.3h-5.3c-1.1-5.0-1.5-10.1-1.2-15.3z" fill={celShadow} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.0 34.0h4.0c2.2 0 3.6 1.4 3.6 3.4v2.9h-6.0c0-2.5-.4-4.7-1.6-6.3z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cburnett': {
      const sh = isWhite ? 'rgba(130, 118, 90, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const batt = 'M11.0 14.0V9.5h4.2v2.4h4.6V9.5h5.4v2.4h4.6V9.5H34.0V14.0l-3.0 3.0H14.0z';
      const corbel = 'M14.0 29.5L11.5 32.5h22.0L31.0 29.5z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="r_batt" d={batt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M29.8 9.5H34.0V14.0l-3.0 3.0h-3.6l2.4-3.0z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_twr" x={14.0} y={17.0} width={17.0} height={12.5} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <rect x="26.5" y="17.0" width="4.5" height="12.5" fill={sh} />
          </ClippedRect>
          <ClippedShape uid={uid} part="r_corb" d={corbel} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.5, y: 29.5, w: 22.0, h: 3.0 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b1" x={11.5} y={32.5} width={22.0} height={4.0} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.5, y: 32.5, w: 22.0, h: 4.0 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="r_b2" x={9.2} y={36.5} width={26.6} height={3.8} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.5, w: 26.6, h: 3.8 })}
          </ClippedRect>
        </g>
      );
    }

    case 'basic_merida': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const batt = 'M11.6 9.4h4.2v3.3h4.2V9.4h5.0v3.3h4.2V9.4h4.2v5.8H11.6z';
      const corbel = 'M11.6 15.2c1.2 1.5 2.2 2.5 3.3 3.4h15.2c1.1-.9 2.1-1.9 3.3-3.4z';
      const tower = 'M14.9 18.6c-.2 4.6-.7 9.2-1.7 13.8h18.6c-1.0-4.6-1.5-9.2-1.7-13.8z';
      const upper = 'M13.2 32.4l-2.2 3.4h23.0l-2.2-3.4z';
      const base = 'M9.8 35.8h25.4l.8 4.3H9.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="r_batt" d={batt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M29.2 9.4h4.2v5.8h-4.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_corb" d={corbel} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.6, y: 15.2, w: 21.8, h: 3.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="r_twr" d={tower} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 18.6h3.9c.2 4.6.7 9.2 1.7 13.8h-4.6c-.5-4.6-.8-9.2-1.0-13.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.0, y: 32.4, w: 23.0, h: 3.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 35.8, w: 27.0, h: 4.3 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cases': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const batt = 'M11.0 9.4h4.4v3.2h4.4V9.4h5.4v3.2h4.4V9.4h4.4v6.2H11.0z';
      const corbel = 'M11.2 15.6h22.6l-3.0 3.0H14.2z';
      const tower = 'M14.6 18.6c-.2 5.0-.6 9.8-1.6 14.6h19.0c-1.0-4.8-1.4-9.6-1.6-14.6z';
      const upper = 'M12.6 33.2h19.8l1.6 3.0H11.0z';
      const base = 'M10.2 36.2h24.6l.8 3.9H9.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="r_batt" d={batt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M29.6 9.4h4.4v6.2h-5.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_corb" d={corbel} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.2, y: 15.6, w: 22.6, h: 3.0 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="r_twr" d={tower} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 18.6h4.2c.2 5.0.6 9.8 1.6 14.6h-4.6c-.6-4.8-.9-9.6-1.2-14.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.0, y: 33.2, w: 23.0, h: 3.0 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 36.2, w: 26.2, h: 3.9 })}
          </ClippedShape>
        </g>
      );
    }
  }
}

/**
 * Distinct per-style Knight (Horse) Renderer across ALL 15 piece styles.
 * Anatomy invariant: upright ears (y=6..10), clean 45-50° forehead-to-muzzle slope ending at y=18.5..21.5
 * (never drooping anteater snouts), crisp throat tuck at (21, 22.5), proud chest & curved mane down to y=34.2.
 */
export function renderStyledKnight(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, inner, sw, join, cap, isWhite } = p;
  if (isThemedGroupA(set)) return renderThemedKnightA(p);
  if (isThemedGroupB(set)) return renderThemedKnightB(p);

  switch (set) {
    case 'basic': {
      const sh = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const d =
        'M20.8 8.8l-1.5-3.3 3.4 2.5 2.4-2.1 1.0 3.2c6.8 2.0 9.6 8.6 8.4 18.2l-.7 7.1H14.2c.5-5.2 3.2-9.0 7.0-11.8.6-.5.2-1.4-.6-.9-2.1 1.5-4.4 2.4-7.0 2.5-1.7.1-3.1-.4-3.7-1.5-.3-.5-.3-1.0 0-1.3l.7-.5c-1.1-.1-2.0-.6-2.1-1.8-.1-1.3 1.0-3.1 2.9-5.0 2.0-2.0 3.6-4.2 5.0-6.0 1.2-1.5 2.6-2.5 4.4-3.1z';
      const upper = 'M11.4 34.4h22.8l1.0 2.4H10.4z';
      const base = 'M10.2 36.8h25.2l.6 3.4H9.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="n_body" d={d} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.1 9.1c6.8 2.0 9.6 8.6 8.4 18.2l-.7 7.1h-6.2c1.2-9.6.6-17.8-1.5-25.3z" fill={sh} />
            <polygon points="15.0,14.2 17.7,13.1 17.0,15.6" fill={inner} />
            <circle cx="10.4" cy="20.4" r="0.82" fill={inner} />
            <path d="M10.6 22.8c1.4-.1 2.7-.5 3.8-1.2" stroke={inner} strokeWidth={p.cutoutSw} fill="none" />
            <path
              d="M26.2 10.9c4.1 2.8 5.9 8.6 5.2 20.0"
              stroke={inner}
              strokeWidth={isWhite ? '1.1' : '1.2'}
              fill="none"
            />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.4, y: 34.4, w: 24.8, h: 2.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.6, y: 36.8, w: 26.4, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow, carvedLine, mortarLine } = tournamentTokens(isWhite);
      const stallion =
        'M18.2 6.0L20.1 8.2L21.8 6.3C25.0 7.4 27.8 9.6 29.4 12.2L28.1 12.0C30.2 13.9 31.6 16.3 32.0 18.6L30.7 18.2C32.3 20.4 33.2 23.0 33.3 25.5L32.1 24.9C33.2 28.0 33.4 31.0 33.0 34.0H12.4C12.9 29.2 15.6 25.0 20.8 21.8C18.6 24.4 15.4 25.5 12.4 24.9C10.6 24.6 9.6 23.8 9.9 22.7C10.4 22.3 11.2 22.1 11.8 22.0C10.0 22.1 8.5 21.8 8.3 20.4C8.1 19.0 9.4 17.2 11.4 15.4C13.4 13.6 14.6 11.8 15.3 10.2C16.0 8.6 17.1 7.3 18.2 6.0Z';
      const upperRing =
        'M11.4 34.0h22.2c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5H11.4c-1.4 0-2.2-.72-2.2-1.5s.8-1.5 2.2-1.5z';
      const plinth = 'M7.4 40.4v-1.8c0-1.0.9-1.6 2.2-1.6h25.8c1.3 0 2.2.6 2.2 1.6v1.8z';
      const ringSw = thinBorder(sw, 0.95);
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="n_body" d={stallion} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M21.8 6.3C25.0 7.4 27.8 9.6 29.4 12.2L28.1 12.0C30.2 13.9 31.6 16.3 32.0 18.6L30.7 18.2C32.3 20.4 33.2 23.0 33.3 25.5L32.1 24.9C33.2 28.0 33.4 31.0 33.0 34.0h-6.6c.4-6.2-.4-12.8-2.2-18.8-.8-3.0-1.6-6.0-2.4-8.9z"
              fill={shadowSide}
            />
            <path d="M11.2 24.5C13.8 25.2 17.8 24.8 20.8 21.8C18.0 23.2 14.5 23.8 11.2 24.5Z" fill={shadowSide} />
            <path d="M20.3 8.2l1.3-1.3.9 2.5z" fill={shadowSide} />
            <path d="M24.8 10.6c1.2 1.6 2.0 3.4 2.4 5.2" stroke={mortarLine} strokeWidth="0.82" fill="none" />
            <path d="M26.9 16.6c1.1 1.9 1.8 4.0 2.1 6.2" stroke={mortarLine} strokeWidth="0.82" fill="none" />
            <path d="M27.9 23.2c.9 2.6 1.2 5.6 1.1 8.8" stroke={mortarLine} strokeWidth="0.82" fill="none" />
            <path d="M10.1 19.6c.45-.45 1.0-.35 1.3.15" stroke={carvedLine} strokeWidth="0.95" fill="none" />
            <path d="M11.6 22.0c1.3-.15 2.4-.55 3.3-1.1" stroke={carvedLine} strokeWidth="0.95" fill="none" />
            <path d="M14.2 12.2c1.2-.7 2.6-.5 3.5.2" stroke={carvedLine} strokeWidth="0.9" fill="none" />
            <ellipse cx="15.8" cy="13.4" rx="1.45" ry="0.88" transform="rotate(18 15.8 13.4)" fill={carvedLine} />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d={upperRing} fill={fillRef} stroke={stroke} sw={ringSw} join={join} cap={cap}>
            <path d="M27.8 34.0h5.8c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5h-4.4c-.3-1.1-.7-2.1-1.4-3.0z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 37.0h7.0c1.3 0 2.2.6 2.2 1.6v1.8h-6.6c-.5-1.3-1.4-2.5-2.6-3.4z" fill={deepShadow} />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_neo':
    default: {
      const { celShadow } = neoTokens(isWhite);
      const stallion =
        'M16.7 8.6l1.2-3.3c.3-.7 1.1-.7 1.6-.1l2.0 2.5C28.8 9.1 34.4 17.2 34.4 33.9H13.4c.5-4.8 3.9-8.5 8.1-12.1-1.9 2.0-4.6 3.0-7.7 2.9-1.7-.1-2.8-.6-3.1-1.6-.1-.4.2-.8.7-1.0-1.6.1-3.1-.4-3.3-1.8-.2-1.4 1.1-3.4 2.9-5.5 1.8-2.0 3.0-3.9 4.2-5.4.6-.7 1.0-.8 1.5-.8z';
      const plinth = 'M9.0 40.3V37.3c0-2.0 1.4-3.4 3.6-3.4h19.8c2.2 0 3.6 1.4 3.6 3.4v3.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="n_body" d={stallion} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M21.5 7.7C28.8 9.1 34.4 17.2 34.4 33.9H25.2C27.4 21.8 26.0 12.9 21.5 7.7Z" fill={celShadow} opacity="0.92" />
            <path d="M11.6 24.1c2.4.5 5.4.2 8.2-2.2.8-.7 1.8-.1 1.6.9-2.0 2.0-5.4 3.0-9.8 1.3z" fill={celShadow} opacity="0.92" />
            <path d="M11.3 22.1c1.2-.1 2.2-.4 3.1-.9" stroke={isWhite ? stroke : inner} strokeWidth={p.cutoutSw} fill="none" opacity="0.85" />
            <path d="M15.8 12.9c.7-1.4 2.2-1.8 3.2-1.0-.3 1.4-1.7 1.9-3.2 1.0z" fill={isWhite ? stroke : inner} />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.8 33.9h4.6c2.2 0 3.6 1.4 3.6 3.4v3.0h-6.2c0-2.5-.5-4.7-2.0-6.4z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cburnett': {
      const sh = isWhite ? 'rgba(130, 118, 90, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const bodyPath = 'M22.0 10.0c9.6 1.0 15.4 7.8 14.8 26.8H14.8c.2-8.2 9.2-6.2 7.4-19.6z';
      const headPath =
        'M24.0 17.8c.4 2.6-5.2 6.6-7.6 8.2-2.8 1.8-2.6 4.0-4.6 4.0-1.0-.8 1.2-2.8 0-2.8-.9 0 .2 1.1-.9 1.8-.9 0-3.6.9-3.6-3.6 0-1.8 5.4-10.8 5.4-10.8s1.7-1.7 1.8-3.2c-.7-.9-.4-1.8-.4-2.7.9-.9 2.7 2.2 2.7 2.2h1.8s.7-1.8 2.2-2.7c.9 0 .9 2.7.9 2.7';
      const base = 'M12.0 36.8h24.8l.8 3.4H11.2z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="n_body" d={bodyPath} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.6 11.4c5.8 2.8 9.6 9.8 9.2 25.4h-6.2c.6-10.2-.4-18.8-3.0-25.4z" fill={sh} />
            <path d="M24.6 10.8c5.6 1.8 9.2 7.6 9.2 18.8M27.4 13.4c3.6 2.8 5.0 7.8 4.8 14.6" stroke={inner} strokeWidth={p.cutoutSw} fill="none" opacity="0.82" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_head"
            d={`${headPath}z`}
            clipD={`${headPath}z`}
            strokeD={headPath}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            <circle cx="9.6" cy="25.2" r="0.65" fill={inner} />
            <ellipse cx="14.9" cy="15.3" rx="0.72" ry="1.3" transform="rotate(28 14.9 15.3)" fill={inner} />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.2, y: 36.8, w: 26.4, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_merida': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const stallion =
        'M21.4 9.2L19.4 5.4L22.5 8.0L25.4 5.4L26.3 9.0C32.6 10.6 36.0 17.2 34.8 26.6L34.0 34.0H14.2C14.8 29.0 17.5 25.2 21.0 22.0C19.2 24.4 16.0 25.4 13.0 25.0C11.0 24.8 9.9 24.0 10.2 22.8C10.5 22.4 11.1 22.1 11.6 22.0C9.8 22.1 8.5 21.6 8.3 20.1C8.2 18.7 9.6 16.8 11.8 14.8C13.8 12.9 15.2 11.4 16.8 10.2C18.2 9.4 19.8 9.2 21.4 9.2Z';
      const upper = 'M11.6 34.0h23.4l1.2 2.7H10.4z';
      const base = 'M10.0 36.7h26.6l.6 3.5H9.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="n_body" d={stallion} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.3 9.0C32.6 10.6 36.0 17.2 34.8 26.6L34.0 34.0h-6.4c1.2-9.6.8-17.8-1.3-25.0z" fill={sh} />
            <path d="M26.4 11.2c3.4 2.4 5.1 7.2 4.7 14.4c-.2 2.4-.5 4.4-.9 6.0" stroke={inner} strokeWidth={p.cutoutSw} fill="none" />
            <path d="M29.2 13.6c2.2 2.6 3.0 6.6 2.6 11.6" stroke={inner} strokeWidth="0.9" fill="none" opacity="0.82" />
            <ellipse cx="16.0" cy="14.2" rx="1.45" ry="0.9" transform="rotate(-16 16.0 14.2)" fill={inner} />
            <ellipse cx="10.4" cy="20.1" rx="0.68" ry="0.9" transform="rotate(20 10.4 20.1)" fill={inner} />
            <path d="M11.6 22.3c1.6-.1 3.1-.6 4.4-1.4" stroke={inner} strokeWidth={p.cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.4, y: 34.0, w: 25.8, h: 2.7 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 36.7, w: 27.8, h: 3.5 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cases': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const stallion =
        'M21.2 9.4l-1.5-3.6 3.2 2.4 2.5-2.2 1.1 3.2c6.2 2.0 9.4 8.2 8.4 17.8l-.6 7.4H14.2c.4-5.0 3.0-8.8 6.8-12.0-1.9 2.2-4.8 3.2-7.8 2.9-1.8-.2-3.0-.8-3.3-1.9-.1-.4.2-.8.7-1.0-1.6.1-3.1-.5-3.2-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.9 1.4-1.5 3.1-2.5 5.4-3.0z';
      const upper = 'M11.6 34.4h23.6l1.0 2.3H10.6z';
      const base = 'M10.2 36.7h26.4l.6 3.5H9.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="n_body" d={stallion} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.5 9.2c6.2 2.0 9.4 8.2 8.4 17.8l-.6 7.4h-6.4c1.2-9.6.8-17.8-1.4-25.2z" fill={sh} />
            <circle cx="16.2" cy="14.2" r="1.2" fill={inner} />
            <circle cx="10.4" cy="20.4" r="0.78" fill={inner} />
            <path d="M11.4 22.6c1.5-.1 2.9-.6 4.2-1.4" stroke={inner} strokeWidth={p.cutoutSw} fill="none" />
            <path
              d="M26.6 11.8c4.0 2.6 6.0 8.0 5.4 18.0"
              stroke={inner}
              strokeWidth={isWhite ? '1.05' : '1.18'}
              fill="none"
              opacity="0.84"
            />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.6, y: 34.4, w: 25.6, h: 2.3 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.6, y: 36.7, w: 27.6, h: 3.5 })}
          </ClippedShape>
        </g>
      );
    }
  }
}

/**
 * Distinct per-style Bishop Renderer across ALL 15 piece styles (STRICTLY CROSS-FREE).
 * Proportions: Tall & slender (~35px height, top ~y=4.8..5.6, slender mitre x=16..29, tall stem y=23.6..34.6).
 */
export function renderStyledBishop(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, inner, sw, join, cap, isWhite } = p;
  if (isThemedGroupA(set)) return renderThemedBishopA(p);
  if (isThemedGroupB(set)) return renderThemedBishopB(p);

  switch (set) {
    case 'basic': {
      const sh = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const mitre = 'M22.5 7.8C15.9 11.4 14.6 17.8 16.8 23.6h11.4C30.4 17.8 29.1 11.4 22.5 7.8Z';
      const col1 = 'M16.2 23.6h12.6l.8 2.4H15.4z';
      const col2 = 'M15.4 26.0h14.2l.8 2.4H14.6z';
      const skirt = 'M15.4 28.4h14.2c.3 2.4 1.2 4.4 2.4 6.0H13.0c1.2-1.6 2.1-3.6 2.4-6.0z';
      const upper = 'M11.0 34.4h23.0l1.0 2.6H10.0z';
      const base = 'M10.0 37.0h25.0l.6 3.2H9.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.7} r={2.0} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_mitre" d={mitre} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.8C26.5 11.8 27.6 17.8 25.4 23.6h2.8C30.4 17.8 29.1 11.4 22.5 7.8Z" fill={sh} />
            <path d="M25.4 11.6l-5.2 5.2" stroke={inner} strokeWidth="1.45" />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_c1" d={col1} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 15.4, y: 23.6, w: 14.2, h: 2.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_c2" d={col2} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 14.6, y: 26.0, w: 15.8, h: 2.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M25.2 28.4h4.4c.3 2.4 1.2 4.4 2.4 6.0h-4.6c-.9-1.6-1.7-3.6-2.2-6.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.0, y: 34.4, w: 25.0, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 37.0, w: 26.2, h: 3.2 })}
          </ClippedShape>
        </g>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow, highGleam } = tournamentTokens(isWhite);
      const mitreHead =
        'M22.5 8.2C15.2 11.8 13.8 18.2 16.6 24.0h11.8c2.6-4.2 2.4-8.4-.2-11.6l-4.2 4.4c-.7.7-1.9.2-1.7-.8l3.4-5.3c-.9-.9-2.0-1.8-3.2-2.5Z';
      const collar =
        'M16.6 24.0h11.8c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3H16.6c-1.1 0-1.8-.58-1.8-1.3s.7-1.3 1.8-1.3z';
      const skirt = 'M17.0 26.6c-.2 2.8-1.6 5.2-4.6 7.4h20.2c-3.0-2.2-4.4-4.6-4.6-7.4z';
      const upperRing =
        'M11.4 34.0h22.2c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5H11.4c-1.4 0-2.2-.72-2.2-1.5s.8-1.5 2.2-1.5z';
      const plinth = 'M7.4 40.4v-1.8c0-1.0.9-1.6 2.2-1.6h25.8c1.3 0 2.2.6 2.2 1.6v1.8z';
      const ringSw = thinBorder(sw, 0.94);
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={6.1} r={2.05} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.92)} join={join} cap={cap}>
            <path d="M23.1 4.2a2.05 2.05 0 0 1 0 3.8c.7-.5 1.0-1.2 1.0-1.9s-.3-1.4-1.0-1.9z" fill={shadowSide} />
            <circle cx="21.8" cy="5.4" r="0.6" fill={highGleam} />
          </ClippedCircle>
          <ClippedShape uid={uid} part="b_mitre" d={mitreHead} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M25.6 15.2l2.6-2.8c2.6 3.2 2.8 7.4.2 11.6h-3.8c1.5-2.8 1.8-5.9 1.0-8.8z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_c1" d={collar} fill={fillRef} stroke={stroke} sw={ringSw} join={join} cap={cap}>
            <path d="M23.8 24.0h4.6c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3h-3.8c.4-.8.4-1.7-.8-2.6z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M25.0 26.6h3.0c.2 2.8 1.6 5.2 4.6 7.4h-5.2c-1.2-2.4-2.0-4.8-2.4-7.4z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d={upperRing} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.95)} join={join} cap={cap}>
            <path d="M27.8 34.0h5.8c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5h-4.4c-.3-1.1-.7-2.1-1.4-3.0z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 37.0h7.0c1.3 0 2.2.6 2.2 1.6v1.8h-6.6c-.5-1.3-1.4-2.5-2.6-3.4z" fill={deepShadow} />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_neo':
    default: {
      const { celShadow } = neoTokens(isWhite);
      const mitre = 'M22.5 8.4C15.8 12.1 14.3 18.0 16.6 23.1H28.4C30.7 18.0 29.2 12.1 22.5 8.4Z';
      const skirt = 'M17.2 25.7c-.2 3.1-1.9 5.8-4.7 8.3h20.0c-2.8-2.5-4.5-5.2-4.7-8.3z';
      const plinth = 'M9.4 40.3V37.4c0-2.0 1.4-3.4 3.6-3.4h19.0c2.2 0 3.6 1.4 3.6 3.4v2.9z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={6.1} r={2.05} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_mitre" d={mitre} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 8.4C26.4 13.2 27.2 18.2 25.2 23.1H28.4C30.7 18.0 29.2 12.1 22.5 8.4Z" fill={celShadow} opacity="0.92" />
            <path d="M25.6 12.1l-5.0 5.0" stroke={isWhite ? stroke : inner} strokeWidth="1.5" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_col" cx={22.5} cy={24.4} rx={7.0} ry={1.55} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 15.5, y: 22.8, w: 14.0, h: 3.2 })}
          </ClippedEllipse>
          <ClippedShape uid={uid} part="b_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M25.0 25.7h2.8c.2 3.1 1.9 5.8 4.7 8.3h-5.0c-1.3-2.5-2.2-5.2-2.5-8.3z" fill={celShadow} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.0 34.0h4.0c2.2 0 3.6 1.4 3.6 3.4v2.9h-6.0c0-2.5-.4-4.7-1.6-6.3z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cburnett': {
      const sh = isWhite ? 'rgba(130, 118, 90, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const mitre = 'M22.5 8.0c-5.6 3.6-7.0 9.8-5.0 15.2h10.0c2.0-5.4.6-11.6-5.0-15.2z';
      const col = 'M15.4 23.2h14.2c1.2.4 1.2 2.2 0 2.6H15.4c-1.2-.4-1.2-2.2 0-2.6z';
      const skirt = 'M17.2 25.8c0 3.0-1.2 5.4-3.4 6.6h17.4c-2.2-1.2-3.4-3.6-3.4-6.6z';
      const ribbon =
        'M9.0 36.8c3.4-.9 10.1.5 13.5-1.8 3.4 2.3 10.1.9 13.5 1.8l-1.4 3.0c-3.4-1.0-8.6-.4-12.1-2.0-3.5 1.6-8.7 1.0-12.1 2.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={2.0} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_mitre" d={mitre} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 8.0c3.6 3.8 4.6 9.8 2.6 15.2h2.4c2.0-5.4.6-11.6-5.0-15.2z" fill={sh} />
            <path d="M25.4 11.8l-4.8 4.8" stroke={inner} strokeWidth="1.45" />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 14.2, y: 23.2, w: 16.6, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M25.0 25.8h2.8c0 3.0 1.2 5.4 3.4 6.6h-4.6c-1.0-1.4-1.6-3.6-1.6-6.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d={ribbon} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 34.8, w: 27.0, h: 5.5 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_merida': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const mitre = 'M22.5 7.9C15.8 11.7 14.4 17.8 16.6 22.8h11.8C30.6 17.8 29.2 11.7 22.5 7.9Z';
      const col = 'M16.0 22.8h13.0c1.0 0 1.2 2.0 0 2.6H16.0c-1.2-.6-1.0-2.6 0-2.6z';
      const skirt = 'M17.4 25.4h10.2c.4 3.2 1.8 5.6 3.8 7.2H13.6c2.0-1.6 3.4-4.0 3.8-7.2z';
      const ribbon =
        'M8.5 36.8c4.2-1.0 9.5.8 14.0-1.8 4.5 2.6 9.8.8 14.0 1.8l-1.4 3.2c-3.8-1.1-8.8-.3-12.6-2.0-3.8 1.7-8.8.9-12.6 2.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.7} r={1.95} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_mitre" d={mitre} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.9c3.8 3.8 4.8 9.6 2.8 14.9h3.1C30.6 17.8 29.2 11.7 22.5 7.9Z" fill={sh} />
            <path d="M25.4 11.5l-5.0 5.0" stroke={inner} strokeWidth="1.45" />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 15.0, y: 22.8, w: 15.0, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M24.8 25.4h2.8c.4 3.2 1.8 5.6 3.8 7.2h-4.6c-1.1-1.8-1.7-4.2-2.0-7.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d={ribbon} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.5, y: 34.8, w: 28.0, h: 5.5 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cases': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const mitre = 'M22.5 8.0C16.1 11.6 14.8 17.8 16.8 23.4h11.4C30.2 17.8 28.9 11.6 22.5 8.0Z';
      const col = 'M15.2 24.8c0-.9 3.1-1.4 7.3-1.4s7.3.5 7.3 1.4-3.1 1.4-7.3 1.4-7.3-.5-7.3-1.4z';
      const skirt = 'M17.0 26.2c-.3 2.8-1.4 5.4-3.8 8.0h18.6c-2.4-2.6-3.5-5.2-3.8-8.0z';
      const upper = 'M11.4 34.2h22.2l1.2 2.6H10.2z';
      const base = 'M9.8 36.8h25.4l.6 3.4H9.2z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={2.0} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_mitre" d={mitre} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 8.0c3.6 3.8 4.6 9.6 2.8 15.4h2.9C30.2 17.8 28.9 11.6 22.5 8.0Z" fill={sh} />
            <path d="M25.4 11.8l-5.0 5.0" stroke={inner} strokeWidth="1.45" />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 15.2, y: 23.4, w: 14.6, h: 2.8 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M25.2 26.2h2.8c.3 2.8 1.4 5.4 3.8 8.0h-4.8c-1.0-2.4-1.6-5.0-1.8-8.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.2, y: 34.2, w: 24.6, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.8, w: 26.6, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }
  }
}

/**
 * Distinct per-style Queen Renderer across ALL 15 piece styles.
 * Proportions: Tall & regal (~35.5px height, crown span x=10.6..34.4, collar y=22.4, tall gown y=23.6..34.6).
 */
export function renderStyledQueen(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, inner, sw, join, cap, isWhite } = p;
  if (isThemedGroupA(set)) return renderThemedQueenA(p);
  if (isThemedGroupB(set)) return renderThemedQueenB(p);
  const pearlSw = thinBorder(sw, 0.9);

  switch (set) {
    case 'basic': {
      const sh = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const crown = 'M9.6 13.4l4.8 11.4h16.2l4.8-11.4-5.8 7.2-1.2-10.4-4.0 9.6-1.9-11.2-1.9 11.2-4.0-9.6-1.2 10.4z';
      const col = 'M14.4 24.8h16.2l.8 2.8H13.6z';
      const skirt = 'M13.6 27.6h17.8l1.6 6.8H12.0z';
      const upper = 'M10.6 34.4h23.8l1.0 2.6H9.6z';
      const base = 'M9.6 37.0h25.8l.6 3.2H9.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="q_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 10.2l1.2 10.4 5.8-7.2-4.8 11.4h-5.6l1.2-9.8z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p0" cx={9.2} cy={11.9} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p1" cx={16.2} cy={8.7} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={22.5} cy={7.0} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={28.8} cy={8.7} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={35.8} cy={11.9} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="q_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 13.6, y: 24.8, w: 17.8, h: 2.8 })}
            <circle cx="18.0" cy="26.2" r="0.72" fill={inner} />
            <circle cx="22.5" cy="26.2" r="0.82" fill={inner} />
            <circle cx="27.0" cy="26.2" r="0.72" fill={inner} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 27.6h5.2l1.6 6.8h-5.0l-1.8-6.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.6, y: 34.4, w: 25.8, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 37.0, w: 27.0, h: 3.2 })}
          </ClippedShape>
        </g>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow } = tournamentTokens(isWhite);
      const coronet =
        'M8.6 13.0c2.0 3.6 3.9 7.2 5.8 11.0h16.2c1.9-3.8 3.8-7.4 5.8-11.0-2.0 1.9-3.9 3.8-5.6 5.5-.3-3.1-.6-6.2-1.0-9.2-1.6 2.7-3.1 5.4-4.5 8.1-.9-3.2-1.9-6.5-2.8-9.8-.9 3.3-1.9 6.6-2.8 9.8-1.4-2.7-2.9-5.4-4.5-8.1-.4 3.0-.7 6.1-1.0 9.2-1.7-1.7-3.6-3.6-5.6-5.5z';
      const collar =
        'M14.8 24.0h15.4c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3H14.8c-1.1 0-1.8-.58-1.8-1.3s.7-1.3 1.8-1.3z';
      const skirt = 'M15.4 26.6c0 3.0-1.2 5.4-3.6 7.4h21.4c-2.4-2.0-3.6-4.4-3.6-7.4z';
      const upperRing =
        'M11.2 34.0h22.6c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5H11.2c-1.4 0-2.2-.72-2.2-1.5s.8-1.5 2.2-1.5z';
      const plinth = 'M7.2 40.4v-1.8c0-1.0.9-1.6 2.2-1.6h26.2c1.3 0 2.2.6 2.2 1.6v1.8z';
      const ringSw = thinBorder(sw, 0.94);
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="q_crown" d={coronet} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.6c.9 3.3 1.9 6.6 2.8 9.8l-.6 6.6h-2.2z" fill={shadowSide} />
            <path
              d="M29.8 9.3c.4 3.0.7 6.1 1.0 9.2 1.7-1.7 3.6-3.6 5.6-5.5-2.0 3.6-3.9 7.2-5.8 11.0h-5.0c1.3-4.8 2.7-9.7 4.2-14.7z"
              fill={shadowSide}
            />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p0" cx={8.4} cy={12.2} r={1.65} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p1" cx={15.0} cy={8.7} r={1.75} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={22.5} cy={7.1} r={1.9} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={30.0} cy={8.7} r={1.75} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={36.6} cy={12.2} r={1.65} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="q_col" d={collar} fill={fillRef} stroke={stroke} sw={ringSw} join={join} cap={cap}>
            <path d="M25.4 24.0h4.8c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3h-4.0c.4-.8.4-1.7-.8-2.6z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.6 26.6h3.0c0 3.0 1.2 5.4 3.6 7.4h-5.4c-.7-2.4-1.1-4.8-1.2-7.4z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d={upperRing} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.95)} join={join} cap={cap}>
            <path d="M27.8 34.0h6.0c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5h-4.6c-.3-1.1-.7-2.1-1.4-3.0z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 37.0h7.2c1.3 0 2.2.6 2.2 1.6v1.8h-6.8c-.5-1.3-1.4-2.5-2.6-3.4z" fill={deepShadow} />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_neo':
    default: {
      const { celShadow } = neoTokens(isWhite);
      const crown =
        'M10.4 14.0c1.4 3.8 2.8 7.5 4.2 11.0h15.8c1.4-3.5 2.8-7.2 4.2-11.0-1.8 1.6-3.4 3.1-4.8 4.4-1.0-2.1-1.9-4.2-2.6-6.2-1.6 1.8-3.2 3.6-4.7 5.2-1.5-1.6-3.1-3.4-4.7-5.2-.7 2.0-1.6 4.1-2.6 6.2-1.4-1.3-3.0-2.8-4.8-4.4z';
      const skirt = 'M14.6 25.0c.1 3.2-1.0 6.2-2.9 9.0h21.6c-1.9-2.8-3.0-5.8-2.9-9.0z';
      const plinth = 'M9.0 40.3V37.4c0-2.0 1.4-3.4 3.6-3.4h19.8c2.2 0 3.6 1.4 3.6 3.4v2.9z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="q_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M27.2 12.2c.7 2.0 1.6 4.1 2.6 6.2 1.4-1.3 3.0-2.8 4.8-4.4-1.4 3.8-2.8 7.5-4.2 11.0h-5.0c1.0-3.8 1.6-8.0 1.8-12.8z"
              fill={celShadow}
              opacity="0.92"
            />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p0" cx={9.8} cy={12.6} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p1" cx={16.2} cy={10.0} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={22.5} cy={9.0} r={1.8} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={28.8} cy={10.0} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={35.2} cy={12.6} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="q_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.4 25.0h3.0c-.1 3.2 1.0 6.2 2.9 9.0h-5.4c-.7-2.8-1.0-5.8-.5-9.0z" fill={celShadow} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.2 34.0h4.2c2.2 0 3.6 1.4 3.6 3.4v2.9h-6.2c0-2.5-.4-4.7-1.6-6.3z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cburnett': {
      const sh = isWhite ? 'rgba(130, 118, 90, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const crown = 'M9.0 13.0l6.2 13.5h14.6L36.0 13.0l-6.0 9.0-1.6-12.0-5.9 10.5L16.6 10.0l-1.6 12.0z';
      const skirt = 'M11.6 29.8c3.6-1.8 18.2-1.8 21.8 0l-1.8 4.4c-5.8-1.6-12.4-1.6-18.2 0z';
      const col = 'M14.2 26.5c4.6-1.2 12.0-1.2 16.6 0l2.6 3.3c-5.8-1.4-16.0-1.4-21.8 0z';
      const base = 'M11.0 34.4c6.6-1.8 16.4-1.8 23.0 0l1.2 5.4c-7.8-1.8-17.6-1.8-25.4 0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="q_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 10.0l1.6 12.0 6.0-9.0-6.2 13.5h-5.2l1.6-10.2z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p0" cx={8.4} cy={11.6} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p1" cx={16.4} cy={8.6} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={22.5} cy={6.8} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={28.6} cy={8.6} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={36.6} cy={11.6} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="q_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.6, y: 28.0, w: 21.8, h: 6.5 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="q_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.6, y: 25.2, w: 21.8, h: 4.8 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.8, y: 32.5, w: 25.4, h: 7.5 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_merida': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const crown =
        'M9.4 13.0L14.4 24.4c5.2-1.2 11.0-1.2 16.2 0L35.6 13.0L29.9 19.8L29.1 10.0L24.5 18.8L22.5 8.4L20.5 18.8L15.9 10.0L15.1 19.8Z';
      const skirt = 'M14.4 24.4c5.2-1.2 11.0-1.2 16.2 0l2.2 10.0H12.2z';
      const upper = 'M10.4 34.4h24.2l1.2 2.4H9.2z';
      const base = 'M8.8 36.8h27.4l.7 3.4H8.1z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="q_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M29.1 10.0L29.9 19.8L35.6 13.0L30.6 24.4h-5.0l1.6-9.8z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p0" cx={8.8} cy={11.6} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p1" cx={15.3} cy={8.5} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={22.5} cy={6.8} r={1.7} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={29.7} cy={8.5} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={36.2} cy={11.6} r={1.55} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="q_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 24.0l4.4.4 2.2 10.0h-5.0l-1.6-10.4z" fill={sh} />
            <path d="M14.8 27.6c4.9-1.2 10.5-1.2 15.4 0" stroke={inner} strokeWidth={p.cutoutSw} fill="none" />
            <circle cx="17.8" cy="25.6" r="0.72" fill={inner} />
            <circle cx="22.5" cy="25.2" r="0.82" fill={inner} />
            <circle cx="27.2" cy="25.6" r="0.72" fill={inner} />
            <path d="M13.6 31.8c5.7-1.2 12.1-1.2 17.8 0" stroke={inner} strokeWidth={p.cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 34.4, w: 26.6, h: 2.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.1, y: 36.8, w: 28.8, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cases': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const crown = 'M10.4 13.2l4.2 10.8h15.8l4.2-10.8-5.4 6.2-1.6-9.2-3.6 8.6-1.5-10.2-1.5 10.2-3.6-8.6-1.6 9.2z';
      const col = 'M14.0 25.3c0-.95 3.6-1.45 8.5-1.45s8.5.5 8.5 1.45-3.6 1.45-8.5 1.45-8.5-.5-8.5-1.45z';
      const skirt = 'M15.4 26.8c-.3 2.6-1.3 5.0-3.0 7.4h20.2c-1.7-2.4-2.7-4.8-3.0-7.4z';
      const upper = 'M10.6 34.2h23.8l1.2 2.6H9.4z';
      const base = 'M9.2 36.8h26.6l.6 3.4H8.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="q_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.6 10.2l1.6 9.2 5.4-6.2-4.2 10.8h-5.0l1.4-9.8z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p0" cx={9.8} cy={11.8} r={1.5} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p1" cx={16.2} cy={8.8} r={1.5} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={22.5} cy={7.1} r={1.65} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={28.8} cy={8.8} r={1.5} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={35.2} cy={11.8} r={1.5} fill={fillRef} stroke={stroke} sw={pearlSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="q_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 14.0, y: 23.8, w: 17.0, h: 3.0 })}
            <circle cx="18.0" cy="25.3" r="0.7" fill={inner} />
            <circle cx="22.5" cy="25.3" r="0.8" fill={inner} />
            <circle cx="27.0" cy="25.3" r="0.7" fill={inner} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 26.8h3.4c.3 2.6 1.3 5.0 3.0 7.4h-4.8c-.9-2.4-1.4-4.8-1.6-7.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 34.2, w: 26.2, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 36.8, w: 27.8, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }
  }
}

/**
 * Distinct per-style King Body across ALL 15 piece styles.
 * Proportions: Tallest royal silhouette (finial y=2.3..12.5, crown lobes y=14..24.8, tall robe y=24.8..34.6, base x=8.5..36.5).
 */
export function renderStyledKingBody(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, stroke, inner, sw, join, cap, isWhite } = p;
  if (isThemedGroupA(set)) return renderThemedKingBodyA(p);
  if (isThemedGroupB(set)) return renderThemedKingBodyB(p);
  const pedSw = thinBorder(sw, 0.92);

  switch (set) {
    case 'basic': {
      const sh = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const ped = 'M20.8 11.4h3.4v2.9h-3.4z';
      const crown =
        'M22.5 14.3C18.2 11.4 10.6 12.8 11.2 20.0c.4 3.0 2.0 4.9 3.8 6.0h15.0c1.8-1.1 3.4-3.0 3.8-6.0.6-7.2-7.0-8.6-11.3-5.7z';
      const col = 'M14.4 26.0h16.2l.8 2.6H13.6z';
      const skirt = 'M13.6 28.6h17.8l1.6 5.8H12.0z';
      const upper = 'M10.2 34.4h24.6l1.0 2.6H9.2z';
      const base = 'M9.2 37.0h26.6l.6 3.2H8.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="k_ped" d={ped} fill={fillRef} stroke={stroke} sw={pedSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="k_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.4 13.0c3.6.2 6.8 2.4 6.4 7.0-.4 3.0-2.0 4.9-3.8 6.0h-4.6c2.0-2.6 2.8-8.2 2.0-13.0z" fill={sh} />
            <path d="M22.5 14.5v11.3" stroke={inner} strokeWidth={p.cutoutSw} />
            <path
              d="M16.5 25.6c-1.7-4.0-.9-8.8 3.0-9.9M28.5 25.6c1.7-4.0.9-8.8-3.0-9.9"
              stroke={inner}
              strokeWidth={p.cutoutSw}
              fill="none"
            />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 13.6, y: 26.0, w: 17.8, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="k_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 28.6h5.2l1.6 5.8h-5.0l-1.8-5.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 34.4, w: 26.6, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 37.0, w: 27.8, h: 3.2 })}
          </ClippedShape>
        </g>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow, mortarLine } = tournamentTokens(isWhite);
      const ped = 'M20.7 11.4h3.6v3.8h-3.6z';
      const crown =
        'M22.5 15.2C20.2 13.2 14.6 12.6 12.0 15.8C10.1 18.2 11.0 21.8 14.2 24.0H30.8C34.0 21.8 34.9 18.2 33.0 15.8C30.4 12.6 24.8 13.2 22.5 15.2Z';
      const collar =
        'M14.6 24.0h15.8c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3H14.6c-1.1 0-1.8-.58-1.8-1.3s.7-1.3 1.8-1.3z';
      const skirt = 'M15.4 26.6c0 2.8-1.2 5.4-3.6 7.4h21.4c-2.4-2.0-3.6-4.4-3.6-7.4z';
      const upperRing =
        'M11.2 34.0h22.6c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5H11.2c-1.4 0-2.2-.72-2.2-1.5s.8-1.5 2.2-1.5z';
      const plinth = 'M7.2 40.4v-1.8c0-1.0.9-1.6 2.2-1.6h26.2c1.3 0 2.2.6 2.2 1.6v1.8z';
      const ringSw = thinBorder(sw, 0.94);
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="k_ped" d={ped} fill={fillRef} stroke={stroke} sw={pedSw} join={join} cap={cap}>
            <path d="M22.8 11.4h1.5v3.8h-1.5z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M27.8 13.8C30.4 14.0 32.0 15.6 32.4 18.0C32.6 20.2 31.6 22.4 29.4 24.0h1.4C34.0 21.8 34.9 18.2 33.0 15.8C31.4 14.0 29.6 13.5 27.8 13.8Z"
              fill={shadowSide}
            />
            <path d="M22.5 15.2c.6 2.4.7 5.4.3 8.8h-1.8c.2-3.4.5-6.4 1.5-8.8z" fill={shadowSide} opacity="0.65" />
            <path d="M22.5 15.5c-.1 2.4-.1 5.0 0 8.0" stroke={mortarLine} strokeWidth="0.82" fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_col" d={collar} fill={fillRef} stroke={stroke} sw={ringSw} join={join} cap={cap}>
            <path d="M25.6 24.0h4.8c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3h-4.0c.4-.8.4-1.7-.8-2.6z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.6 26.6h3.0c0 2.8 1.2 5.4 3.6 7.4h-5.4c-.7-2.4-1.1-4.8-1.2-7.4z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d={upperRing} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.95)} join={join} cap={cap}>
            <path d="M27.8 34.0h6.0c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5h-4.6c-.3-1.1-.7-2.1-1.4-3.0z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 37.0h7.2c1.3 0 2.2.6 2.2 1.6v1.8h-6.8c-.5-1.3-1.4-2.5-2.6-3.4z" fill={deepShadow} />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_neo':
    default: {
      const { celShadow } = neoTokens(isWhite);
      const ped = 'M20.8 11.6h3.4v2.8h-3.4z';
      const crown =
        'M22.5 14.4C18.2 11.8 10.9 13.6 11.8 20.5c.6 2.9 2.3 4.6 3.9 5.5h13.6c1.6-1.0 3.3-2.6 3.9-5.5.9-6.9-6.4-8.7-10.7-6.1z';
      const skirt = 'M15.0 26.0c-.1 3.0-1.1 5.5-3.0 8.0h21.0c-1.9-2.5-2.9-5.0-3.0-8.0z';
      const plinth = 'M8.8 40.3V37.4c0-2.0 1.4-3.4 3.6-3.4h20.2c2.2 0 3.6 1.4 3.6 3.4v2.9z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="k_ped" d={ped} fill={fillRef} stroke={stroke} sw={pedSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="k_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M22.5 14.4c4.3-2.6 11.6-.8 10.7 6.1-.6 2.9-2.3 4.6-3.9 5.5h-4.6c2.6-2.4 2.8-7.4-2.2-11.6z"
              fill={celShadow}
              opacity="0.92"
            />
            <path d="M22.5 14.6v11.3M15.6 23.8c4.2-1.4 9.6-1.4 13.8 0" stroke={isWhite ? stroke : inner} strokeWidth={p.cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.0 26.0h3.0c.1 3.0 1.1 5.5 3.0 8.0h-5.0c-.7-2.4-1.0-5.1-1.0-8.0z" fill={celShadow} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.2 34.0h4.4c2.2 0 3.6 1.4 3.6 3.4v2.9h-6.4c0-2.5-.5-4.7-1.6-6.3z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cburnett': {
      const sh = isWhite ? 'rgba(130, 118, 90, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const ped = 'M20.8 11.6h3.4v2.8h-3.4z';
      const midLobe = 'M22.5 23.6c0 0 4.5-7.4 3.0-10.0 0 0-1.0-2.4-3.0-2.4s-3.0 2.4-3.0 2.4c-1.5 2.6 3.0 10.0 3.0 10.0z';
      const crown =
        'M11.6 34.2c5.4 3.0 16.4 3.0 21.8 0v-7.0c0 0 8.2-4.6 5.0-11.2-3.4-6.0-12.4-3.0-15.9 2.4v2.2-2.2c-3.5-5.4-12.5-8.4-15.9-2.4-3.2 6.6 5.0 11.2 5.0 11.2z';
      const base = 'M11.6 34.4c5.4-2.8 16.4-2.8 21.8 0l1.2 4.8c-6.8-2.2-17.4-2.2-24.2 0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="k_ped" d={ped} fill={fillRef} stroke={stroke} sw={pedSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="k_mid" d={midLobe} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 19.0, y: 11.2, w: 7.0, h: 12.4 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="k_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M33.4 34.2v-7.0c0 0 8.2-4.6 5.0-11.2-2.4-4.2-7.6-4.0-11.6-1.0 3.4 2.2 3.8 7.8 1.8 12.2v7.0c1.8 0 3.4 0 4.8 0z"
              fill={sh}
            />
            <path d="M11.8 27.6c5.4-2.8 16.0-2.8 21.4 0" stroke={isWhite ? stroke : inner} strokeWidth={p.cutoutSw} fill="none" />
            <path d="M11.8 31.0c5.4-2.8 16.0-2.8 21.4 0" stroke={isWhite ? stroke : inner} strokeWidth={p.cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.4, y: 31.6, w: 24.2, h: 7.6 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_merida': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const ped = 'M20.8 11.2h3.4v3.3h-3.4z';
      const crown =
        'M22.5 14.4C18.6 11.3 10.4 12.5 10.9 20.5C11.2 23.5 13.4 25.3 15.2 26.5H29.8C31.6 25.3 33.8 23.5 34.1 20.5C34.6 12.5 26.4 11.3 22.5 14.4Z';
      const skirt = 'M14.4 26.5h16.2l2.6 7.5H11.8z';
      const upper = 'M10.4 34.0h24.2l1.6 2.7H8.8z';
      const base = 'M8.6 36.7h27.8l.6 3.5H8.0z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="k_ped" d={ped} fill={fillRef} stroke={stroke} sw={pedSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="k_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.6 12.8C31.2 13.2 34.4 15.2 34.1 20.5C33.8 23.5 31.6 25.3 29.8 26.5h-4.6c1.8-3.0 3.0-8.2 2.4-13.7z" fill={sh} />
            <path d="M22.5 14.7v11.6" stroke={inner} strokeWidth={p.cutoutSw} />
            <path
              d="M16.4 26.1c-1.7-4.5-0.9-9.6 3.1-10.6M28.6 26.1c1.7-4.5 0.9-9.6-3.1-10.6"
              stroke={inner}
              strokeWidth={p.cutoutSw}
              fill="none"
            />
            <path d="M15.4 25.1c4.5-1.3 9.7-1.3 14.2 0" stroke={inner} strokeWidth="0.95" fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 26.5h4.4l2.6 7.5h-5.0l-2.0-7.5z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 34.0, w: 27.4, h: 2.7 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.0, y: 36.7, w: 29.0, h: 3.5 })}
          </ClippedShape>
        </g>
      );
    }

    case 'basic_cases': {
      const sh = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';
      const ped = 'M20.6 11.4h3.8v2.8h-3.8z';
      const crown =
        'M22.5 14.2C18.0 11.4 10.2 12.6 10.9 20.0c.5 3.2 2.4 5.0 4.4 6.0h14.4c2.0-1.0 3.9-2.8 4.4-6.0.7-7.4-7.1-8.6-11.6-5.8z';
      const col = 'M14.0 27.2c0-.95 3.6-1.45 8.5-1.45s8.5.5 8.5 1.45-3.6 1.45-8.5 1.45-8.5-.5-8.5-1.45z';
      const skirt = 'M15.2 28.6c-.3 2.0-1.2 3.8-2.8 5.6h20.2c-1.6-1.8-2.5-3.6-2.8-5.6z';
      const upper = 'M10.4 34.2h24.2l1.2 2.6H9.2z';
      const base = 'M9.0 36.8h27.0l.6 3.4H8.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="k_ped" d={ped} fill={fillRef} stroke={stroke} sw={pedSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="k_crown" d={crown} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.4 12.8c3.8.4 7.2 2.4 6.7 7.2-.5 3.2-2.4 5.0-4.4 6.0h-4.4c1.8-2.8 2.8-8.0 2.1-13.2z" fill={sh} />
            <path
              d="M16.4 25.6c-2.0-4.0-1.0-8.6 3.0-9.8M28.6 25.6c2.0-4.0 1.0-8.6-3.0-9.8M22.5 14.4v11.4"
              stroke={inner}
              strokeWidth={p.cutoutSw}
              fill="none"
            />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_col" d={col} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 14.0, y: 25.75, w: 17.0, h: 2.9 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="k_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.2 28.6h3.6c.3 2.0 1.2 3.8 2.8 5.6h-4.6c-.9-1.8-1.5-3.6-1.8-5.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d={upper} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 34.2, w: 26.6, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d={base} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.8, w: 28.2, h: 3.4 })}
          </ClippedShape>
        </g>
      );
    }
  }
}

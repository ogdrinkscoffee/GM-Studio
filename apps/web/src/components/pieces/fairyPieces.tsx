import React from 'react';
import { PieceType } from '../../types/chess';
import {
  ClippedCircle,
  ClippedRect,
  ClippedShape,
  PieceRenderProps,
  neoTokens,
  themedFacetShadow,
  themedStroke,
  tournamentTokens
} from './pieceTypes';
import { isThemedGroupA, ThemedGroupAId } from './themedPiecesA';
import { isThemedGroupB, ThemedGroupBId } from './themedPiecesB';
import { ClassicAndNeoSetId, classicBaseAndCollar, isClassicOrNeoSet } from './variantClassicAndNeo';
import { themedBaseA } from './variantThemedA';
import { themedBaseB } from './variantThemedB';
import { renderSculptedDuck } from './duckPiece';

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

function resolveRightShade(p: PieceRenderProps): string {
  const { set, isWhite } = p;
  if (set === 'neo') return tournamentTokens(isWhite).shadowSide;
  if (set === 'basic_neo') return neoTokens(isWhite).celShadow;
  if (isThemedGroupA(set) || isThemedGroupB(set)) return themedFacetShadow(isWhite, set);
  if (isWhite) {
    return set === 'basic' ? 'rgba(110, 118, 134, 0.14)' : 'rgba(120, 110, 88, 0.14)';
  }
  return 'rgba(8, 10, 16, 0.28)';
}

function unifiedBase(
  p: PieceRenderProps,
  opts: { collarY: number; skirtTopY: number; topW: number; botW: number; accentNode?: React.ReactNode }
): React.ReactNode {
  const set = p.set;
  if (isThemedGroupA(set)) {
    return themedBaseA(set as ThemedGroupAId, p, opts);
  }
  if (isThemedGroupB(set)) {
    return themedBaseB(set as ThemedGroupBId, p, opts);
  }
  if (isClassicOrNeoSet(set)) {
    return classicBaseAndCollar(set as ClassicAndNeoSetId, p, {
      collarY: opts.collarY,
      skirtTopY: opts.skirtTopY,
      skirtTopW: opts.topW,
      skirtBotW: opts.botW,
      accentNode: opts.accentNode
    });
  }
  return classicBaseAndCollar('neo', { ...p, set: 'neo' }, {
    collarY: opts.collarY,
    skirtTopY: opts.skirtTopY,
    skirtTopW: opts.topW,
    skirtBotW: opts.botW,
    accentNode: opts.accentNode
  });
}

export const SCULPTED_FAIRY_AND_DUCK_TYPES = new Set<PieceType>([
  'd',
  'u',
  '+r',
  '+b',
  'l',
  's',
  'g',
  'h',
  'i',
  'v',
  'w',
  'j',
  't',
  'x',
  'y'
]);

/**
 * Renders the redesigned sculpted Duck (with stepped pedestal base & subtle theme-adaptive amber/slate tint)
 * and all 14 new fairy piece SVGs matching house stroke weights, bevels, and active piece-set pedestals.
 */
export function renderFairyOrDuckPiece(type: PieceType, p: PieceRenderProps): React.ReactNode {
  const { uid, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap, set } = p;
  const st = themedStroke(p);
  const sh = resolveRightShade(p);
  const detailColor = isClassicOrNeoSet(set) && isWhite ? st : inner;

  // 8-bit Retro Sprite support for Duck + all 14 new fairy pieces
  if (set === 'retro') {
    const cr = 'crispEdges' as const;
    switch (type) {
      case 'd':
        return renderSculptedDuck(p);
      case 'u':
        return (
          <g shapeRendering={cr}>
            <ClippedShape uid={uid} part="u_crown" d="M18 5h2v2h2V5h2v2h2V5h2v3H18z" fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering={cr} />
            <ClippedShape uid={uid} part="u_head" d="M16 8h11v4h3v11H15v-4h3v-2h-5v1H9v-3h2v-2h3v-3h2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering={cr}>
              <rect x="17" y="11" width="2" height="2" fill={detailColor} />
            </ClippedShape>
            {unifiedBase(p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case '+r':
        return (
          <g shapeRendering={cr}>
            <ClippedShape uid={uid} part="pr_horns" d="M12 7h3v5h-3zM30 7h3v5h-3z" fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering={cr} />
            <ClippedShape uid={uid} part="pr_top" d="M14 11h4v3h3v-3h3v3h3v-3h4v12H14z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering={cr}>
              <rect x="21" y="16" width="3" height="3" fill={detailColor} />
            </ClippedShape>
            {unifiedBase(p, { collarY: 23, skirtTopY: 26, topW: 14, botW: 20 })}
          </g>
        );
      case '+b':
        return (
          <g shapeRendering={cr}>
            <ClippedRect uid={uid} part="pb_fin" x={21} y={5} width={3} height={3} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering={cr} />
            <ClippedShape uid={uid} part="pb_wings" d="M11 14h4v7h-4zM30 14h4v7h-4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering={cr} />
            <ClippedShape uid={uid} part="pb_mitre" d="M17 9h11v14H17z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering={cr}>
              <rect x="19" y="15" width="7" height="2" fill={detailColor} />
            </ClippedShape>
            {unifiedBase(p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case 'l':
      case 's':
      case 'g':
      case 'j':
      case 't':
        return (
          <g shapeRendering={cr}>
            {type === 't' && <ClippedShape uid={uid} part="t_horn" d="M11 5h4v2h3v3h-4V8h-3z" fill={inner} stroke={st} sw={thinBorder(sw, 0.8)} join={join} cap={cap} shapeRendering={cr} />}
            {type === 'g' && <ClippedShape uid={uid} part="g_horns" d="M18 4h2v4h-2zM23 4h2v4h-2z" fill={fillRef} stroke={st} sw={thinBorder(sw, 0.8)} join={join} cap={cap} shapeRendering={cr} />}
            <ClippedShape uid={uid} part="eq_head" d="M15 8h11v4h3v11H16v-5h-5v-3h2v-4h2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering={cr}>
              <rect x="17" y="11" width="2" height="2" fill={detailColor} />
              {type === 's' && <rect x="20" y="14" width="6" height="2" fill={detailColor} />}
              {type === 'j' && <rect x="25" y="10" width="2" height="9" fill={detailColor} />}
            </ClippedShape>
            {unifiedBase(p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case 'h':
      case 'i':
      case 'v':
      case 'w':
      case 'x':
      case 'y':
      default:
        return (
          <g shapeRendering={cr}>
            <ClippedRect uid={uid} part="px_body" x={15} y={9} width={15} height={14} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering={cr}>
              <rect x="20" y="13" width="5" height="5" fill={detailColor} />
            </ClippedRect>
            {unifiedBase(p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
    }
  }

  switch (type) {
    /* -------------------- SCULPTED DUCK (Full Rubber Duck + Low Theme-Matched Cushion Base) -------------------- */
    case 'd':
      return renderSculptedDuck(p);

    /* -------------------- CENTAUR (KN: Royal Coronet + Left-Facing Knight) -------------------- */
    case 'u': {
      const head =
        'M15.4 23.4c.5-2.6 2.1-4.6 4.5-6.0-1.6 1.2-3.6 1.7-5.6 1.2-1.4-.3-2.2-1.0-2.0-2.0.3-1.2 1.6-2.8 3.5-4.4 1.8-1.6 3.2-3.0 4.4-4.2h4.8c4.4 1.6 6.8 6.4 5.8 15.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="u_coronet"
            d="M18.4 8.2l1.2-3.0 2.9 1.9 2.9-1.9 1.2 3.0z"
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.9)}
            join={join}
            cap={cap}
          />
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.4, botW: 18.8 })}
          <ClippedShape uid={uid} part="u_head" d={head} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.0 8.0c4.4 1.6 6.8 6.4 5.8 15.4h-5.0c.9-5.6.4-10.8-.8-15.4z" fill={sh} opacity="0.92" />
            <circle cx="16.8" cy="11.4" r="1.1" fill={detailColor} />
            <circle cx="13.5" cy="16.4" r="0.65" fill={st} />
            <path d="M26.2 10.6c2.0 2.0 2.8 5.2 2.4 9.6" stroke={detailColor} strokeWidth={cutoutSw} fill="none" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- DRAGON KING (+R: Horned Rook Bastion + Ferz Diamond) -------------------- */
    case '+r': {
      const bastion = 'M14.6 23.4l-1.2-9.6h3.2v2.2h3.4v-2.2h5.0v2.2h3.4v-2.2h3.2l-1.2 9.6z';
      const horns =
        'M14.8 13.8c-2.6-2.4-3.2-5.6-1.2-8.2 1.2 2.4 2.8 4.4 5.0 5.6zM30.2 13.8c2.6-2.4 3.2-5.6 1.2-8.2-1.2 2.4-2.8 4.4-5.0 5.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="pr_horns" d={horns} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.8, botW: 19.2 })}
          <ClippedShape uid={uid} part="pr_bastion" d={bastion} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.0 13.8h3.4v2.2h0v-2.2h3.2l-1.2 9.6h-5.4z" fill={sh} opacity="0.92" />
            <polygon points="22.5,16.4 25.0,19.0 22.5,21.6 20.0,19.0" fill={detailColor} opacity="0.9" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- DRAGON HORSE (+B: Winged Bishop Mitre + Wazir Bar) -------------------- */
    case '+b': {
      const wings =
        'M17.4 22.2l-5.6-4.2 1.6-3.8 4.4 3.0zM27.6 22.2l5.6-4.2-1.6-3.8-4.4 3.0z';
      const mitre = 'M22.5 8.0C17.4 11.2 16.4 16.8 18.0 23.4h9.0C28.6 16.8 27.6 11.2 22.5 8.0Z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="pb_fin" cx={22.5} cy={6.0} r={1.75} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          <ClippedShape uid={uid} part="pb_wings" d={wings} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="pb_mitre" d={mitre} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 8.0c3.0 4.0 3.8 9.2 2.6 15.4h1.9C28.6 16.8 27.6 11.2 22.5 8.0Z" fill={sh} opacity="0.92" />
            <path d="M24.8 11.4l-4.6 4.6" stroke={detailColor} strokeWidth={cutoutSw * 1.35} />
            <line x1="18.6" y1="19.8" x2="26.4" y2="19.8" stroke={detailColor} strokeWidth={cutoutSw * 1.1} />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- CAMEL ((3,1) Desert Leaper) -------------------- */
    case 'l': {
      const camelD =
        'M17.2 23.4c.4-3.2-.6-5.8-3.4-7.8-2.0-1.4-3.8-1.4-4.2-2.6-.3-1.1.8-2.5 2.8-2.9 1.8-.3 3.8.3 5.4 1.8 2.2-2.8 6.4-3.0 8.8 0 2.0 2.4 3.4 6.2 3.2 11.5z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.0, botW: 18.6 })}
          <ClippedShape uid={uid} part="l_body" d={camelD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.4 9.8c1.2.4 2.4 1.1 3.2 2.1 2.0 2.4 3.4 6.2 3.2 11.5h-4.6c.4-4.8-.2-9.4-1.8-13.6z" fill={sh} opacity="0.92" />
            <circle cx="13.8" cy="12.0" r="1.05" fill={detailColor} />
            <path d="M20.2 17.6c1.6-2.0 3.8-2.0 5.4 0" stroke={detailColor} strokeWidth={cutoutSw} fill="none" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- ZEBRA ((3,2) Striped Equine Leaper) -------------------- */
    case 's': {
      const zebraD =
        'M15.8 23.4c.5-2.8 2.0-4.8 4.4-6.2-1.8 1.2-4.0 1.6-6.0.8-1.4-.5-2.0-1.5-1.4-2.6.7-1.4 2.4-2.8 4.4-4.6 1.5-1.4 2.6-2.8 3.6-4.4 1.2 0 2.2.8 2.6 2.2 4.4 1.6 7.0 6.2 6.2 14.8z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.2, botW: 18.8 })}
          <ClippedShape uid={uid} part="s_body" d={zebraD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.2 8.8c3.8 1.6 6.2 6.0 5.4 14.6h-4.8c.8-5.4.4-10.2-.6-14.6z" fill={sh} opacity="0.9" />
            <circle cx="16.8" cy="11.8" r="1.05" fill={detailColor} />
            <circle cx="13.9" cy="15.8" r="0.65" fill={st} />
            <path d="M21.0 12.6l5.6-1.6M20.2 16.0l6.8-1.8M18.8 19.6l8.2-2.0" stroke={detailColor} strokeWidth={cutoutSw * 1.25} />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- GIRAFFE ((4,1) Long-Necked Leaper) -------------------- */
    case 'g': {
      const giraffeD =
        'M18.4 24.4c.2-4.4-.6-8.8-2.2-12.4-1.8.4-3.6.2-4.6-.6-.6-.6-.4-1.6.6-2.2 1.4-.8 3.4-1.2 5.4-1.0 1.2-1.0 2.8-1.2 4.0-.4 3.4 2.6 5.6 8.4 5.6 16.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="g_ossicones"
            d="M17.4 8.2V5.4M20.6 8.2V5.4"
            clipD="M16 4h6v5h-6z"
            fill="none"
            stroke={st}
            sw={thinBorder(sw, 1.05)}
            join={join}
            cap={cap}
          />
          <circle cx="17.4" cy="5.0" r="1.05" fill={fillRef} stroke={st} strokeWidth={thinBorder(sw, 0.85)} />
          <circle cx="20.6" cy="5.0" r="1.05" fill={fillRef} stroke={st} strokeWidth={thinBorder(sw, 0.85)} />
          {unifiedBase(p, { collarY: 24.4, skirtTopY: 26.8, topW: 12.2, botW: 18.4 })}
          <ClippedShape uid={uid} part="g_body" d={giraffeD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.2 8.2c3.0 2.6 5.0 8.2 5.0 16.2h-4.4c.2-5.6-.4-11.0-.6-16.2z" fill={sh} opacity="0.92" />
            <circle cx="15.8" cy="10.0" r="0.95" fill={detailColor} />
            <circle cx="21.0" cy="14.2" r="1.25" fill={detailColor} opacity="0.72" />
            <circle cx="23.4" cy="18.6" r="1.35" fill={detailColor} opacity="0.72" />
            <circle cx="20.4" cy="21.2" r="1.15" fill={detailColor} opacity="0.72" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- DABBABA ((2,0) Orthogonal Siege Pavilion) -------------------- */
    case 'h': {
      const turretD = 'M14.2 23.4l1.2-10.6h14.2l1.2 10.6z';
      const roofD = 'M13.2 12.8l3.0-4.4h12.6l3.0 4.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.8, botW: 19.0 })}
          <ClippedShape uid={uid} part="h_turret" d={turretD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.2 12.8h4.4l1.2 10.6h-4.8z" fill={sh} opacity="0.92" />
            <polygon points="22.5,14.8 25.0,18.0 22.5,21.2 20.0,18.0" fill={detailColor} />
          </ClippedShape>
          <ClippedShape uid={uid} part="h_roof" d={roofD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.2 8.4h4.6l3.0 4.4h-5.6z" fill={sh} opacity="0.92" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- ALIBABA (AD: Alfil + Dabbaba 8-Point Compass Spire) -------------------- */
    case 'i': {
      const spireD =
        'M17.4 23.4l.8-5.4-4.8-1.4 3.4-3.4-2.2-4.2 4.6.8 3.3-4.0 3.3 4.0 4.6-.8-2.2 4.2 3.4 3.4-4.8 1.4.8 5.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="i_spire" d={spireD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 5.8l3.3 4.0 4.6-.8-2.2 4.2 3.4 3.4-4.8 1.4.8 5.4h-5.1z" fill={sh} opacity="0.88" />
            <circle cx="22.5" cy="14.2" r="2.1" fill={detailColor} />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- BEDE (BD: Bishop Mitre + Dabbaba Bastion Arms) -------------------- */
    case 'v': {
      const wingButtresses =
        'M17.4 20.4l-5.6-4.2 1.6-3.6 4.8 3.4zM27.6 20.4l5.6-4.2-1.6-3.6-4.8 3.4z';
      const mitre = 'M22.5 7.4C17.8 10.6 16.8 16.2 18.0 23.4h9.0C28.2 16.2 27.2 10.6 22.5 7.4Z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="v_fin" cx={22.5} cy={5.6} r={1.65} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          <ClippedShape uid={uid} part="v_arms" d={wingButtresses} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M27.6 20.4l5.6-4.2-1.6-3.6-4.8 3.4z" fill={sh} opacity="0.55" />
          </ClippedShape>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="v_mitre" d={mitre} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.4c2.8 3.6 3.6 9.0 2.6 16.0h1.9C28.2 16.2 27.2 10.6 22.5 7.4Z" fill={sh} opacity="0.92" />
            <path d="M24.8 11.2l-4.6 4.6" stroke={detailColor} strokeWidth={cutoutSw * 1.3} />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- WAFFLE (WA: Wazir + Alfil Lattice Shield) -------------------- */
    case 'w': {
      const shieldD = 'M22.5 6.8l9.2 8.2-9.2 8.4-9.2-8.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="w_shield" d={shieldD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 6.8l9.2 8.2-9.2 8.4z" fill={sh} opacity="0.9" />
            <path
              d="M17.2 12.6h10.6M16.2 17.2h12.6M19.8 10.2v9.6M25.2 10.2v9.6"
              stroke={detailColor}
              strokeWidth={cutoutSw * 1.15}
            />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- NIGHTRIDER (NN: Dual-Crested Comet Knight) -------------------- */
    case 'j': {
      const nrHead =
        'M15.2 23.4c.5-2.6 2.2-4.6 4.6-6.0-1.6 1.2-3.6 1.6-5.6 1.0-1.4-.4-2.0-1.4-1.4-2.5.8-1.4 2.4-2.8 4.4-4.6 1.6-1.4 2.8-2.8 4.0-4.4l3.0 1.4c4.4 1.2 7.2 5.4 6.8 15.1z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.4, botW: 18.8 })}
          <ClippedShape uid={uid} part="j_head" d={nrHead} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.2 8.3c4.4 1.2 7.2 5.4 6.8 15.1h-4.8c.6-5.6 0-10.8-2.0-15.1z" fill={sh} opacity="0.92" />
            <circle cx="16.8" cy="11.4" r="1.1" fill={detailColor} />
            <circle cx="14.0" cy="16.2" r="0.65" fill={st} />
            <path d="M23.4 10.4c3.4 2.2 4.6 5.6 4.0 10.0M25.8 9.8c2.6 2.2 3.6 5.4 3.2 9.4" stroke={detailColor} strokeWidth={cutoutSw * 1.1} fill="none" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- UNICORN (BNN: Horned Pegasus + Bishop Collar) -------------------- */
    case 't': {
      const uniHead =
        'M15.6 23.4c.5-2.6 2.1-4.6 4.5-6.0-1.6 1.2-3.6 1.6-5.6 1.0-1.4-.4-2.0-1.4-1.4-2.5.8-1.4 2.4-2.8 4.4-4.6 1.4-1.2 2.4-2.4 3.4-3.6 4.8 1.2 8.2 5.6 7.8 15.7z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="t_horn"
            d="M19.4 10.6L11.6 4.2l9.8 4.4z"
            fill={inner}
            stroke={st}
            sw={thinBorder(sw, 0.9)}
            join={join}
            cap={cap}
          />
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 13.4, botW: 18.8 })}
          <ClippedShape uid={uid} part="t_head" d={uniHead} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.8 8.4c3.8 1.6 5.4 6.2 4.9 15.0h-4.5c.6-5.4 0-10.4-.4-15.0z" fill={sh} opacity="0.92" />
            <circle cx="17.0" cy="11.6" r="1.1" fill={detailColor} />
            <circle cx="14.2" cy="16.2" r="0.65" fill={st} />
            <path d="M22.2 16.4l3.8 3.6" stroke={detailColor} strokeWidth={cutoutSw * 1.15} />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- GRASSHOPPER (gQ: Hurdle-Leaping Crest) -------------------- */
    case 'x': {
      const bodyD =
        'M16.2 23.4c-.6-4.2.8-8.2 3.8-10.8 2.4-2.0 6.0-1.4 8.0 1.4 1.8 2.6 2.2 6.2 1.0 9.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="x_ant"
            d="M19.8 12.8c-1.8-3.0-4.2-5.2-6.8-6.4M22.8 11.8c.2-3.2 1.8-5.4 4.2-6.6"
            clipD="M10 4h20v12H10z"
            fill="none"
            stroke={st}
            sw={thinBorder(sw, 0.95)}
            join={join}
            cap={cap}
          />
          {unifiedBase(p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.8, botW: 18.6 })}
          <ClippedShape uid={uid} part="x_body" d={bodyD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.0 11.4c2.4.6 4.2 2.2 5.4 4.4 1.2 2.4 1.4 5.0.6 7.6h-5.0c.4-4.2 0-8.2-1.0-12.0z" fill={sh} opacity="0.9" />
            <path d="M19.0 21.0l5.4-5.6 2.6 6.0" stroke={detailColor} strokeWidth={cutoutSw * 1.2} fill="none" />
            <circle cx="19.2" cy="14.8" r="1.15" fill={detailColor} />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- BEROLINA PAWN (fmFfW: Diamond-Faceted Diagonal Pawn) -------------------- */
    case 'y':
    default: {
      const capD = 'M22.5 9.6l5.6 6.6-2.2 8.8h-6.8l-2.2-8.8z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {unifiedBase(p, { collarY: 25.0, skirtTopY: 27.4, topW: 10.6, botW: 16.8 })}
          <ClippedShape uid={uid} part="y_cap" d={capD} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 9.6l5.6 6.6-2.2 8.8h-3.4z" fill={sh} opacity="0.9" />
            <path d="M19.4 18.8l3.1-3.4 3.1 3.4" stroke={detailColor} strokeWidth={cutoutSw * 1.2} fill="none" />
          </ClippedShape>
        </g>
      );
    }
  }
}

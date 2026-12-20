import React from 'react';
import { PieceType } from '../../types/chess';
import {
  ClippedCircle,
  ClippedEllipse,
  ClippedRect,
  ClippedShape,
  PieceRenderProps,
  crescentPath,
  plinthRightShade,
  star5Path,
  themedFacetShadow,
  themedStroke,
} from './pieceTypes';
import { ThemedGroupAId } from './themedPiecesA';
import { renderSculptedDuck } from './duckPiece';

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

/**
 * Subtle restrained royal crescent / 5-pt star inlay for royal variants (z, f, m, a)
 * without mimicking the King's elevated finial silhouette.
 */
function subtleRoyalInlay(p: PieceRenderProps, cx: number, cy: number, r: number = 1.85): React.ReactNode {
  const { inner, kingFinial } = p;
  if (kingFinial === 'star') {
    return <path d={star5Path(cx, cy, r, r * 0.44)} fill={inner} opacity="0.92" />;
  }
  if (kingFinial === 'crescent_star') {
    return (
      <>
        <path d={crescentPath(cx, cy + r * 0.12, r, 0.82)} fill={inner} opacity="0.92" />
        <circle cx={cx} cy={cy - r * 0.25} r={r * 0.34} fill={inner} opacity="0.95" />
      </>
    );
  }
  return <path d={crescentPath(cx, cy, r, 0.82)} fill={inner} opacity="0.92" />;
}

/**
 * Theme-matched pedestal/collar base for each Group A Signature theme so every variant shares
 * exact base tiers, smooth contour craft, line weight, and clipped shading with its classical set.
 */
export function themedBaseA(
  set: ThemedGroupAId,
  p: PieceRenderProps,
  opts: { collarY: number; skirtTopY: number; topW: number; botW: number; accentNode?: React.ReactNode }
): React.ReactNode {
  const { uid, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const { collarY, skirtTopY, topW, accentNode } = opts;
  const xL = 22.5 - topW / 2;
  const xR = 22.5 + topW / 2;

  switch (set) {
    case 'modern': // Electric: sleek curved collar + concave swept skirt + streamlined beveled plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.2}
            ry={1.4}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.2 2.8-1.0 5.6-2.6 8.2h${topW + 5.2}c-1.6-2.6-2.4-5.4-2.6-8.2z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${topW / 2 - 1.1}c.2 2.8 1.0 5.6 2.6 8.2h-4.6c-.8-2.6-1.4-5.4-1.6-8.2z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_b1"
            d="M10.6 34.0h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 34.0, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="vb_b2" x={8.2} y={36.8} width={28.6} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.2, y: 36.8, w: 28.6, h: 3.4 })}
          </ClippedRect>
        </>
      );

    case 'wood': // Carved Wood: rounded torus collar + turned wooden pedestal + cushion plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.2}
            rx={topW / 2 + 1.0}
            ry={1.5}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.95)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.2 2.8-1.2 5.4-3.0 8.0h${topW + 6.0}c-1.8-2.6-2.8-5.2-3.0-8.0z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.2 ${skirtTopY}h${topW / 2 - 1.7}c.2 2.8 1.2 5.4 3.0 8.0h-4.6c-.8-2.6-1.3-5.2-1.7-8.0z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedEllipse uid={uid} part="vb_b1" cx={22.5} cy={34.9} rx={12.6} ry={1.85} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.95)} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.9, y: 33.05, w: 25.2, h: 3.7 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="vb_b2" x={9.0} y={36.5} width={27.0} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.5, w: 27.0, h: 3.8 })}
          </ClippedRect>
        </>
      );

    case 'minimal': // Hairline: Ionic abacus collar + fluted Doric shaft + clean architectural plinth
      return (
        <>
          <ClippedRect uid={uid} part="vb_collar" x={xL - 1.2} y={collarY} width={topW + 2.4} height={2.4} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL + 0.4} ${skirtTopY}h${topW - 0.8}l2.2 8.0H${xL - 1.8}z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.2 ${skirtTopY}h${(xR - 24.2 - 0.4).toFixed(1)}l2.2 8.0h-4.4c-.6-2.6-1.0-5.3-1.4-8.0z`} fill={sh} />
            <line x1="20.4" y1={skirtTopY + 1.2} x2="19.8" y2="32.4" stroke={inner} strokeWidth={cutoutSw * 0.85} opacity="0.6" />
            <line x1="22.5" y1={skirtTopY + 1.2} x2="22.5" y2="32.4" stroke={inner} strokeWidth={cutoutSw * 0.85} opacity="0.6" />
            <line x1="24.6" y1={skirtTopY + 1.2} x2="25.2" y2="32.4" stroke={inner} strokeWidth={cutoutSw * 0.85} opacity="0.6" />
            {accentNode}
          </ClippedShape>
          <ClippedRect uid={uid} part="vb_b1" x={11.0} y={33.6} width={23.0} height={2.8} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.0, y: 33.6, w: 23.0, h: 2.8 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="vb_b2" x={9.0} y={36.4} width={27.0} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.4, w: 27.0, h: 3.8 })}
          </ClippedRect>
        </>
      );

    case 'cyber': // Cyber: sleek curved aero-collar + curved fuselage skirt + chamfered hover plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.3}
            ry={1.4}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.2 2.8-1.0 5.4-2.4 8.0h${topW + 4.8}c-1.4-2.6-2.2-5.2-2.4-8.0z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.8 ${skirtTopY}h${(topW / 2 - 1.3).toFixed(1)}c.2 2.8 1.0 5.4 2.4 8.0h-4.4c-.7-2.5-1.3-5.2-1.6-8.0z`} fill={sh} />
            <path d={`M${xL - 0.8} ${(skirtTopY + 33.8) / 2}c4.2.7 9.2.7 13.6 0`} stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.82" />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_base"
            d="M9.8 33.8h25.4c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H10.2c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 33.8h5.2c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.8c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </>
      );

    case 'glass': // Prism: smooth optical ellipse collar + concave crystal skirt + rounded crystal plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.2}
            ry={1.4}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.92)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.3 2.8-1.2 5.4-2.6 8.2h${topW + 5.2}c-1.4-2.8-2.3-5.4-2.6-8.2z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M22.5 ${skirtTopY + 0.2}h${topW / 2}c.3 2.8 1.2 5.4 2.6 8.0h-${(topW / 2 + 2.6).toFixed(1)}z`} fill={sh} />
            <line x1="22.5" y1={skirtTopY + 0.4} x2="22.5" y2="33.8" stroke={sheen} strokeWidth="0.82" opacity="0.72" />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_base"
            d="M10.4 34.0h24.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H11.0c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.4 34.0h5.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.6c1.0-1.6 1.0-4.2 0-6.2z" fill={sh} />
          </ClippedShape>
        </>
      );

    case 'gothic': // Citadel: pointed collar + lancet-arch carved pedestal + buttressed plinth
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 1.0} ${collarY}h${topW + 2.0}l-1.4 2.2H${xL + 0.4}z`}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL + 0.4} ${skirtTopY}h${topW - 0.8}l2.2 8.2H${xL - 1.8}z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.2 ${skirtTopY}h${(xR - 24.2 - 0.4).toFixed(1)}l2.2 8.2h-4.6c-.5-2.6-1.0-5.4-1.4-8.2z`} fill={sh} />
            <path d="M20.4 33.2v-5.2c0-1.6 2.1-2.8 2.1-2.8s2.1 1.2 2.1 2.8v5.2" stroke={inner} strokeWidth={cutoutSw} fill="none" />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d="M10.8 33.8h23.4l1.4 3.2H9.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 33.8, w: 26.2, h: 3.2 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b2" d="M9.0 37.0h27.0l1.0 3.2H8.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.0, y: 37.0, w: 29.0, h: 3.2 })}
          </ClippedShape>
        </>
      );

    case 'metal': // Bulkhead: lathe-turned ellipse collar + concave titanium skirt + chamfered rounded plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.2}
            ry={1.45}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.2 2.8-1.0 5.4-2.4 8.0h${topW + 4.8}c-1.4-2.6-2.2-5.2-2.4-8.0z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${topW / 2 - 1.1}c.2 2.8 1.0 5.4 2.4 8.0h-4.4c-.7-2.5-1.3-5.1-1.6-8.0z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_b1"
            d="M10.6 33.8h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 33.8, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="vb_b2" x={8.4} y={36.6} width={28.2} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.6, w: 28.2, h: 3.6 })}
          </ClippedRect>
        </>
      );

    case 'ruby': // Ruby: Renaissance scalloped collar + concave gown + flared chalice foot
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 1.2} ${collarY + 1.0}c1.8-1.4 4.2-1.4 6.7-.6 2.5-.8 4.9-.8 6.7.6l-1.8 1.8H${xL + 0.6}z`}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.92)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL + 0.4} ${skirtTopY}c-.3 2.6-1.4 5.2-3.2 7.8h${topW + 5.6}c-1.8-2.6-2.9-5.2-3.2-7.8z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.0 ${skirtTopY}h${(xR - 24.0 - 0.4).toFixed(1)}c.3 2.6 1.4 5.2 3.2 7.8h-5.0c-.9-2.5-1.5-5.1-1.8-7.8z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_base"
            d="M11.4 34.0h22.2c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H9.0c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 34.0h4.8c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-5.4c.6-1.8.4-4.0-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </>
      );
  }
}

export function renderThemedVariantA(type: PieceType, p: PieceRenderProps): React.ReactNode {
  const set = p.set as ThemedGroupAId;
  const { uid, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  switch (type) {
    /* -------------------- ELEPHANT (Left-Facing, Sleek Theme-Tailored Bust) -------------------- */
    case 'e': {
      const tuskFill = isWhite ? '#ffffff' : '#f1f5f9';
      const howdah =
        set === 'minimal'
          ? 'M18.6 9.4l3.9-3.2 3.9 3.2z'
          : set === 'gothic'
          ? 'M19.2 9.4l1.6-3.8 1.7 1.6 1.7-1.6 1.6 3.8z'
          : set === 'glass'
          ? 'M18.8 9.5c1.2-2.6 2.2-3.4 3.7-3.4s2.5.8 3.7 3.4z'
          : 'M18.6 9.5c1.0-2.2 1.8-3.0 3.9-3.0s2.9.8 3.9 3.0z';

      const smoothHead =
        'M18.0 9.5C21.5 8.5 25.8 9.0 28.6 11.0C30.8 13.2 31.4 18.2 29.6 23.2H16.4C16.2 21.4 15.6 19.8 14.6 18.8C12.2 20.4 8.6 19.8 7.8 17.0C7.4 15.2 8.5 13.8 10.0 13.8C11.1 13.8 11.7 14.7 11.2 15.7C10.8 16.6 12.6 16.4 13.8 14.0C14.8 11.8 16.2 10.2 18.0 9.5Z';
      const smoothEar =
        'M22.4 12.4c3.0-2.0 7.4-1.4 9.6 1.2 1.4 1.7 1.2 5.0-.8 6.8-2.0 1.8-5.0 1.8-7.2 0-.8-.7-1.4-1.8-1.6-3.2';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="e_howdah" d={howdah} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} join={join} cap={cap}>
            {(set === 'cyber' || set === 'modern') && <circle cx="22.5" cy="7.8" r="0.9" fill={inner} />}
          </ClippedShape>
          {themedBaseA(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.2, botW: 18.0 })}
          <ClippedShape uid={uid} part="e_head" d={smoothHead} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path
              d="M23.8 9.0C25.8 9.4 27.4 10.1 28.6 11.0C30.8 13.2 31.4 18.2 29.6 23.2H24.6C25.6 18.2 25.2 13.2 23.8 9.0Z"
              fill={sh}
            />
            <circle cx="17.2" cy="13.8" r="1.2" fill={inner} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="e_ear"
            d={`${smoothEar}z`}
            clipD={`${smoothEar}z`}
            strokeD={smoothEar}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.96)}
            join={join}
            cap={cap}
          >
            <path
              d="M26.8 12.0c1.8-.4 3.6.4 4.8 1.6 1.4 1.7 1.2 5.0-.8 6.8-1.4 1.2-3.4 1.6-5.2 1.0 1.8-3.0 2.0-6.5.8-9.4z"
              fill={sh}
            />
            {set === 'glass' && <path d="M23.8 13.4c2.4-.6 4.8.2 6.0 1.8" stroke={sheen} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.8" />}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="e_tusk"
            d="M15.8 19.2c-1.5 1.6-3.6 2.2-6.2 1.9 1.9 1.5 4.4 1.5 6.8.1z"
            fill={tuskFill}
            stroke={st}
            sw={thinBorder(sw, 0.8)}
            join={join}
            cap={cap}
          />
        </g>
      );
    }

    /* -------------------- FERZ (Centered Counselor + Subtle Royal Motif) -------------------- */
    case 'f': {
      const diadem =
        set === 'minimal'
          ? 'M16.2 23.0l1.2-9.2 5.1-4.4 5.1 4.4 1.2 9.2z'
          : 'M15.4 23.2c-1.8-4.4-.2-9.6 7.1-13.2 7.3 3.6 8.9 8.8 7.1 13.2z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {set === 'minimal' ? (
            <ClippedShape uid={uid} part="f_fin" d="M20.2 9.4l2.3-3.4 2.3 3.4z" fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          ) : (
            <ClippedCircle uid={uid} part="f_fin" cx={22.5} cy={6.8} r={1.85} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          )}
          {themedBaseA(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.2, botW: 18.2 })}
          <ClippedShape uid={uid} part="f_crown" d={diadem} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 10.0c5.8 3.0 7.8 7.6 6.6 13.2h-4.4c1.2-4.6.8-9.0-2.2-13.2z" fill={sh} />
            <path d="M19.4 18.6c1.9-1.4 4.3-1.4 6.2 0" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
            {subtleRoyalInlay(p, 22.5, 14.7, 1.85)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- CHANCELLOR (Rook + Left-Facing Knight) -------------------- */
    case 'c': {
      const turret =
        set === 'modern'
          ? 'M12.0 19.6c1.2-.4 2.4-.4 3.4 0 .6 1.6 1.6 2.2 3.4 2.2s2.4-.6 3.7-2.0c1.3 1.4 1.9 2.0 3.7 2.0s2.8-.6 3.4-2.2c1.0-.4 2.2-.4 3.4 0l-1.2 4.2H13.2z'
          : set === 'cyber'
          ? 'M11.6 20.6c1.0-1.2 2.6-1.8 4.4-1.6v2.2h13.0v-2.2c1.8-.2 3.4.4 4.4 1.6l-1.0 3.2H12.6z'
          : 'M12.2 19.6h3.8v2.1h3.6v-2.1h5.8v2.1h3.6v-2.1h3.8v4.2H12.2z';

      const knightHead =
        'M20.4 7.7l-1.2-2.6 2.8 1.9 2.1-1.8.8 2.6c5.3 1.6 7.6 6.3 6.6 11.8H15.6c.6-2.4 2.2-4.4 4.7-5.9c-1.5 1.3-3.4 2.0-5.6 2.0-1.6 0-3.1-.5-3.8-1.5-.5-.8-.2-1.8.8-2.6 1.7-1.4 3.4-2.6 5.1-3.3 1.1-.4 2.3-.6 3.6-.6z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {themedBaseA(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 14.6, botW: 19.2 })}
          <ClippedShape uid={uid} part="c_turret" d={turret} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="c_head" d={knightHead} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.9 7.8c4.8 1.6 7.0 6.0 6.2 11.8h-5.4c1.2-4.8.4-9.0-.8-11.8z" fill={sh} />
            <circle cx="16.6" cy="11.2" r="1.15" fill={inner} />
            <circle cx="12.2" cy="13.6" r="0.72" fill={st} />
            <path d="M26.2 10.0c2.2 1.8 3.2 4.6 2.8 8.2" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- ARCHBISHOP (Centered Mitre + Winged Crests + Subtle Royal Motif) -------------------- */
    case 'a': {
      const wings = 'M17.6 22.8c-3.2-2.0-5.0-5.4-3.6-9.4l3.6 3.0zM27.4 22.8c3.2-2.0 5.0-5.4 3.6-9.4l-3.6 3.0z';
      const mitre =
        set === 'minimal'
          ? 'M22.5 7.8L16.6 15.6l1.4 7.4h9.0l1.4-7.4Z'
          : 'M22.5 7.6C17.0 10.8 15.8 16.6 17.6 22.8h9.8C29.2 16.6 28.0 10.8 22.5 7.6Z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="a_fin" cx={22.5} cy={5.5} r={1.8} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          <ClippedShape uid={uid} part="a_wings" d={wings} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          {themedBaseA(set, p, { collarY: 23.2, skirtTopY: 25.6, topW: 12.2, botW: 18.4 })}
          <ClippedShape uid={uid} part="a_mitre" d={mitre} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.6c3.4 4.2 4.2 9.4 2.6 15.2h2.3C29.2 16.6 28.0 10.8 22.5 7.6Z" fill={sh} />
            <path d="M25.0 11.2l-4.6 4.6" stroke={inner} strokeWidth={cutoutSw * 1.45} />
            {subtleRoyalInlay(p, 22.5, 19.6, 1.45)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- AMAZON (Centered Queen Coronet + Subtle Royal Chest Crest) -------------------- */
    case 'z': {
      const coronet =
        set === 'modern' || set === 'glass' || set === 'cyber' || set === 'metal'
          ? 'M10.8 12.4c1.4 3.4 2.8 6.8 4.4 10.2h14.6c1.6-3.4 3.0-6.8 4.4-10.2-1.8 1.8-3.4 3.6-5.0 5.6-.6-2.8-1.2-5.6-2.0-8.2-1.2 2.4-2.4 4.8-3.4 7.0-.4-2.8-.8-5.4-1.3-8.0-.5 2.6-.9 5.2-1.3 8.0-1.0-2.2-2.2-4.6-3.4-7.0-.8 2.6-1.4 5.4-2.0 8.2-1.6-2.0-3.2-3.8-5.0-5.6z'
          : set === 'ruby'
          ? 'M10.6 13.0l4.4 10.2h15.0l4.4-10.2-5.0 5.8-1.8-8.8-3.2 7.8-1.9-9.4-1.9 9.4-3.2-7.8-1.8 8.8z'
          : 'M11.0 12.6l4.2 10.0h14.6l4.2-10.0-5.2 5.8-1.6-8.4-4.7 6.8-4.7-6.8-1.6 8.4z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="z_crown" d={coronet} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path
              d="M26.2 11.8c.7 2.0 1.5 4.2 2.4 6.4 1.4-1.3 3.0-2.8 4.8-4.4-1.4 3.4-2.7 6.8-4.0 10.0h-4.8c.9-3.8 1.4-7.8 1.6-12.0z"
              fill={sh}
            />
          </ClippedShape>
          <ClippedCircle uid={uid} part="z_orb1" cx={10.4} cy={11.2} r={1.4} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb2" cx={16.6} cy={8.6} r={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb3" cx={22.5} cy={7.0} r={1.65} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb4" cx={28.4} cy={8.6} r={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb5" cx={34.6} cy={11.2} r={1.4} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          {themedBaseA(set, p, {
            collarY: 23.0,
            skirtTopY: 25.4,
            topW: 14.6,
            botW: 20.2,
            accentNode: subtleRoyalInlay(p, 22.5, 29.6, 2.05),
          })}
        </g>
      );
    }

    /* -------------------- CANNON (Centered Upright Mortar) -------------------- */
    case 'o': {
      const barrel =
        set === 'modern' || set === 'cyber' || set === 'metal' || set === 'glass'
          ? 'M17.8 11.8h9.4c.4 3.8 1.0 7.6 1.6 11.4H16.2c.6-3.8 1.2-7.6 1.6-11.4z'
          : 'M17.8 11.9h9.4l1.4 11.2H16.4z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="o_top"
            d="M15.6 9.0h13.8c.8 0 1.4.65 1.4 1.45s-.6 1.45-1.4 1.45H15.6c-.8 0-1.4-.65-1.4-1.45s.6-1.45 1.4-1.45z"
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          {themedBaseA(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="o_body" d={barrel} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.8 11.9h3.4c.4 3.8 1.0 7.6 1.6 11.3h-4.4c-.2-3.7-.4-7.5-.6-11.3z" fill={sh} />
            <line x1="17.2" y1="16.2" x2="27.8" y2="16.2" stroke={inner} strokeWidth={cutoutSw} opacity="0.82" />
            <line x1="16.8" y1="19.8" x2="28.2" y2="19.8" stroke={inner} strokeWidth={cutoutSw} opacity="0.82" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- GUARD / MANN (Centered Plumed Guard Helm + Subtle Royal Motif) -------------------- */
    case 'm': {
      const helm = 'M15.2 22.8c0-6.8 2.8-12.2 7.3-12.2s7.3 5.4 7.3 12.2H15.2z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="m_fin"
            d="M20.6 10.6c0-2.8.8-4.6 1.9-4.6s1.9 1.8 1.9 4.6z"
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.9)}
            join={join}
            cap={cap}
          />
          {themedBaseA(set, p, { collarY: 23.2, skirtTopY: 25.6, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="m_head" d={helm} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 10.6c4.5 0 7.3 5.4 7.3 12.2h-4.4c1.0-4.2.8-8.8-2.9-12.2z" fill={sh} />
            <path d="M16.8 18.0c3.6 1.4 7.8 1.4 11.4 0" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
            {subtleRoyalInlay(p, 22.5, 14.8, 1.6)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- DUCK (Unified Rubber Duck + Low Theme-Matched Cushion Base) -------------------- */
    case 'd':
    default:
      return renderSculptedDuck(p);
  }
}


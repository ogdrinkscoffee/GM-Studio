import React from 'react';
import { PieceType } from '../../types/chess';
import {
  ClippedCircle,
  ClippedEllipse,
  ClippedShape,
  PieceRenderProps,
  crescentPath,
  neoTokens,
  plinthRightShade,
  star5Path,
  tournamentTokens,
} from './pieceTypes';
import { renderSculptedDuck } from './duckPiece';

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

function subtleClassicRoyalInlay(p: PieceRenderProps, cx: number, cy: number, r: number = 1.85): React.ReactNode {
  const fill = p.isWhite ? p.stroke : p.inner;
  if (p.kingFinial === 'star') {
    return <path d={star5Path(cx, cy, r, r * 0.44)} fill={fill} opacity="0.92" />;
  }
  if (p.kingFinial === 'crescent_star') {
    return (
      <>
        <path d={crescentPath(cx, cy + r * 0.12, r, 0.82)} fill={fill} opacity="0.92" />
        <circle cx={cx} cy={cy - r * 0.25} r={r * 0.34} fill={fill} opacity="0.95" />
      </>
    );
  }
  return <path d={crescentPath(cx, cy, r, 0.82)} fill={fill} opacity="0.92" />;
}

export type ClassicAndNeoSetId =
  | 'basic'
  | 'basic_neo'
  | 'neo'
  | 'basic_cburnett'
  | 'basic_merida'
  | 'basic_cases';

export function isClassicOrNeoSet(set: string): set is ClassicAndNeoSetId {
  return (
    set === 'basic' ||
    set === 'basic_neo' ||
    set === 'neo' ||
    set === 'basic_cburnett' ||
    set === 'basic_merida' ||
    set === 'basic_cases'
  );
}

/**
 * Shared style-accurate pedestal/plinth helper for Classic sets so every variant matches its theme's base & collar grammar.
 */
export function classicBaseAndCollar(
  set: ClassicAndNeoSetId,
  p: PieceRenderProps,
  opts: { collarY: number; skirtTopY: number; skirtTopW: number; skirtBotW: number; accentNode?: React.ReactNode }
): React.ReactNode {
  const { uid, fillRef, stroke, sw, isWhite, join, cap } = p;
  const { collarY, skirtTopY, skirtTopW, skirtBotW, accentNode } = opts;
  const xL = 22.5 - skirtTopW / 2;
  const xR = 22.5 + skirtTopW / 2;
  const bL = 22.5 - skirtBotW / 2;
  const bR = 22.5 + skirtBotW / 2;
  const shBasic = isWhite ? 'rgba(110, 118, 134, 0.14)' : 'rgba(8, 10, 16, 0.28)';
  const shWarm = isWhite ? 'rgba(120, 110, 88, 0.14)' : 'rgba(8, 10, 16, 0.28)';

  switch (set) {
    case 'basic': // Alpha: flat collar band + trapezoidal skirt + crisp double-stepped plinth
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 0.6} ${collarY}h${skirtTopW + 1.2}l.8 2.2H${xL - 1.4}z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL - 0.8} ${skirtTopY}h${skirtTopW + 1.6}L${bR} 34.4H${bL}z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.2 ${skirtTopY}h${(xR - 24.2 + 0.8).toFixed(1)}L${bR} 34.4h-4.6c-.8-2.6-1.2-5.4-1.4-8.4z`} fill={shBasic} />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_b1"
            d={`M${bL - 1.8} 34.4h${skirtBotW + 3.6}l1.0 2.6H${bL - 2.8}z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: bL - 2.8, y: 34.4, w: skirtBotW + 5.6, h: 2.6 })}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_b2"
            d={`M${bL - 2.8} 37.0h${skirtBotW + 5.6}l.6 3.2H${bL - 3.4}z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: bL - 3.4, y: 37.0, w: skirtBotW + 6.8, h: 3.2 })}
          </ClippedShape>
        </>
      );

    case 'basic_cburnett': // Cburnett: sweeping curved double-arc base & rounded torus collar
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 1.0} ${collarY}h${skirtTopW + 2.0}c1.1.4 1.1 2.0 0 2.4H${xL - 1.0}c-1.1-.4-1.1-2.0 0-2.4z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c0 2.8-1.1 5.0-3.2 6.4h${skirtTopW + 6.4}c-2.1-1.4-3.2-3.6-3.2-6.4z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.4 ${skirtTopY}h${(xR - 24.4).toFixed(1)}c0 2.8 1.1 5.0 3.2 6.4h-5.0c-.8-2.0-1.4-4.2-1.6-6.4z`} fill={shWarm} />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_base"
            d="M9.6 36.8c3.4-.9 9.5.5 12.9-1.8 3.4 2.3 9.5.9 12.9 1.8l-1.4 3.0c-3.4-1.0-8.2-.4-11.5-2.0-3.3 1.6-8.1 1.0-11.5 2.0z"
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 9.6, y: 35.0, w: 25.8, h: 4.8 })}
          </ClippedShape>
        </>
      );

    case 'basic_merida': // Merida: rounded Marroquin collar + flaring waist + wide stepped plinth
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 0.8} ${collarY}h${skirtTopW + 1.6}c1.0 0 1.2 2.0 0 2.4H${xL - 0.8}c-1.2-.4-1.0-2.4 0-2.4z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL + 0.4} ${skirtTopY}h${skirtTopW - 0.8}c.4 3.0 1.8 5.6 3.8 7.6H${xL - 3.4}c2.0-2.0 3.4-4.6 3.8-7.6z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.4 ${skirtTopY}h${(xR - 24.4 - 0.4).toFixed(1)}c.4 3.0 1.8 5.6 3.8 7.6h-5.0c-.9-2.4-1.4-5.0-1.6-7.6z`} fill={shWarm} />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d="M11.2 33.8h22.6l1.4 2.8H9.8z" fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.8, y: 33.8, w: 25.4, h: 2.8 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b2" d="M9.6 36.6h25.8l.8 3.6H8.8z" fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.6, w: 27.4, h: 3.6 })}
          </ClippedShape>
        </>
      );

    case 'basic_cases': // Cases: beveled saucer collar + sturdy concave pedestal + solid woodcut plinth
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 1.2} ${collarY + 1.2}c0-.85 2.8-1.35 ${skirtTopW / 2 + 1.2}-1.35s${skirtTopW / 2 + 1.2}.5 ${skirtTopW / 2 + 1.2} 1.35-2.8 1.35-${skirtTopW / 2 + 1.2} 1.35-${skirtTopW / 2 + 1.2}-.5-${skirtTopW / 2 + 1.2}-1.35z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY + 0.2}c-.3 2.6-1.3 5.2-3.2 7.8h${skirtTopW + 6.4}c-1.9-2.6-2.9-5.2-3.2-7.8z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M24.4 ${skirtTopY + 0.2}h${(xR - 24.4).toFixed(1)}c.3 2.6 1.3 5.2 3.2 7.8h-5.0c-.9-2.5-1.5-5.1-1.6-7.8z`} fill={shWarm} />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d="M11.0 34.2h23.0l1.2 2.6H9.8z" fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.8, y: 34.2, w: 25.4, h: 2.6 })}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b2" d="M9.6 36.8h25.8l.6 3.4H9.0z" fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.8, w: 27.0, h: 3.4 })}
          </ClippedShape>
        </>
      );

    case 'basic_neo': {
      const { celShadow } = neoTokens(isWhite);
      const plinth = 'M9.4 40.3V37.4c0-2.0 1.4-3.4 3.6-3.4h19.0c2.2 0 3.6 1.4 3.6 3.4v2.9z';
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.2}
            rx={skirtTopW / 2 + 1.2}
            ry={1.45}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}h${skirtTopW}l${(skirtBotW - skirtTopW) / 2 + 1.2} 8.4H${bL - 1.2}z`}
            fill={fillRef}
            stroke={stroke}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M25.4 ${skirtTopY}h${xR - 25.4}l${(skirtBotW - skirtTopW) / 2 + 1.2} 8.4h-4.8c-.8-2.6-1.1-5.4-1.4-8.4z`} fill={celShadow} opacity="0.9" />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_base" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.8 34.0h4.2c2.2 0 3.6 1.4 3.6 3.4v2.9h-6.0c0-2.5-.4-4.7-1.8-6.3z" fill={celShadow} opacity="0.92" />
          </ClippedShape>
        </>
      );
    }

    case 'neo': {
      const { shadowSide, deepShadow } = tournamentTokens(isWhite);
      const collar = `M${xL - 0.6} ${collarY}h${skirtTopW + 1.2}c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3H${xL - 0.6}c-1.1 0-1.8-.58-1.8-1.3s.7-1.3 1.8-1.3z`;
      const skirt = `M${xL} ${skirtTopY}c0 2.6-1.2 5.0-3.6 7.4h${skirtTopW + 7.2}c-2.4-2.4-3.6-4.8-3.6-7.4z`;
      const upperRing = 'M11.2 34.0h22.6c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5H11.2c-1.4 0-2.2-.72-2.2-1.5s.8-1.5 2.2-1.5z';
      const plinth = 'M7.2 40.4v-1.8c0-1.0.9-1.6 2.2-1.6h26.2c1.3 0 2.2.6 2.2 1.6v1.8z';
      return (
        <>
          <ClippedShape uid={uid} part="vb_collar" d={collar} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.94)} join={join} cap={cap}>
            <path d={`M24.2 ${collarY}h${xR - 24.2 + 0.6}c1.1 0 1.8.58 1.8 1.3s-.7 1.3-1.8 1.3h-3.2c.4-.8.4-1.7-.8-2.6z`} fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_skirt" d={skirt} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d={`M25.4 ${skirtTopY}h${xR - 25.4}c0 2.6 1.2 5.0 3.6 7.4h-5.0c-.8-2.4-1.2-4.8-1.4-7.4z`} fill={shadowSide} />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d={upperRing} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.95)} join={join} cap={cap}>
            <path d="M27.8 34.0h6.0c1.4 0 2.2.72 2.2 1.5s-.8 1.5-2.2 1.5h-4.6c-.3-1.1-.7-2.1-1.4-3.0z" fill={shadowSide} />
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b2" d={plinth} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M28.4 37.0h7.2c1.3 0 2.2.6 2.2 1.6v1.8h-6.8c-.5-1.3-1.4-2.5-2.6-3.4z" fill={deepShadow} />
          </ClippedShape>
        </>
      );
    }
  }
}

export function renderClassicAndNeoVariant(type: PieceType, p: PieceRenderProps): React.ReactNode {
  const set = p.set as ClassicAndNeoSetId;
  const { uid, fillRef, stroke, inner, sw, cutoutSw, isWhite, join, cap } = p;
  const sh =
    set === 'neo'
      ? tournamentTokens(isWhite).shadowSide
      : set === 'basic_neo'
      ? neoTokens(isWhite).celShadow
      : isWhite
      ? set === 'basic'
        ? 'rgba(110, 118, 134, 0.14)'
        : 'rgba(120, 110, 88, 0.14)'
      : 'rgba(8, 10, 16, 0.28)';

  switch (type) {
    /* -------------------- ELEPHANT (Left-Facing Upright Bust) -------------------- */
    case 'e': {
      const howdah =
        set === 'basic'
          ? 'M18.4 9.6l1.4-3.0h5.4l1.4 3.0z'
          : set === 'basic_cburnett'
          ? 'M18.8 9.6c0-2.0 1.4-3.2 3.7-3.2s3.7 1.2 3.7 3.2z'
          : set === 'basic_merida'
          ? 'M18.2 9.6l1.6-3.4h5.4l1.6 3.4z'
          : 'M18.6 9.5l1.5-3.1h4.8l1.5 3.1z';

      const head =
        set === 'basic'
          ? 'M18.0 9.6C21.8 8.6 26.2 9.2 28.8 11.4C30.8 13.6 31.2 18.2 29.6 23.4H16.6C16.2 21.4 15.4 19.6 14.2 18.6C11.8 20.4 8.2 19.6 7.6 16.8C7.2 14.8 8.6 13.4 10.2 13.6C11.3 13.7 11.7 14.7 11.2 15.6C10.8 16.4 12.6 16.2 13.8 13.8C14.8 11.6 16.2 10.2 18.0 9.6Z'
          : set === 'basic_cburnett'
          ? 'M18.2 9.6c3.8-1.0 8.2-.2 10.6 2.0 2.2 2.2 2.4 6.8.8 11.4H16.6c-.4-1.8-1.2-3.4-2.2-4.4-2.6 1.8-6.4 1.2-7.2-1.8-.4-1.8.8-3.4 2.4-3.2 1.2.1 1.6 1.2 1.0 2.0-.6.8 1.6.8 2.8-1.6 1.0-2.2 2.6-3.8 4.8-4.4z'
          : set === 'basic_cases'
          ? 'M17.8 9.5c4.0-1.0 8.6-.4 11.2 1.8 2.0 2.2 2.4 7.0.8 11.8H16.2c-.3-1.8-1.0-3.4-2.0-4.4-2.4 1.6-6.0 1.2-6.8-1.6-.4-1.8.8-3.4 2.4-3.3 1.1.1 1.6 1.1 1.1 2.0-.5.8 1.4.8 2.6-1.6 1.0-2.2 2.4-3.9 4.3-4.7z'
          : 'M18.0 9.5C21.5 8.5 25.8 9.0 28.6 11.0C30.8 13.2 31.4 18.2 29.6 23.2H16.4C16.2 21.4 15.6 19.8 14.6 18.8C12.2 20.4 8.6 19.8 7.8 17.0C7.4 15.2 8.5 13.8 10.0 13.8C11.1 13.8 11.7 14.7 11.2 15.7C10.8 16.6 12.6 16.4 13.8 14.0C14.8 11.8 16.2 10.2 18.0 9.5Z';

      const ear =
        set === 'basic'
          ? 'M22.8 12.2c2.8-1.6 6.8-1.0 8.8 1.4 1.2 1.6 1.0 4.6-.8 6.4-1.8 1.6-4.6 1.6-6.6 0-.8-.7-1.2-1.8-1.4-3.0'
          : set === 'basic_cburnett'
          ? 'M22.2 12.6c3.2-2.0 7.8-1.2 9.8 1.6 1.2 1.8.8 5.0-1.2 6.6-2.0 1.6-5.2 1.4-7.2-.4-.8-.8-1.2-1.8-1.4-3.2'
          : 'M22.4 12.4c3.0-2.0 7.4-1.4 9.6 1.2 1.4 1.7 1.2 5.0-.8 6.8-2.0 1.8-5.0 1.8-7.2 0-.8-.7-1.4-1.8-1.6-3.2';

      const tuskColor = isWhite ? '#ffffff' : '#f3ece0';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="e_howdah" d={howdah} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.92)} join={join} cap={cap} />
          {classicBaseAndCollar(set, p, { collarY: 23.6, skirtTopY: 26.0, skirtTopW: 12.8, skirtBotW: 18.8 })}
          <ClippedShape uid={uid} part="e_head" d={head} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path
              d="M23.8 9.0C25.8 9.4 27.4 10.1 28.6 11.0C30.8 13.2 31.4 18.2 29.6 23.2H24.6C25.6 18.2 25.2 13.2 23.8 9.0Z"
              fill={sh}
              opacity="0.9"
            />
            <ellipse cx="17.2" cy="13.8" rx="1.25" ry="0.88" transform="rotate(-10 17.2 13.8)" fill={isWhite ? stroke : inner} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="e_ear"
            d={`${ear}z`}
            clipD={`${ear}z`}
            strokeD={ear}
            fill={fillRef}
            stroke={stroke}
            sw={thinBorder(sw, 0.96)}
            join={join}
            cap={cap}
          >
            <path
              d="M26.8 11.5c2.2.3 4.0 1.1 5.2 2.1 1.4 1.7 1.2 5.0-.8 6.8-1.4 1.2-3.4 1.6-5.2 1.0 1.8-3.0 2.0-6.5.8-9.9z"
              fill={sh}
              opacity="0.92"
            />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="e_tusk"
            d="M15.8 19.2c-1.5 1.6-3.6 2.2-6.2 1.9 1.9 1.5 4.4 1.5 6.8.1z"
            fill={tuskColor}
            stroke={stroke}
            sw={thinBorder(sw, 0.8)}
            join={join}
            cap={cap}
          />
        </g>
      );
    }

    /* -------------------- FERZ (Centered Counselor Diadem) -------------------- */
    case 'f': {
      const crownPath =
        set === 'basic'
          ? 'M15.4 22.8L16.4 13.2l6.1-3.8 6.1 3.8 1.0 9.6z'
          : set === 'basic_cburnett'
          ? 'M14.8 22.8c-1.8-4.2 0-9.2 7.7-12.4 7.7 3.2 9.5 8.2 7.7 12.4z'
          : set === 'basic_merida'
          ? 'M15.2 22.8c-1.4-4.8.4-10.0 7.3-13.2 6.9 3.2 8.7 8.4 7.3 13.2z'
          : set === 'basic_cases'
          ? 'M15.0 23.0c-1.6-4.4.2-9.6 7.5-12.8 7.3 3.2 9.1 8.4 7.5 12.8z'
          : 'M15.4 22.6c-1.8-4.4-.2-9.6 7.1-12.4 7.3 2.8 8.9 8.0 7.1 12.4z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {set === 'basic_merida' || set === 'neo' ? (
            <ClippedShape uid={uid} part="f_fin" d="M22.5 5.4l2.1 2.6-2.1 2.0-2.1-2.0z" fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.92)} join={join} cap={cap} />
          ) : (
            <ClippedCircle uid={uid} part="f_fin" cx={22.5} cy={6.8} r={1.85} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.92)} join={join} cap={cap} />
          )}
          {classicBaseAndCollar(set, p, { collarY: 23.4, skirtTopY: 25.8, skirtTopW: 12.4, skirtBotW: 18.4 })}
          <ClippedShape uid={uid} part="f_crown" d={crownPath} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 10.2c7.3 2.8 8.9 8.0 7.1 12.4h-4.4c1.6-3.8 1.4-7.8-2.7-12.4z" fill={sh} opacity="0.92" />
            <path d="M19.4 18.6c1.9-1.4 4.3-1.4 6.2 0" stroke={isWhite ? stroke : inner} strokeWidth={cutoutSw * 1.15} fill="none" />
            {subtleClassicRoyalInlay(p, 22.5, 14.7, 1.8)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- CHANCELLOR (Rook + Left-Facing Knight) -------------------- */
    case 'c': {
      const head =
        set === 'basic_cburnett'
          ? 'M20.4 7.8l-1.0-2.6 2.6 1.9 2.1-1.9.8 2.6c5.4 1.6 8.2 6.0 7.2 11.8H15.8c.6-2.4 2.4-4.2 4.8-5.6-1.6 1.4-3.6 2.0-5.8 1.8-1.4-.1-2.2-.6-2.4-1.4 0-.4.2-.7.6-.8-1.4.1-2.6-.4-2.7-1.4-.1-1.1 1.0-2.5 2.7-4.0 1.6-1.6 2.9-3.1 4.1-4.5 1.0-1.1 2.0-1.7 3.3-2.1z'
          : set === 'basic_merida'
          ? 'M20.8 7.8l-1.5-2.8 2.8 2.0 2.4-2.0.7 2.8c5.2 1.6 7.4 6.2 6.4 11.8H15.6c.6-2.4 2.2-4.4 4.7-5.9-1.5 1.4-3.5 2.0-5.8 1.8-1.4-.1-2.2-.6-2.4-1.4 0-.4.2-.7.6-.8-1.3.1-2.5-.4-2.6-1.4-.1-1.1 1.0-2.5 2.6-4.0 1.6-1.6 2.9-3.1 4.1-4.5 1.0-1.1 2.4-1.8 4.0-2.0z'
          : 'M20.4 7.7l-1.2-2.6 2.8 1.9 2.1-1.8.8 2.6c5.3 1.6 7.6 6.3 6.6 11.8H15.6c.6-2.4 2.2-4.4 4.7-5.9-1.5 1.4-3.5 2.0-5.8 1.8-1.4-.1-2.2-.6-2.4-1.4 0-.4.2-.7.6-.8-1.3.1-2.5-.4-2.6-1.4-.1-1.1 1.0-2.5 2.6-4.0 1.6-1.6 2.9-3.1 4.1-4.5 1.0-1.1 2.2-1.8 3.6-2.1z';

      const turret =
        set === 'basic'
          ? 'M12.2 19.6h3.8v2.2h3.6v-2.2h5.8v2.2h3.6v-2.2h3.8v4.2H12.2z'
          : set === 'basic_cburnett'
          ? 'M12.0 19.6h3.8v2.1h3.6v-2.1h6.2v2.1h3.6v-2.1h3.8v4.0l-2.0 2.0H14.0z'
          : 'M12.2 19.6h3.8v2.1h3.6v-2.1h5.8v2.1h3.6v-2.1h3.8v4.2H12.2z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {classicBaseAndCollar(set, p, { collarY: 23.6, skirtTopY: 25.8, skirtTopW: 14.6, skirtBotW: 19.2 })}
          <ClippedShape uid={uid} part="c_turret" d={turret} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M27.8 19.6h1.2v2.1h0v-2.1h3.8v4.2h-5.0z" fill={sh} opacity="0.92" />
          </ClippedShape>
          <ClippedShape uid={uid} part="c_head" d={head} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M24.9 7.8c5.3 1.6 7.6 6.3 6.6 11.8h-5.8c1.2-4.8.4-9.0-.8-11.8z" fill={sh} opacity="0.92" />
            <circle cx="16.6" cy="11.2" r="1.1" fill={isWhite ? stroke : inner} />
            <path d="M26.2 10.0c2.2 1.8 3.2 4.6 2.8 8.2" stroke={isWhite ? stroke : inner} strokeWidth={cutoutSw * 1.1} fill="none" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- ARCHBISHOP (Centered Mitre + Winged Knight Crests) -------------------- */
    case 'a': {
      const wings =
        set === 'basic'
          ? 'M17.4 23.0l-4.6-6.2 2.0-3.4 2.7 2.8zM27.6 23.0l4.6-6.2-2.0-3.4-2.7 2.8z'
          : set === 'basic_cburnett'
          ? 'M17.4 22.8c-3.4-2.0-5.0-5.4-3.6-9.4l3.6 3.0zM27.6 22.8c3.4-2.0 5.0-5.4 3.6-9.4l-3.6 3.0z'
          : 'M17.6 22.8l-4.8-6.8 2.4-3.6 2.5 2.8zM27.4 22.8l4.8-6.8-2.4-3.6-2.5 2.8z';

      const mitre =
        set === 'basic_merida'
          ? 'M22.5 7.6C16.2 11.4 15.2 17.6 17.4 22.8h10.2C29.8 17.6 28.8 11.4 22.5 7.6Z'
          : 'M22.5 7.6C17.0 10.8 15.8 16.6 17.6 22.8h9.8C29.2 16.6 28.0 10.8 22.5 7.6Z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="a_fin" cx={22.5} cy={5.5} r={1.85} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.92)} join={join} cap={cap} />
          <ClippedShape uid={uid} part="a_wings" d={wings} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap} />
          {classicBaseAndCollar(set, p, { collarY: 23.2, skirtTopY: 25.6, skirtTopW: 12.2, skirtBotW: 18.6 })}
          <ClippedShape uid={uid} part="a_mitre" d={mitre} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.6C25.8 12.2 26.4 17.4 24.8 22.8h2.6C29.2 16.6 28.0 10.8 22.5 7.6Z" fill={sh} opacity="0.92" />
            <path d="M25.0 11.2l-4.6 4.6" stroke={isWhite ? stroke : inner} strokeWidth={cutoutSw * 1.4} />
            {subtleClassicRoyalInlay(p, 22.5, 19.6, 1.4)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- AMAZON (Centered Coronet + Winged Knight Crests) -------------------- */
    case 'z': {
      const coronet =
        set === 'basic'
          ? 'M10.4 12.6l4.4 10.2h15.4l4.4-10.2-5.4 6.2-1.4-9.0-3.6 8.2-1.7-9.6-1.7 9.6-3.6-8.2-1.4 9.0z'
          : set === 'basic_cburnett'
          ? 'M9.8 12.8l5.4 10.2h14.6l5.4-10.2-5.2 7.4-1.6-10.0-5.9 8.6-5.9-8.6-1.6 10.0z'
          : 'M11.0 12.6l4.2 10.0h14.6l4.2-10.0-5.2 5.8-1.6-8.4-4.7 6.8-4.7-6.8-1.6 8.4z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="z_crown" d={coronet} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M26.6 10.6c.7 2.0 1.5 4.2 2.4 6.4 1.4-1.3 3.0-2.8 4.8-4.4-1.4 3.4-2.7 6.8-4.0 10.0h-4.8c.9-3.8 1.4-7.8 1.6-12.0z" fill={sh} opacity="0.92" />
          </ClippedShape>
          <ClippedCircle uid={uid} part="z_orb1" cx={10.4} cy={11.3} r={1.45} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.88)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb2" cx={16.6} cy={8.7} r={1.5} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.88)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb3" cx={22.5} cy={7.2} r={1.65} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.88)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb4" cx={28.4} cy={8.7} r={1.5} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.88)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb5" cx={34.6} cy={11.3} r={1.45} fill={fillRef} stroke={stroke} sw={thinBorder(sw, 0.88)} join={join} cap={cap} />
          {classicBaseAndCollar(set, p, {
            collarY: 23.0,
            skirtTopY: 25.4,
            skirtTopW: 14.6,
            skirtBotW: 20.2,
            accentNode: subtleClassicRoyalInlay(p, 22.5, 29.8, 2.0),
          })}
        </g>
      );
    }

    /* -------------------- CANNON (Centered Upright Mortar & Trunnion) -------------------- */
    case 'o': {
      const barrel =
        set === 'basic'
          ? 'M17.8 11.8h9.4l1.4 11.4H16.4z'
          : set === 'basic_cburnett'
          ? 'M18.2 11.8h8.6c.4 3.8 1.0 7.6 1.8 11.2H16.4c.8-3.6 1.4-7.4 1.8-11.2z'
          : 'M17.8 11.9h9.4l1.4 11.2H16.4z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="o_top"
            d="M15.6 9.0h13.8c.8 0 1.4.65 1.4 1.45s-.6 1.45-1.4 1.45H15.6c-.8 0-1.4-.65-1.4-1.45s.6-1.45 1.4-1.45z"
            fill={fillRef}
            stroke={stroke}
            sw={thinBorder(sw, 0.95)}
            join={join}
            cap={cap}
          >
            <circle cx="22.5" cy="10.45" r="0.9" fill={isWhite ? stroke : inner} />
          </ClippedShape>
          {classicBaseAndCollar(set, p, { collarY: 23.4, skirtTopY: 25.8, skirtTopW: 12.6, skirtBotW: 18.6 })}
          <ClippedShape uid={uid} part="o_body" d={barrel} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M24.2 11.9h3.0l1.4 11.2h-4.0c-.2-3.7-.4-7.5-.4-11.2z" fill={sh} opacity="0.9" />
            <line x1="17.3" y1="16.2" x2="27.7" y2="16.2" stroke={isWhite ? stroke : inner} strokeWidth={cutoutSw} opacity="0.82" />
            <line x1="16.8" y1="19.8" x2="28.2" y2="19.8" stroke={isWhite ? stroke : inner} strokeWidth={cutoutSw} opacity="0.82" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- GUARD / MANN (Centered Plumed Helm Guard) -------------------- */
    case 'm': {
      const helm =
        set === 'basic'
          ? 'M15.4 22.8l1.4-9.2 5.7-3.0 5.7 3.0 1.4 9.2z'
          : set === 'basic_cases'
          ? 'M14.8 23.0c-.2-6.8 2.8-12.4 7.7-12.4s7.9 5.6 7.7 12.4z'
          : 'M15.2 22.8c0-6.8 2.8-12.2 7.3-12.2s7.3 5.4 7.3 12.2H15.2z';

      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="m_fin"
            d="M20.6 10.6c0-2.8.8-4.6 1.9-4.6s1.9 1.8 1.9 4.6z"
            fill={fillRef}
            stroke={stroke}
            sw={thinBorder(sw, 0.92)}
            join={join}
            cap={cap}
          />
          {classicBaseAndCollar(set, p, { collarY: 23.2, skirtTopY: 25.6, skirtTopW: 12.6, skirtBotW: 18.6 })}
          <ClippedShape uid={uid} part="m_head" d={helm} fill={fillRef} stroke={stroke} sw={sw} join={join} cap={cap}>
            <path d="M22.5 10.6c4.5 0 7.3 5.4 7.3 12.2h-4.6c1.1-4.2.9-8.8-2.7-12.2z" fill={sh} opacity="0.92" />
            <path d="M16.8 18.0c3.6 1.4 7.8 1.4 11.4 0" stroke={isWhite ? stroke : inner} strokeWidth={cutoutSw * 1.2} fill="none" />
            {subtleClassicRoyalInlay(p, 22.5, 14.8, 1.55)}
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


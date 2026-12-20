import React from 'react';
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

export type ThemedGroupAId =
  | 'modern'
  | 'wood'
  | 'minimal'
  | 'cyber'
  | 'glass'
  | 'gothic'
  | 'metal'
  | 'ruby';

export function isThemedGroupA(set: string): set is ThemedGroupAId {
  return (
    set === 'modern' ||
    set === 'wood' ||
    set === 'minimal' ||
    set === 'cyber' ||
    set === 'glass' ||
    set === 'gothic' ||
    set === 'metal' ||
    set === 'ruby'
  );
}

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

/* ================================================================== */
/*  KING FINIALS (Zero Crosses — Theme-Styled Crescent / Star / Both) */
/* ================================================================== */

export function renderThemedKingFinialA(p: PieceRenderProps): React.ReactNode {
  const { uid, fillRef, inner, sheen, sw, join, cap, cutoutSw, kingFinial } = p;
  const st = themedStroke(p);
  const set = p.set as ThemedGroupAId;
  const finSw = thinBorder(sw, 0.88);
  const mountSw = thinBorder(sw, 0.85);

  const renderEmblem = (cx: number, cy: number, mountPath: string, accentMode: 'inner' | 'sheen' | 'fill') => {
    const jewelFill = accentMode === 'inner' ? inner : fillRef;
    if (kingFinial === 'star') {
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_mount" d={mountPath} fill={fillRef} stroke={st} sw={mountSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="kfin_star" d={star5Path(cx, cy, 4.35, 1.9)} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap}>
            <circle cx={cx} cy={cy + 0.15} r="1.05" fill={inner} opacity="0.88" />
          </ClippedShape>
        </g>
      );
    }
    if (kingFinial === 'crescent_star') {
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_mount" d={mountPath} fill={fillRef} stroke={st} sw={mountSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="kfin_cresc" d={crescentPath(cx, cy + 0.35, 4.75, 0.85)} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="kfin_smstar" d={star5Path(cx, cy - 0.7, 2.35, 1.0)} fill={jewelFill} stroke={st} sw={thinBorder(sw, 0.78)} join={join} cap={cap} />
        </g>
      );
    }
    return (
      <g strokeLinejoin={join} strokeLinecap={cap}>
        <ClippedShape uid={uid} part="kfin_mount" d={mountPath} fill={fillRef} stroke={st} sw={mountSw} join={join} cap={cap} />
        <ClippedShape uid={uid} part="kfin_cresc" d={crescentPath(cx, cy + 0.15, 4.55, 0.84)} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap}>
          {accentMode === 'sheen' ? (
            <path d={`M${cx - 2.8} ${cy + 3.1}a3.6 3.6 0 0 0 5.6 0`} stroke={sheen} strokeWidth={cutoutSw * 0.88} fill="none" opacity="0.82" />
          ) : (
            <circle cx={cx} cy={cy + 3.3} r="0.82" fill={inner} opacity="0.88" />
          )}
        </ClippedShape>
      </g>
    );
  };

  switch (set) {
    case 'modern': // Electric: swept turbine collar cradling sleek crescent / star
      return renderEmblem(22.5, 5.2, 'M19.0 10.6c1.0-1.6 6.0-1.6 7.0 0l-.8 1.6h-5.4z', 'inner');

    case 'wood': // Carved Wood: turned wooden finial pedestal & ring (zero cross)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_ped" d="M20.7 10.6h3.6v3.4h-3.6z" fill={fillRef} stroke={st} sw={mountSw} join={join} cap={cap} />
          <ClippedEllipse uid={uid} part="kfin_ring" cx={22.5} cy={10.4} rx={2.7} ry={0.85} fill={fillRef} stroke={st} sw={mountSw} join={join} cap={cap} />
          {renderEmblem(22.5, 5.2, 'M20.6 9.8h3.8l-.4 0.8h-3.0z', 'sheen')}
        </g>
      );

    case 'minimal': // Hairline: Greco-Roman carved marble arch pedestal & crescent / star
      return renderEmblem(22.5, 5.1, 'M17.2 9.8c1.6-1.8 9.0-1.8 10.6 0z', 'inner');

    case 'cyber': // Cyber: streamlined hover-crest mount cradling glowing crescent / star
      return renderEmblem(22.5, 5.2, 'M18.4 9.8c1.4-1.5 6.8-1.5 8.2 0l-.8 1.2h-6.6z', 'inner');

    case 'glass': // Prism: smooth optical crystal lens mount cradling curved crystal crescent / star
      return renderEmblem(22.5, 5.2, 'M18.2 9.8c1.6-1.7 7.0-1.7 8.6 0z', 'sheen');

    case 'gothic': // Citadel: pointed gothic cathedral arch mount cradling sovereign crescent / star
      return renderEmblem(22.5, 5.1, 'M18.6 9.6c1.4-1.6 6.4-1.6 7.8 0z', 'inner');

    case 'metal': // Bulkhead: precision-lathed titanium collar mount cradling brushed crescent / star
      return renderEmblem(22.5, 5.1, 'M18.6 9.8c1.5-1.5 6.3-1.5 7.8 0l-.6 1.2h-6.6z', 'sheen');

    case 'ruby': // Ruby: Renaissance lotus calyx pedestal cradling jeweled crescent / star
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_ped" d="M20.5 10.5c.8-1.1 3.2-1.1 4.0 0l-.4 3.7h-3.2z" fill={fillRef} stroke={st} sw={mountSw} join={join} cap={cap} />
          {renderEmblem(22.5, 5.2, 'M19.8 10.4c1.2-1.2 4.2-1.2 5.4 0z', 'inner')}
        </g>
      );
  }
}

/* ================================================================== */
/*  PAWNS                                                              */
/* ================================================================== */

export function renderThemedPawnA(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, join, cap, cutoutSw, isWhite } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupAId) {
    case 'modern': // Electric: sleek aerodynamic teardrop dome, swept collar, S-curve energy seam & smooth beveled plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.2c-3.0 1.8-4.4 4.8-3.5 8.4h7.0c.9-3.6-.5-6.6-3.5-8.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.2c2.2 2.2 3.2 5.0 2.0 8.4h1.5c.9-3.6-.5-6.6-3.5-8.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_collar"
            d="M16.2 17.8c2.2-1.1 10.4-1.1 12.6 0-.4 1.2-1.3 1.8-2.4 1.8h-7.8c-1.1 0-2.0-.6-2.4-1.8z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M18.6 19.6c-.4 4.8-2.0 9.6-4.4 14.4h16.6c-2.4-4.8-4.0-9.6-4.4-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 19.6h2.6c.4 4.8 2.0 9.6 4.4 14.4h-4.6c-1.3-4.6-2.0-9.4-2.4-14.4z" fill={sh} />
            <path d="M23.4 22.0c-1.8 2.4-1.4 4.2.4 5.8s1.0 3.2-.8 4.8" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_b1"
            d="M12.4 34.0h20.2c1.2 0 2.0.8 2.0 2.0v.8H10.4V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 10.4, y: 34.0, w: 24.2, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b2" x={9.6} y={36.8} width={25.8} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.6, y: 36.8, w: 25.8, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'wood': // Carved Wood: classic turned-lathe Staunton sphere, ogee collar, cushion wooden plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.6} r={4.3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.6 8.5a4.3 4.3 0 0 1 0 8.2c1.4-1.1 2.0-2.7 2.0-4.1s-.6-3.0-2.0-4.1z" fill={sh} />
            <path d="M19.8 10.6a2.8 2.8 0 0 1 2.2-1.2" stroke={sheen} strokeWidth={cutoutSw} fill="none" />
          </ClippedCircle>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={18.0} rx={5.8} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 16.7, y: 16.55, w: 11.6, h: 2.9 })}
          </ClippedEllipse>
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M19.2 19.4c-.3 4.8-2.2 9.4-5.4 14.2h17.4c-3.2-4.8-5.1-9.4-5.4-14.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 19.4h2.0c.3 4.8 2.2 9.4 5.4 14.2h-4.6c-1.4-4.5-2.3-9.2-2.8-14.2z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="p_b1" cx={22.5} cy={34.8} rx={10.8} ry={1.75} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.7, y: 33.05, w: 21.6, h: 3.5 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="p_b2" x={10.2} y={36.4} width={24.6} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.2, y: 36.4, w: 24.6, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'minimal': // Hairline: Greco-Roman Doric monument — classical sphere, square abacus collar, fluted shaft, squared plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.4} r={3.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.4 8.7a3.9 3.9 0 0 1 0 7.4c1.3-1.0 1.9-2.4 1.9-3.7s-.6-2.7-1.9-3.7z" fill={sh} />
          </ClippedCircle>
          <ClippedRect uid={uid} part="p_collar" x={16.8} y={16.8} width={11.4} height={2.4} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 16.8, y: 16.8, w: 11.4, h: 2.4 })}
          </ClippedRect>
          <ClippedShape uid={uid} part="p_stem" d="M18.6 19.2h7.8l2.6 14.6H16.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.0 19.2h2.4l2.6 14.6h-3.6z" fill={sh} />
            <line x1="20.6" y1="21.2" x2="19.6" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="22.5" y1="21.2" x2="22.5" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="24.4" y1="21.2" x2="25.4" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b1" x={13.2} y={33.8} width={18.6} height={2.6} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 13.2, y: 33.8, w: 18.6, h: 2.6 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="p_b2" x={10.8} y={36.4} width={23.4} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.8, y: 36.4, w: 23.4, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'cyber': // Cyber: streamlined rounded visor helmet, aero-collar, curved torso & chamfered hover plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.4c3.0 0 4.6 1.8 4.6 4.2s-1.6 4.0-4.6 4.0-4.6-1.6-4.6-4.0 1.6-4.2 4.6-4.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.4c2.8 0 4.6 1.8 4.6 4.2s-1.8 4.0-4.6 4.0c1.6-1.0 2.2-2.6 2.2-4.0s-.6-3.0-2.2-4.2z" fill={sh} />
            <path d="M19.2 12.6c2.2.5 4.4.5 6.6 0" stroke={inner} strokeWidth={cutoutSw * 1.25} fill="none" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={18.1} rx={6.0} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M18.6 19.5c-.3 4.8-1.6 9.6-4.0 14.3h15.8c-2.4-4.7-3.7-9.5-4.0-14.3z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 19.5h2.6c.3 4.8 1.6 9.6 4.0 14.3h-4.8c-1.1-4.6-1.6-9.4-1.8-14.3z" fill={sh} />
            <path d="M17.2 25.4c3.5.7 7.1.7 10.6 0M16.4 29.8c4.0.8 8.2.8 12.2 0" stroke={inner} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.8" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_base"
            d="M11.6 33.8h21.8c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H12.0c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.6 33.8h4.8c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.4c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'glass': // Prism: smooth curved optical cabochon head, arched bevel collar, sleek concave crystal shaft
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.0c-3.2 2.0-4.4 5.2-3.2 8.8h6.4c1.2-3.6 0-6.8-3.2-8.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c2.2 2.4 3.0 5.4 2.0 8.8h1.2c1.2-3.6 0-6.8-3.2-8.8z" fill={sh} />
            <path d="M19.8 12.6c1.8-.6 3.6-.6 5.4 0" stroke={sheen} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.8" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={18.2} rx={6.0} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M18.6 19.6c-.4 5.0-1.8 9.8-4.4 14.4h16.6c-2.6-4.6-4.0-9.4-4.4-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 20.0h3.9c.4 4.8 1.8 9.4 4.4 14.0h-8.3z" fill={sh} />
            <path d="M22.5 20.2c-.2 4.6-.2 9.2 0 13.6" stroke={sheen} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.78" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_base"
            d="M12.2 34.0h20.6c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H12.8c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.6 34.0h4.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.0c1.0-1.8 1.1-4.2.4-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'gothic': // Citadel: pointed gothic hood head, narrow lancet waist & buttressed stone plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.0c-3.4 2.2-4.2 5.4-2.8 8.6h5.6c1.4-3.2.6-6.4-2.8-8.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c2.2 2.4 2.8 5.4 1.6 8.6h1.2c1.4-3.2.6-6.4-2.8-8.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_collar"
            d="M16.8 17.6l5.7-1.2 5.7 1.2-1.4 2.2H18.2z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M19.2 19.8c-.4 5.2-1.8 9.8-4.4 14.0h15.4c-2.6-4.2-4.0-8.8-4.4-14.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.0 19.8h1.8c.4 5.2 1.8 9.8 4.4 14.0h-4.4c-1.0-4.4-1.6-9.2-1.8-14.0z" fill={sh} />
            <path d="M20.9 32.8v-6.0c0-1.6 1.6-2.8 1.6-2.8s1.6 1.2 1.6 2.8v6.0" stroke={inner} strokeWidth={cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b1" d="M12.6 33.8h19.8l1.4 3.2H11.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.2 33.8h4.2l1.4 3.2h-4.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b2" d="M10.4 37.0h24.2l1.0 3.2H9.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 37.0h5.2l1.0 3.2h-5.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'metal': // Bulkhead: precision-lathed parabolic titanium dome, sleek ring collar, concave column & chamfered base (NO rivets)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.4c-3.0.3-4.2 2.8-3.8 7.8h7.6c.4-5.0-.8-7.5-3.8-7.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.4c2.4.4 3.8 2.8 3.8 7.8h-2.8c.2-3.4-.2-6.0-1.0-7.8z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={17.6} rx={6.0} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M18.8 19.0c-.3 5.0-1.6 9.8-4.0 14.8h15.4c-2.4-5.0-3.7-9.8-4.0-14.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.6 19.0h2.6c.3 5.0 1.6 9.8 4.0 14.8h-4.8c-.9-4.8-1.5-9.6-1.8-14.8z" fill={sh} />
            <path d="M19.8 20.6c-.4 4.2-1.4 8.0-2.6 11.6" stroke={sheen} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.72" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_b1"
            d="M12.2 33.8h20.6c1.2 0 2.0.8 2.0 2.0v.8H10.2v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 10.2, y: 33.8, w: 24.6, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b2" x={9.6} y={36.6} width={25.8} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.6, y: 36.6, w: 25.8, h: 3.6 })}
          </ClippedRect>
        </g>
      );

    case 'ruby': // Ruby: slender Renaissance teardrop finial, flared petal collar & delicate chalice foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.2c-2.8 2.2-3.8 5.2-2.2 8.2h4.4c1.6-3.0.6-6.0-2.2-8.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.2c1.8 2.2 2.4 5.2 1.2 8.2h1.0c1.6-3.0.6-6.0-2.2-8.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_collar"
            d="M16.2 17.6c2.0-1.4 4.2-1.4 6.3-.6 2.1-.8 4.3-.8 6.3.6l-1.8 2.0H18.0z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="p_stem"
            d="M19.4 19.6c-.4 5.2-2.0 10.0-4.8 14.4h15.8c-2.8-4.4-4.4-9.2-4.8-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 19.6h1.8c.4 5.2 2.0 10.0 4.8 14.4h-4.6c-1.1-4.6-1.7-9.4-2.0-14.4z" fill={sh} />
            <path d="M22.5 23.2l1.5 2.4-1.5 2.4-1.5-2.4z" fill={inner} opacity="0.88" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_base"
            d="M12.6 34.0h19.8c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H10.2c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.2 34.0h4.2c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-4.8c-.2-1.8-.6-3.8-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );
  }
}

/* ================================================================== */
/*  ROOKS                                                              */
/* ================================================================== */

export function renderThemedRookA(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, join, cap, cutoutSw, isWhite } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupAId) {
    case 'modern': // Electric: sleek swept storm-turret with smooth crescent battlements & curved S-seam
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M11.8 9.8c1.2-.5 2.8-.5 3.8 0 .6 2.0 1.4 2.8 3.6 2.8s2.6-.8 3.3-2.6c.7 1.8 1.4 2.6 3.3 2.6s3.0-.8 3.6-2.8c1.0-.5 2.6-.5 3.8 0l-1.8 7.0H13.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.4 16.8c-.2 5.8-.8 11.4-2.4 17.2h21.0c-1.6-5.8-2.2-11.4-2.4-17.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.4 16.8h7.2c.2 5.8.8 11.4 2.4 17.2h-6.0c-1.4-5.6-2.6-11.2-3.6-17.2z" fill={sh} />
            <path d="M23.6 20.4c-2.2 2.4-1.8 4.4.4 6.2s1.2 3.4-1.0 5.0" stroke={inner} strokeWidth={cutoutSw * 1.2} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_b1"
            d="M10.8 34.0h23.4c1.2 0 2.0.8 2.0 2.0v.8H8.8V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.8, y: 34.0, w: 27.4, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b2" x={8.6} y={36.8} width={27.8} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 36.8, w: 27.8, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'wood': // Carved Wood: turned wooden turret, soft collar beads, warm lathe groove rings & cushion plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M12.2 9.6h4.2v3.4h3.9V9.6h4.4v3.4h3.9V9.6h4.2v6.8H12.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={17.8} rx={10.4} ry={1.65} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 12.1, y: 16.15, w: 20.8, h: 3.3 })}
          </ClippedEllipse>
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M15.4 19.4h14.2c.9 4.8 1.6 9.6 2.4 14.4H13.0c.8-4.8 1.5-9.6 2.4-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 19.4h5.4c.9 4.8 1.6 9.6 2.4 14.4h-5.6c-.8-4.8-1.5-9.6-2.2-14.4z" fill={sh} />
            <path d="M16.6 24.4c3.8.9 8.0.9 11.8 0M15.8 29.6c4.2 1.0 9.2 1.0 13.4 0" stroke={inner} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.62" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="r_b1" cx={22.5} cy={34.9} rx={12.6} ry={1.85} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.9, y: 33.05, w: 25.2, h: 3.7 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="r_b2" x={9.0} y={36.5} width={27.0} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.5, w: 27.0, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'minimal': // Hairline: Greco-Roman Doric temple keep — heavy cornice, triglyph battlements, fluted stone column, squared podium
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M11.6 9.2h4.2v3.2h4.2V9.2h5.0v3.2h4.2V9.2h4.2v6.6H11.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.2 9.2h4.2v6.6h-5.2v-3.4h1.0z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_collar" x={12.4} y={15.8} width={20.2} height={2.6} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 12.4, y: 15.8, w: 20.2, h: 2.6 })}
          </ClippedRect>
          <ClippedShape uid={uid} part="r_body" d="M14.6 18.4h15.8l1.6 15.2H13.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 18.4h4.8l1.6 15.2h-5.6z" fill={sh} />
            <line x1="18.0" y1="20.4" x2="17.2" y2="31.8" stroke={inner} strokeWidth={cutoutSw * 0.95} opacity="0.58" />
            <line x1="21.0" y1="20.4" x2="20.8" y2="31.8" stroke={inner} strokeWidth={cutoutSw * 0.95} opacity="0.58" />
            <line x1="24.0" y1="20.4" x2="24.2" y2="31.8" stroke={inner} strokeWidth={cutoutSw * 0.95} opacity="0.58" />
            <line x1="27.0" y1="20.4" x2="27.8" y2="31.8" stroke={inner} strokeWidth={cutoutSw * 0.95} opacity="0.58" />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b1" x={10.8} y={33.6} width={23.4} height={2.8} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.8, y: 33.6, w: 23.4, h: 2.8 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="r_b2" x={9.0} y={36.4} width={27.0} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.4, w: 27.0, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'cyber': // Cyber: sleek curved cyber-bastion parapet, glowing telemetry arc & streamlined hover plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M11.4 11.2c1.0-1.6 2.8-2.2 4.8-2.0v3.2h12.6V9.2c2.0-.2 3.8.4 4.8 2.0l-1.4 5.6H12.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 9.2c2.0-.2 3.8.4 4.8 2.0l-1.4 5.6h-5.0l1.6-4.4z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={18.0} rx={9.4} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.4 19.4c-.2 4.8-1.0 9.6-2.4 14.4h21.0c-1.4-4.8-2.2-9.6-2.4-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 19.4h6.0c.2 4.8 1.0 9.6 2.4 14.4h-6.0c-1.0-4.6-1.8-9.4-2.4-14.4z" fill={sh} />
            <path d="M18.4 23.0c2.6.8 5.6.8 8.2 0l-.8 2.6c-2.2.6-4.4.6-6.6 0z" fill={inner} opacity="0.9" />
            <path d="M14.0 29.4c5.6.8 11.4.8 17.0 0" stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.78" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_base"
            d="M9.8 33.8h25.4c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H10.2c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 33.8h5.2c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.8c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'glass': // Prism: smooth 3-petal curved crystal parapet & optical tapered crystal tower
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M11.8 11.6c.8-2.0 2.0-3.0 3.4-3.0s2.2 1.2 2.6 3.2h2.2c.6-2.2 1.4-3.6 2.5-3.6s1.9 1.4 2.5 3.6h2.2c.4-2.0 1.2-3.2 2.6-3.2s2.6 1.0 3.4 3.0l-2.0 5.8H13.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 12.6v4.6" stroke={sheen} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.78" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={18.4} rx={9.0} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.8 19.8c-.3 4.8-1.2 9.6-2.8 14.2h21.0c-1.6-4.6-2.5-9.4-2.8-14.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 20.0h7.7c.3 4.8 1.2 9.4 2.8 14.0H22.5z" fill={sh} />
            <path d="M22.5 20.2v13.4M18.0 20.6c-.4 4.2-1.0 8.2-1.8 12.6M27.0 20.6c.4 4.2 1.0 8.2 1.8 12.6" stroke={sheen} strokeWidth={cutoutSw * 0.9} fill="none" opacity="0.78" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_base"
            d="M10.4 34.0h24.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H11.0c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.4 34.0h5.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.8c1.0-1.6 1.1-4.2.2-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'gothic': // Citadel: slender belfry tower with 3 sharp gothic spirelets & tall lancet arch cutout
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M12.4 12.2l2.1-4.4 2.1 4.4h3.4l2.5-4.8 2.5 4.8h3.4l2.1-4.4 2.1 4.4v4.8H12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape uid={uid} part="r_collar" d="M13.6 17.0h17.8l-1.6 2.6H15.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="r_body" d="M15.2 19.6h14.6l2.0 14.2H13.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.0 19.6h4.8l2.0 14.2h-5.6z" fill={sh} />
            <path d="M20.2 33.4v-7.6c0-2.0 2.3-3.6 2.3-3.6s2.3 1.6 2.3 3.6v7.6" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d="M11.2 33.8h22.6l1.4 3.2H9.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 33.8h4.8l1.4 3.2h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b2" d="M9.4 37.0h26.2l1.0 3.2H8.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M30.2 37.0h5.4l1.0 3.2h-5.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'metal': // Bulkhead: precision-lathed titanium turret bastion, curved collar flange & chamfered plinth (NO rivets)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M11.6 10.6c0-.8.6-1.2 1.4-1.2h2.8v3.0h4.0V9.4h5.4v3.0h4.0V9.4h2.8c.8 0 1.4.4 1.4 1.2v6.2H11.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={18.1} rx={9.8} ry={1.5} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.4 19.6c-.2 4.8-1.0 9.6-2.4 14.2h21.0c-1.4-4.6-2.2-9.4-2.4-14.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 19.6h6.4c.2 4.8 1.0 9.6 2.4 14.2h-6.4c-.9-4.6-1.7-9.4-2.4-14.2z" fill={sh} />
            <path d="M16.2 24.4c4.2.6 8.4.6 12.6 0M15.4 29.2c4.8.6 9.4.6 14.2 0" stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.7" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_b1"
            d="M10.6 33.8h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 33.8, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b2" x={8.4} y={36.6} width={28.2} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.6, w: 28.2, h: 3.6 })}
          </ClippedRect>
        </g>
      );

    case 'ruby': // Ruby: slender courtly Renaissance pavilion tower, scalloped arches, marquise ruby inlay & chalice base
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_batt"
            d="M12.6 10.6a2.0 2.0 0 0 1 4.0 0v2.2h3.9v-2.2a2.0 2.0 0 0 1 4.0 0v2.2h3.9v-2.2a2.0 2.0 0 0 1 4.0 0v6.2H12.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.8 16.8h15.4c-.2 5.8.8 11.4 2.6 17.2H12.2c1.8-5.8 2.8-11.4 2.6-17.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 16.8h5.6c-.2 5.8.8 11.4 2.6 17.2h-5.8c-1.0-5.6-1.8-11.4-2.4-17.2z" fill={sh} />
            <path d="M22.5 21.4l2.3 3.8-2.3 3.8-2.3-3.8z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_base"
            d="M11.6 34.0h21.8c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H9.2c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 34.0h4.6c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-5.2c-.2-1.8-.6-3.8-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );
  }
}

/* ================================================================== */
/*  KNIGHTS (All Left-Facing, Sculpted Jaw/Chin, Clean Face)          */
/* ================================================================== */

export function renderThemedKnightA(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, join, cap, cutoutSw, isWhite } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupAId) {
    case 'modern': // Electric: sleek high-velocity aerodynamic steed with flowing wind-swept mane plumes
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 8.8l-1.5-3.4 3.6 2.2 2.6-2.0.8 3.4c3.0.6 5.2 1.6 6.4 3.0-1.2.4-2.2 1.0-3.0 1.8 2.0.6 3.6 1.6 4.6 2.8-1.2.4-2.2 1.0-3.0 2.0 1.6.8 2.8 2.2 3.2 3.8-1.0 4.0-1.2 7.8-.8 11.6H14.8c.7-4.6 3.0-8.2 7.0-11.2-2.0 1.4-4.6 1.9-7.4 1.6-1.8-.2-3.0-1.0-3.2-2.2-.1-.4.2-.8.8-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.8-4.0 5.4-5.8 1.0-1.2 2.1-2.0 3.5-2.5z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c3.2.6 5.6 1.6 6.8 3.0-1.2.4-2.2 1.0-3.0 1.8 2.0.6 3.6 1.6 4.6 2.8-1.2.4-2.2 1.0-3.0 2.0 1.6.8 2.8 2.2 3.2 3.8-1.0 4.0-1.2 7.8-.8 11.6h-5.8c.8-7.4-.6-15.6-2.0-25.0z" fill={sh} />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
            <path d="M25.8 11.6c2.8 2.4 3.8 6.8 2.8 13.8" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_b1"
            d="M10.8 34.0h23.4c1.2 0 2.0.8 2.0 2.0v.8H8.8V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.8, y: 34.0, w: 27.4, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b2" x={8.6} y={36.8} width={27.8} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 36.8, w: 27.8, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'wood': // Carved Wood: traditional Staunton carved stallion with deep sculpted jaw, notched wood mane & cushion plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M20.8 9.0l-1.8-3.6 3.8 2.4 2.6-2.2 1.0 3.6c5.8 2.2 8.4 8.6 7.4 17.4l-.6 7.4H14.4c.5-4.8 3.0-8.6 6.8-11.6-2.0 1.8-4.8 2.6-7.8 2.3-1.8-.2-3.0-.9-3.3-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.3 4.7-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 9.2c5.4 2.2 8.2 8.6 7.2 17.4l-.6 7.4h-5.8c.8-7.4-.2-15.6-.8-24.8z" fill={sh} />
            <circle cx="15.8" cy="14.4" r="1.15" fill={inner} />
            <path d="M11.6 22.6c1.5-.1 2.8-.6 4.0-1.4" stroke={inner} strokeWidth={cutoutSw} fill="none" />
            <path d="M26.8 11.8l2.2 2.4-1.6 2.4 2.2 2.4-1.4 2.6 1.8 2.6" stroke={inner} strokeWidth={cutoutSw * 1.1} fill="none" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="n_b1" cx={22.5} cy={34.9} rx={12.6} ry={1.85} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.9, y: 33.05, w: 25.2, h: 3.7 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="n_b2" x={9.0} y={36.5} width={27.0} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.5, w: 27.0, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'minimal': // Hairline: Greco-Roman Parthenon sculpted marble horse head on fluted column pedestal & squared plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 9.0l-1.4-3.6 3.4 2.4 2.4-2.0.8 3.4c5.4 2.4 7.6 8.2 6.8 16.4l-.4 8.0H14.8c.6-4.6 3.0-8.2 6.6-11.2-2.0 1.6-4.8 2.4-7.6 2.1-1.8-.2-3.0-.9-3.2-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.2 4.4-2.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 9.4c4.8 2.4 7.2 8.2 6.4 16.4l-.4 7.8h-5.8c.6-7.6-.2-15.8-.2-24.2z" fill={sh} />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
            <path d="M26.2 11.2c2.8 2.6 4.0 7.6 3.2 14.4" stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.72" />
            <path d="M18.6 26.8v4.8M22.2 25.4v6.2" stroke={inner} strokeWidth={cutoutSw * 0.9} opacity="0.55" />
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b1" x={11.0} y={33.6} width={23.0} height={2.8} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.0, y: 33.6, w: 23.0, h: 2.8 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="n_b2" x={9.0} y={36.4} width={27.0} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.4, w: 27.0, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'cyber': // Cyber: sleek futuristic sculpted mech-steed with curved muzzle, glowing visor & fluid dorsal carapace
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 8.8l-1.4-3.4 3.4 2.2 2.6-2.0.8 3.4c5.6 2.2 7.8 8.4 6.6 17.2l-.4 7.6H14.8c.6-4.6 3.0-8.2 6.6-11.0-2.0 1.6-4.6 2.2-7.4 1.8-1.6-.2-2.8-1.0-3.0-2.0-.1-.4.2-.8.7-1.0-1.5.1-2.8-.5-2.9-1.8-.1-1.3 1.2-3.1 3.2-5.0 2.0-1.9 3.6-3.8 5.2-5.6 1.2-1.3 2.4-2.1 3.8-2.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c5.0 2.2 7.2 8.2 6.0 17.0l-.4 7.6h-5.8c.8-7.8-.2-15.8.2-24.6z" fill={sh} />
            <path d="M14.2 14.6c1.8-.8 3.6-1.2 5.2-1.0" stroke={inner} strokeWidth={cutoutSw * 1.35} fill="none" />
            <path d="M25.8 11.8c3.2 2.8 4.2 7.4 3.4 14.4M18.2 27.6c3.4.6 7.0.6 10.6 0" stroke={inner} strokeWidth={cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_base"
            d="M9.8 33.8h25.4c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H10.2c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 33.8h5.2c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.8c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'glass': // Prism: sleek sculpted optical-crystal stallion with smooth sweeping curves & specular neck arc
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 8.8l-1.4-3.4 3.4 2.2 2.6-2.0.8 3.4c5.6 2.2 7.8 8.4 6.8 17.2l-.6 7.6H14.8c.6-4.6 3.0-8.2 6.6-11.0-2.0 1.6-4.8 2.4-7.6 2.0-1.8-.2-3.0-1.0-3.2-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.2 4.4-2.5z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 9.4c4.8 2.2 7.0 8.0 6.2 16.4l-.6 8.0h-5.6c.8-7.4-.2-15.4 0-24.4z" fill={sh} />
            <path d="M23.8 11.4c3.4 3.0 4.4 8.0 3.2 15.0" stroke={sheen} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.84" />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_base"
            d="M10.4 34.0h24.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H11.0c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.4 34.0h5.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.8c1.0-1.6 1.1-4.2.2-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'gothic': // Citadel: tall barded gothic warhorse with pointed steel chanfron brow, sharp chin & buttressed base
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 8.8l-1.6-4.0 3.6 2.8 2.8-2.4.8 3.8c5.2 2.4 7.4 9.0 6.2 17.6l.6 7.2H14.8c.6-4.8 3.0-8.4 6.6-11.2-2.0 1.8-4.6 2.6-7.6 2.2-1.8-.2-3.0-1.0-3.2-2.2-.1-.4.2-.8.8-1.0-1.8.1-3.0-.6-3.1-2.0-.1-1.4 1.2-3.2 3.4-5.2 2.0-1.8 3.8-3.8 5.4-5.4l3.9-0.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.0c4.8 2.4 6.8 8.8 5.8 17.4l.6 7.4h-5.8c.8-7.8-.2-16.0-.6-24.8z" fill={sh} />
            <path d="M15.8 14.2l2.2-1.4-1.2 2.2z" fill={inner} />
            <path d="M26.6 11.4c3.0 2.6 4.2 6.8 3.8 12.0M21.6 26.8v5.2" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d="M11.2 33.8h22.6l1.4 3.2H9.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 33.8h4.8l1.4 3.2h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b2" d="M9.4 37.0h26.2l1.0 3.2H8.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M30.2 37.0h5.4l1.0 3.2h-5.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'metal': // Bulkhead: sleek forged steel warhorse with smooth sculpted neck, strong chin & chamfered plinth (NO rivets)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.2 9.0l-1.6-3.4 3.6 2.2 2.6-2.0.8 3.4c5.6 2.4 7.8 8.6 6.8 17.2l-.4 7.4H14.8c.6-4.6 3.0-8.4 6.6-11.2-2.0 1.7-4.8 2.4-7.6 2.0-1.7-.2-2.9-1.0-3.1-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.3 2.7-2.2 4.5-2.7z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.6c4.8 2.4 7.0 8.2 6.0 16.8l-.4 7.4h-5.6c.4-8.2-.2-16.2 0-24.2z" fill={sh} />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
            <path d="M26.2 12.0c2.8 3.2 3.8 8.2 3.0 15.2" stroke={sheen} strokeWidth={cutoutSw * 0.95} fill="none" opacity="0.7" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_b1"
            d="M10.6 33.8h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 33.8, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b2" x={8.4} y={36.6} width={28.2} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.6, w: 28.2, h: 3.6 })}
          </ClippedRect>
        </g>
      );

    case 'ruby': // Ruby: slender courtly dressage stallion with high arched neck, sculpted jaw, diamond eye & chalice foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.2 9.0l-1.6-3.6 3.6 2.4 2.6-2.2.8 3.6c5.4 2.4 7.2 8.8 6.0 17.2l.4 7.6H14.8c.6-4.8 3.0-8.4 6.6-11.2-2.0 1.8-4.8 2.5-7.6 2.1-1.7-.2-2.9-.9-3.1-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.2 4.5-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c4.8 2.4 6.6 8.8 5.6 17.2l.4 7.6h-5.6c.8-7.8-.2-16.2-.4-24.8z" fill={sh} />
            <path d="M15.4 14.2l1.6-1.2 1.6 1.2-1.6 1.2z" fill={inner} />
            <path d="M25.6 24.4l2.0 3.0-2.0 3.0-2.0-3.0z" fill={inner} opacity="0.88" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_base"
            d="M11.6 34.0h21.8c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H9.2c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 34.0h4.6c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-5.2c-.2-1.8-.6-3.8-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );
  }
}

/* ================================================================== */
/*  BISHOPS                                                            */
/* ================================================================== */

export function renderThemedBishopA(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, join, cap, cutoutSw, isWhite } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const finSw = thinBorder(sw, 0.9);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupAId) {
    case 'modern': // Electric: sleek aerodynamic mitre with smooth swept notch & tapered collar
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.85} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.0c-5.4 3.4-6.4 9.2-4.6 15.0h9.2c1.8-5.8.8-11.6-4.6-15.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c3.6 4.4 4.2 9.6 2.4 15.0h2.2c1.8-5.8.8-11.6-4.6-15.0z" fill={sh} />
            <path d="M25.4 11.8c-1.8 1.2-3.4 2.8-4.8 4.6" stroke={inner} strokeWidth={cutoutSw * 1.45} fill="none" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.2} rx={7.2} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_stem"
            d="M16.8 25.6c-.4 2.8-1.4 5.6-3.2 8.4h17.8c-1.8-2.8-2.8-5.6-3.2-8.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.6h4.0c.4 2.8 1.4 5.6 3.2 8.4h-5.0c-.9-2.8-1.7-5.6-2.2-8.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_b1"
            d="M10.8 34.0h23.4c1.2 0 2.0.8 2.0 2.0v.8H8.8V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.8, y: 34.0, w: 27.4, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="b_b2" x={8.6} y={36.8} width={27.8} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 36.8, w: 27.8, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'wood': // Carved Wood: traditional turned wooden almond mitre, carved slit, beaded collar & cushion plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.95} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 7.9c-5.8 3.6-7.2 10.0-5.0 15.2h10.0c2.2-5.2.8-11.6-5.0-15.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.9c3.8 4.6 4.4 9.8 2.4 15.2h2.6c2.2-5.2.8-11.6-5.0-15.2z" fill={sh} />
            <path d="M25.4 11.8l-4.8 4.8" stroke={inner} strokeWidth={cutoutSw * 1.45} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.4} rx={7.2} ry={1.55} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 15.3, y: 22.85, w: 14.4, h: 3.1 })}
          </ClippedEllipse>
          <ClippedShape
            uid={uid}
            part="b_stem"
            d="M16.8 25.9c-.2 2.8-1.4 5.4-3.6 7.9h18.6c-2.2-2.5-3.4-5.1-3.6-7.9z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.4 25.9h3.8c.2 2.8 1.4 5.4 3.6 7.9h-5.2c-.9-2.5-1.7-5.1-2.2-7.9z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_b1" cx={22.5} cy={34.9} rx={12.4} ry={1.85} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.1, y: 33.05, w: 24.8, h: 3.7 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="b_b2" x={9.2} y={36.5} width={26.6} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.5, w: 26.6, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'minimal': // Hairline: classical marble obelisk mitre, Ionic abacus collar, fluted column shaft & squared plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.6} r={1.75} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_head" d="M22.5 7.6L16.4 16.4l1.4 6.6h9.4l1.4-6.6Z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M22.5 7.6l6.1 8.8-1.4 6.6h-3.4l.8-6.6z" fill={sh} />
            <path d="M25.2 12.2l-4.6 4.6" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedRect uid={uid} part="b_collar" x={15.2} y={23.0} width={14.6} height={2.4} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 15.2, y: 23.0, w: 14.6, h: 2.4 })}
          </ClippedRect>
          <ClippedShape uid={uid} part="b_stem" d="M17.0 25.4h11.0l2.2 8.2H14.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.2 25.4h3.8l2.2 8.2h-4.6z" fill={sh} />
            <line x1="20.4" y1="26.8" x2="19.8" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="22.5" y1="26.8" x2="22.5" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="24.6" y1="26.8" x2="25.2" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
          </ClippedShape>
          <ClippedRect uid={uid} part="b_b1" x={11.2} y={33.6} width={22.6} height={2.8} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 11.2, y: 33.6, w: 22.6, h: 2.8 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="b_b2" x={9.2} y={36.4} width={26.6} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.4, w: 26.6, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'cyber': // Cyber: sleek parabolic tech-hood mitre with curved visor & streamlined hover plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.8} fill={inner} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.0c-5.4 3.4-6.6 9.4-4.6 15.2h9.2c2.0-5.8.8-11.8-4.6-15.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c3.6 4.4 4.4 9.8 2.4 15.2h2.2c2.0-5.8.8-11.8-4.6-15.2z" fill={sh} />
            <path d="M18.4 14.8c2.7.7 5.5.7 8.2 0M25.2 11.4l-4.2 4.2" stroke={inner} strokeWidth={cutoutSw * 1.25} fill="none" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.4} rx={7.0} ry={1.4} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_stem"
            d="M17.0 25.8c-.3 2.6-1.4 5.4-3.2 8.0h17.4c-1.8-2.6-2.9-5.4-3.2-8.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.8h3.8c.3 2.6 1.4 5.4 3.2 8.0h-4.8c-.9-2.6-1.7-5.4-2.2-8.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_base"
            d="M9.8 33.8h25.4c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H10.2c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 33.8h5.2c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.8c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'glass': // Prism: smooth almond-ogee optical crystal mitre & rounded crystal plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.85} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.0c-5.4 3.4-6.6 9.6-4.6 15.2h9.2c2.0-5.6.8-11.8-4.6-15.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c3.6 4.6 4.4 9.8 2.4 15.2h2.2c2.0-5.6.8-11.8-4.6-15.2z" fill={sh} />
            <path d="M22.5 8.8v14.0" stroke={sheen} strokeWidth={cutoutSw * 0.9} opacity="0.78" />
            <path d="M25.2 12.2l-4.4 4.4" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.4} rx={7.0} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_stem"
            d="M16.8 25.8c-.3 2.8-1.4 5.4-3.4 8.2h18.2c-2.0-2.8-3.1-5.4-3.4-8.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.8h4.0c.3 2.8 1.4 5.4 3.4 8.2h-5.2c-.9-2.8-1.7-5.4-2.2-8.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_base"
            d="M10.4 34.0h24.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H11.0c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.4 34.0h5.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.8c1.0-1.6 1.1-4.2.2-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'gothic': // Citadel: tall narrow gothic lancet mitre with pointed spire tip & cathedral base
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="b_fin" d="M22.5 3.6l1.8 4.4h-3.6z" fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 7.8c-5.4 3.4-6.4 9.8-4.4 15.6h8.8c2.0-5.8 1.0-12.2-4.4-15.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.8c3.6 4.4 4.2 10.0 2.2 15.6h2.2c2.0-5.8 1.0-12.2-4.4-15.6z" fill={sh} />
            <path d="M25.0 11.8l-4.4 4.4" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_collar" d="M15.8 23.4h13.4l-1.4 2.2H17.2z" fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="b_stem" d="M17.2 25.6h10.6l2.4 8.2H14.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.2 25.6h3.6l2.4 8.2h-4.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d="M11.0 33.8h23.0l1.4 3.2H9.6z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 33.8h5.0l1.4 3.2h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b2" d="M9.4 37.0h26.2l1.0 3.2H8.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M30.2 37.0h5.4l1.0 3.2h-5.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'metal': // Bulkhead: precision-lathed smooth parabolic titanium mitre, curved flange & chamfered base (NO rivets)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.85} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.0c-5.4 3.4-6.4 9.4-4.6 15.0h9.2c1.8-5.6.8-11.6-4.6-15.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c3.6 4.4 4.2 9.6 2.4 15.0h2.2c1.8-5.6.8-11.6-4.6-15.0z" fill={sh} />
            <path d="M25.4 11.8l-4.6 4.6" stroke={inner} strokeWidth={cutoutSw * 1.45} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.2} rx={7.2} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_stem"
            d="M16.8 25.6c-.4 2.8-1.4 5.4-3.4 8.2h18.2c-2.0-2.8-3.0-5.4-3.4-8.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.6h4.0c.4 2.8 1.4 5.4 3.4 8.2h-5.2c-.9-2.8-1.7-5.4-2.2-8.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_b1"
            d="M10.6 33.8h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 33.8, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="b_b2" x={8.4} y={36.6} width={28.2} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.6, w: 28.2, h: 3.6 })}
          </ClippedRect>
        </g>
      );

    case 'ruby': // Ruby: slender courtly Renaissance scalloped mitre with marquise gem & chalice pedestal
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="b_fin" d="M22.5 3.6l2.0 2.6-2.0 2.6-2.0-2.6z" fill={inner} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.6c-5.2 3.4-6.4 9.2-4.6 14.8h9.2c1.8-5.6.6-11.4-4.6-14.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.6c3.4 4.4 4.2 9.4 2.2 14.8h2.4c1.8-5.6.6-11.4-4.6-14.8z" fill={sh} />
            <path d="M25.0 12.4l-4.4 4.4" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_collar"
            d="M15.8 24.4c1.8-1.4 4.2-1.4 6.7-.6 2.5-.8 4.9-.8 6.7.6l-1.8 2.0H17.6z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="b_stem"
            d="M17.6 26.4c-.3 2.6-1.4 5.2-3.4 7.6h16.6c-2.0-2.4-3.1-5.0-3.4-7.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 26.4h3.2c.3 2.6 1.4 5.2 3.4 7.6h-4.6c-.9-2.4-1.6-5.0-2.0-7.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_base"
            d="M11.6 34.0h21.8c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H9.2c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 34.0h4.6c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-5.2c-.2-1.8-.6-3.8-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );
  }
}

/* ================================================================== */
/*  QUEENS                                                             */
/* ================================================================== */

export function renderThemedQueenA(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const finSw = thinBorder(sw, 0.88);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupAId) {
    case 'modern': // Electric: sweeping 5-arc kinetic blade crown + streamlined gown & beveled plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.2 12.6c1.4 3.8 2.8 7.6 4.2 11.2h16.2c1.4-3.6 2.8-7.4 4.2-11.2-2.0 2.0-3.6 3.8-5.2 6.0-.6-3.2-1.2-6.2-2.0-9.2-1.4 2.8-2.6 5.6-3.4 8.2-.4-3.4-1.0-6.6-1.7-9.8-.7 3.2-1.3 6.4-1.7 9.8-.8-2.6-2.0-5.4-3.4-8.2-.8 3.0-1.4 6.0-2.0 9.2-1.6-2.2-3.2-4.0-5.2-6.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.8c.7 3.2 1.3 6.4 1.7 9.8.8-2.6 2.0-5.4 3.4-8.2.8 3.0 1.4 6.0 2.0 9.2 1.6-2.2 3.2-4.0 5.2-6.0-1.4 3.8-2.8 7.6-4.2 11.2h-8.1z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_fin" cx={22.5} cy={7.0} r={1.45} fill={inner} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.4 23.8c-.2 3.4-1.0 6.8-2.6 10.2h21.4c-1.6-3.4-2.4-6.8-2.6-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 23.8h8.1c.2 3.4 1.0 6.8 2.6 10.2h-6.4c-1.8-3.4-3.2-6.8-4.3-10.2z" fill={sh} />
            <path d="M19.8 27.2c1.4 1.6 4.0 1.6 5.4 0" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_b1"
            d="M10.6 34.0h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 34.0, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="q_b2" x={8.2} y={36.8} width={28.6} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.2, y: 36.8, w: 28.6, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'wood': // Carved Wood: turned 5-pearl Staunton wooden crown, beaded collar & cushion plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.0 13.0l4.4 10.8h16.2l4.4-10.8-5.4 6.2-1.8-9.2-3.4 8.4-1.9-10.2-1.9 10.2-3.4-8.4-1.8 9.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.2l1.9 10.2 3.4-8.4 1.8 9.2 5.4-6.2-4.4 10.8h-8.1z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_p1" cx={9.6} cy={11.6} r={1.45} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p2" cx={16.4} cy={8.8} r={1.5} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p3" cx={22.5} cy={7.2} r={1.65} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p4" cx={28.6} cy={8.8} r={1.5} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="q_p5" cx={35.4} cy={11.6} r={1.45} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedEllipse uid={uid} part="q_collar" cx={22.5} cy={25.0} rx={8.8} ry={1.55} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.8 26.5c-.2 2.8-1.2 5.4-2.8 7.6h21.0c-1.6-2.2-2.6-4.8-2.8-7.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 26.5h6.0c.2 2.8 1.2 5.4 2.8 7.6h-6.2c-1.1-2.2-1.9-4.8-2.6-7.6z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="q_b1" cx={22.5} cy={34.9} rx={12.8} ry={1.85} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.7, y: 33.0, w: 25.6, h: 3.8 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="q_b2" x={8.8} y={36.5} width={27.4} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.5, w: 27.4, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'minimal': // Hairline: Greco-Roman 5-acanthus pediment crown, classical cornice & fluted peplos column
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M11.2 11.4l3.4 11.4h15.8l3.4-11.4-4.8 6.4-2.0-9.0-3.2 7.8-1.3-9.2-1.3 9.2-3.2-7.8-2.0 9.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.4l1.3 9.2 3.2-7.8 2.0 9.0 4.8-6.4-3.4 11.4h-7.9z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="q_collar" x={13.8} y={22.8} width={17.4} height={2.4} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M15.0 25.2h15.0l1.8 8.4H13.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 25.2h5.2l1.8 8.4h-5.8z" fill={sh} />
            <line x1="18.6" y1="26.6" x2="18.0" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="22.5" y1="26.6" x2="22.5" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="26.4" y1="26.6" x2="27.0" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
          </ClippedShape>
          <ClippedRect uid={uid} part="q_b1" x={10.8} y={33.6} width={23.4} height={2.8} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.8, y: 33.6, w: 23.4, h: 2.8 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="q_b2" x={8.8} y={36.4} width={27.4} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.4, w: 27.4, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'cyber': // Cyber: sleek 5-fin holographic diadem + curved telemetry collar & hover plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.4 12.2c1.2 3.8 2.6 7.6 4.0 11.4h16.2c1.4-3.8 2.8-7.6 4.0-11.4-1.8 2.0-3.4 3.8-4.8 6.0-.6-3.0-1.2-6.2-2.0-9.2-1.4 2.8-2.6 5.4-3.4 8.0-.4-3.2-1.0-6.4-1.9-9.4-.9 3.0-1.5 6.2-1.9 9.4-.8-2.6-2.0-5.2-3.4-8.0-.8 3.0-1.4 6.2-2.0 9.2-1.4-2.2-3.0-4.0-4.8-6.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.6c.9 3.0 1.5 6.2 1.9 9.4.8-2.6 2.0-5.2 3.4-8.0.8 3.0 1.4 6.2 2.0 9.2 1.4-2.2 3.0-4.0 4.8-6.0-1.2 3.8-2.6 7.6-4.0 11.4h-8.1z" fill={sh} />
          </ClippedShape>
          <circle cx="22.5" cy="6.6" r="1.45" fill={inner} />
          <circle cx="16.4" cy="8.6" r="1.25" fill={inner} />
          <circle cx="28.6" cy="8.6" r="1.25" fill={inner} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.4 23.6c-.2 3.4-1.0 6.8-2.6 10.2h21.4c-1.6-3.4-2.4-6.8-2.6-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.4 23.6h6.2c.2 3.4 1.0 6.8 2.6 10.2h-6.4c-1.1-3.4-1.8-6.8-2.4-10.2z" fill={sh} />
            <path d="M14.2 28.6c5.4.8 11.2.8 16.6 0" stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.82" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_base"
            d="M9.8 33.8h25.4c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H10.2c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 33.8h5.2c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.8c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'glass': // Prism: smooth 5-petal optical crystal coronet + flared crystal gown & rounded crystal plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.4 12.2c1.4 3.8 2.8 7.8 4.2 11.6h15.8c1.4-3.8 2.8-7.8 4.2-11.6-1.8 2.2-3.4 4.2-4.8 6.4-.6-3.2-1.2-6.6-2.0-9.8-1.4 2.8-2.6 5.6-3.4 8.4-.4-3.4-1.0-6.6-1.9-10.0-.9 3.4-1.5 6.6-1.9 10.0-.8-2.8-2.0-5.6-3.4-8.4-.8 3.2-1.4 6.6-2.0 9.8-1.4-2.2-3.0-4.2-4.8-6.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.2c.9 3.4 1.5 6.6 1.9 10.0.8-2.8 2.0-5.6 3.4-8.4.8 3.2 1.4 6.6 2.0 9.8 1.4-2.2 3.0-4.2 4.8-6.4-1.4 3.8-2.8 7.8-4.2 11.6h-7.9z" fill={sh} />
            <path d="M22.5 8.8v14.8" stroke={sheen} strokeWidth={cutoutSw * 0.9} opacity="0.8" />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_fin" cx={22.5} cy={6.8} r={1.45} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.6 23.8c-.3 3.4-1.2 6.8-2.6 10.2h21.0c-1.4-3.4-2.3-6.8-2.6-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 24.0h7.9c.3 3.4 1.2 6.8 2.6 10.0H22.5z" fill={sh} />
            <path d="M22.5 24.0v9.8" stroke={sheen} strokeWidth={cutoutSw * 0.9} opacity="0.8" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_base"
            d="M10.4 34.0h24.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H11.0c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.4 34.0h5.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.8c1.0-1.6 1.1-4.2.2-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'gothic': // Citadel: tall 5-spire gothic iron crown + narrow cathedral lancet gown
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.4 11.6l4.2 12.0h15.8l4.2-12.0-5.2 6.8-1.6-10.4-3.6 9.4-1.7-11.0-1.7 11.0-3.6-9.4-1.6 10.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 6.4l1.7 11.0 3.6-9.4 1.6 10.4 5.2-6.8-4.2 12.0h-7.9z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.6 23.6h15.8l2.2 10.2H12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 23.6h5.8l2.2 10.2h-6.4z" fill={sh} />
            <path d="M20.4 33.2v-5.6c0-1.8 2.1-3.0 2.1-3.0s2.1 1.2 2.1 3.0v5.6" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d="M10.4 33.8h24.2l1.4 3.2H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 33.8h5.2l1.4 3.2h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b2" d="M8.8 37.0h27.4l1.0 3.2H7.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M30.4 37.0h5.8l1.0 3.2h-5.8z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'metal': // Bulkhead: precision-turned 5-crest titanium coronet, curved collar & chamfered plinth (NO rivets)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.4 11.8c1.2 4.0 2.6 7.8 4.0 11.6h16.2c1.4-3.8 2.8-7.6 4.0-11.6-1.8 2.0-3.2 4.0-4.6 6.2-.6-3.2-1.4-6.4-2.2-9.4-1.2 2.8-2.2 5.6-3.2 8.2-.4-3.2-1.2-6.2-2.1-9.2-.9 3.0-1.7 6.0-2.1 9.2-1.0-2.6-2.0-5.4-3.2-8.2-.8 3.0-1.6 6.2-2.2 9.4-1.4-2.2-2.8-4.2-4.6-6.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.6c.9 3.0 1.7 6.0 2.1 9.2 1.0-2.6 2.0-5.4 3.2-8.2.8 3.0 1.6 6.2 2.2 9.4 1.4-2.2 2.8-4.2 4.6-6.2-1.2 4.0-2.6 7.8-4.0 11.6h-8.1z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="q_collar" cx={22.5} cy={24.5} rx={8.8} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.8 25.8c-.2 2.8-1.0 5.4-2.4 8.0h20.2c-1.4-2.6-2.2-5.2-2.4-8.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 25.8h6.4c.2 2.8 1.0 5.4 2.4 8.0h-6.2c-.9-2.5-1.8-5.1-2.6-8.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_b1"
            d="M10.6 33.8h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 33.8, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="q_b2" x={8.4} y={36.6} width={28.2} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.6, w: 28.2, h: 3.6 })}
          </ClippedRect>
        </g>
      );

    case 'ruby': // Ruby: graceful 5-petal Renaissance lotus crown tipped with marquise rubies & chalice foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.4 13.4l4.4 10.6h15.4l4.4-10.6-5.2 6.0-1.8-9.2-3.4 8.2-1.7-9.8-1.7 9.8-3.4-8.2-1.8 9.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.6l1.7 9.8 3.4-8.2 1.8 9.2 5.2-6.0-4.4 10.6h-7.7z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_tips"
            d="M10.0 10.4l1.2 1.8-1.2 1.8-1.2-1.8zM16.8 7.2l1.2 1.8-1.2 1.8-1.2-1.8zM22.5 5.4l1.4 2.0-1.4 2.0-1.4-2.0zM28.2 7.2l1.2 1.8-1.2 1.8-1.2-1.8zM35.0 10.4l1.2 1.8-1.2 1.8-1.2-1.8z"
            fill={inner}
            stroke={st}
            sw={thinBorder(sw, 0.8)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.8 24.0h15.4c-.2 3.4 1.0 6.8 2.6 10.0H12.2c1.6-3.2 2.8-6.6 2.6-10.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 24.0h6.0c-.2 3.4 1.0 6.8 2.6 10.0h-6.0c-1.1-3.2-2.0-6.6-2.6-10.0z" fill={sh} />
            <path d="M22.5 26.2l2.0 3.0-2.0 3.0-2.0-3.0z" fill={inner} opacity="0.88" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_base"
            d="M11.4 34.0h22.2c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H9.0c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.0 34.0h4.6c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-5.2c-.2-1.8-.6-3.8-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );
  }
}

/* ================================================================== */
/*  KING BODIES                                                        */
/* ================================================================== */

export function renderThemedKingBodyA(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupAId) {
    case 'modern': // Electric: sleek aerodynamic sovereign arches, S-seam & streamlined beveled plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.2 24.0c-4.2-2.6-5.8-8.2-3.0-11.6 2.8-3.4 7.6-2.4 11.3-.8 3.7-1.6 8.5-2.6 11.3.8 2.8 3.4 1.2 9.0-3.0 11.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 11.6c3.7-1.6 8.5-2.6 11.3.8 2.8 3.4 1.2 9.0-3.0 11.6h-8.3z" fill={sh} />
            <path d="M22.5 11.6c-.1 3.6-.1 7.6 0 11.8" stroke={inner} strokeWidth={cutoutSw} opacity="0.7" />
            <path d="M23.2 13.8c-1.8 2.2-1.4 3.8.4 5.2s1.0 3.0-.8 4.4" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.4 24.0c-.2 3.4-1.0 6.8-2.6 10.0h21.4c-1.6-3.2-2.4-6.6-2.6-10.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 24.0h8.1c.2 3.2 1.0 6.6 2.6 10.0h-6.4c-1.8-3.4-3.2-6.8-4.3-10.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_b1"
            d="M10.6 34.0h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6V36c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 34.0, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="k_b2" x={8.2} y={36.8} width={28.6} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.2, y: 36.8, w: 28.6, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'wood': // Carved Wood: classic turned-lathe broad wooden crown lobes, beaded collar & cushion plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.2 23.6c-4.4-2.8-6.4-9.0-3.0-12.4 3.4-3.4 8.2-.4 11.3 2.4 3.1-2.8 7.9-5.8 11.3-2.4 3.4 3.4 1.4 9.6-3.0 12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 13.6c3.1-2.8 7.9-5.8 11.3-2.4 3.4 3.4 1.4 9.6-3.0 12.4h-8.3z" fill={sh} />
            <path d="M22.5 13.6v9.8" stroke={inner} strokeWidth={cutoutSw * 1.05} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="k_collar" cx={22.5} cy={24.9} rx={8.8} ry={1.55} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.8 26.4c-.2 2.8-1.2 5.4-2.8 7.7h21.0c-1.6-2.3-2.6-4.9-2.8-7.7z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 26.4h6.0c.2 2.8 1.2 5.4 2.8 7.7h-6.2c-1.1-2.3-1.9-4.9-2.6-7.7z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="k_b1" cx={22.5} cy={34.9} rx={12.8} ry={1.85} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.7, y: 33.0, w: 25.6, h: 3.8 })}
          </ClippedEllipse>
          <ClippedRect uid={uid} part="k_b2" x={8.8} y={36.5} width={27.4} height={3.8} rx={1.9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.5, w: 27.4, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'minimal': // Hairline: Greco-Roman marble monolith shoulders, carved cornice & fluted Doric column trunk
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M12.6 9.6h19.8l2.2 6.8-3.8 6.4H14.2l-3.8-6.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 9.6h8.2l2.2 6.8-3.8 6.4h-6.2z" fill={sh} />
            <line x1="22.5" y1="10.8" x2="22.5" y2="21.6" stroke={inner} strokeWidth={cutoutSw} opacity="0.7" />
          </ClippedShape>
          <ClippedRect uid={uid} part="k_collar" x={13.8} y={22.8} width={17.4} height={2.4} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M15.0 25.2h15.0l1.8 8.4H13.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 25.2h5.2l1.8 8.4h-5.8z" fill={sh} />
            <line x1="18.6" y1="26.6" x2="18.0" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="22.5" y1="26.6" x2="22.5" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
            <line x1="26.4" y1="26.6" x2="27.0" y2="32.2" stroke={inner} strokeWidth={cutoutSw * 0.92} opacity="0.58" />
          </ClippedShape>
          <ClippedRect uid={uid} part="k_b1" x={10.8} y={33.6} width={23.4} height={2.8} rx={0.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.8, y: 33.6, w: 23.4, h: 2.8 })}
          </ClippedRect>
          <ClippedRect uid={uid} part="k_b2" x={8.8} y={36.4} width={27.4} height={3.8} rx={1.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.4, w: 27.4, h: 3.8 })}
          </ClippedRect>
        </g>
      );

    case 'cyber': // Cyber: sleek futuristic sculpted cyber-armor shoulders + curved telemetry core
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.0 23.6c-4.4-2.8-6.0-8.4-2.8-11.8 3.0-3.2 7.8-2.2 11.3-.8 3.5-1.4 8.3-2.4 11.3.8 3.2 3.4 1.6 9.0-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 11.0c3.5-1.4 8.3-2.4 11.3.8 3.2 3.4 1.6 9.0-2.8 11.8h-8.5z" fill={sh} />
            <path d="M18.2 14.6c2.8.8 5.8.8 8.6 0l-.8 3.0c-2.4.7-4.6.7-7.0 0z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.4 23.6c-.2 3.4-1.0 6.8-2.6 10.2h21.4c-1.6-3.4-2.4-6.8-2.6-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.4 23.6h6.2c.2 3.4 1.0 6.8 2.6 10.2h-6.4c-1.1-3.4-1.8-6.8-2.4-10.2z" fill={sh} />
            <path d="M14.2 28.6c5.4.8 11.2.8 16.6 0" stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.82" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_base"
            d="M9.8 33.8h25.4c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4H10.2c-1.8 0-2.6-1.4-2.8-3.4-.2-1.8.8-3.0 2.4-3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 33.8h5.2c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.8c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'glass': // Prism: smooth curved optical crystal shoulders & beveled crystal plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.2 23.8c-4.2-2.8-5.8-8.6-2.8-12.0 2.8-3.2 7.6-2.0 11.1-.6 3.5-1.4 8.3-2.6 11.1.6 3.0 3.4 1.4 9.2-2.8 12.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 11.2c3.5-1.4 8.3-2.6 11.1.6 3.0 3.4 1.4 9.2-2.8 12.0h-8.3z" fill={sh} />
            <path d="M22.5 11.4v12.2" stroke={sheen} strokeWidth={cutoutSw * 0.9} opacity="0.8" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.6 23.8c-.3 3.4-1.2 6.8-2.6 10.2h21.0c-1.4-3.4-2.3-6.8-2.6-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 24.0h7.9c.3 3.4 1.2 6.8 2.6 10.0H22.5z" fill={sh} />
            <path d="M22.5 24.0v9.8" stroke={sheen} strokeWidth={cutoutSw * 0.9} opacity="0.8" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_base"
            d="M10.4 34.0h24.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4H11.0c-1.6 0-2.6-1.4-2.8-3.4-.2-1.7.7-2.8 2.2-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.4 34.0h5.2c1.5 0 2.4 1.1 2.2 2.8-.2 2.0-1.2 3.4-2.8 3.4h-4.8c1.0-1.6 1.1-4.2.2-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'gothic': // Citadel: pointed cathedral arch crown body & slender buttressed pedestal
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.8 9.4h15.4l4.4 6.6-4.2 7.6H14.6l-4.2-7.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 9.4h6.4l4.4 6.6-4.2 7.6h-6.0z" fill={sh} />
            <path d="M22.5 11.4v10.2" stroke={inner} strokeWidth={cutoutSw * 1.05} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.6 23.6h15.8l2.2 10.2H12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 23.6h5.8l2.2 10.2h-6.4z" fill={sh} />
            <path d="M20.4 33.2v-5.6c0-1.8 2.1-3.0 2.1-3.0s2.1 1.2 2.1 3.0v5.6" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d="M10.4 33.8h24.2l1.4 3.2H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 33.8h5.2l1.4 3.2h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b2" d="M8.8 37.0h27.4l1.0 3.2H7.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M30.4 37.0h5.8l1.0 3.2h-5.8z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'metal': // Bulkhead: precision-turned armored titanium shoulder arches, collar & chamfered plinth (NO rivets)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.0 23.6c-4.0-2.6-5.6-8.4-2.8-11.8 2.8-3.4 7.6-2.4 11.3-.8 3.7-1.6 8.5-2.6 11.3.8 2.8 3.4 1.2 9.2-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 11.0c3.7-1.6 8.5-2.6 11.3.8 2.8 3.4 1.2 9.2-2.8 11.8h-8.5z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="k_collar" cx={22.5} cy={24.5} rx={8.8} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.8 25.8c-.2 2.8-1.0 5.4-2.4 8.0h20.2c-1.4-2.6-2.2-5.2-2.4-8.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 25.8h6.4c.2 2.8 1.0 5.4 2.4 8.0h-6.2c-.9-2.5-1.8-5.1-2.6-8.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_b1"
            d="M10.6 33.8h23.8c1.2 0 2.0.8 2.0 2.0v.8H8.6v-.8c0-1.2.8-2.0 2.0-2.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            {plinthRightShade(p, { x: 8.6, y: 33.8, w: 27.8, h: 2.8 })}
          </ClippedShape>
          <ClippedRect uid={uid} part="k_b2" x={8.4} y={36.6} width={28.2} height={3.6} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.4, y: 36.6, w: 28.2, h: 3.6 })}
          </ClippedRect>
        </g>
      );

    case 'ruby': // Ruby: slender courtly Renaissance sovereign lobes, marquise gem inlay & flared chalice foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_crown"
            d="M14.4 23.6c-4.4-2.8-6.0-8.6-2.8-11.8 3.2-3.2 7.8-.6 10.9 2.2 3.1-2.8 7.7-5.4 10.9-2.2 3.2 3.2 1.6 9.0-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 14.0c3.1-2.8 7.7-5.4 10.9-2.2 3.2 3.2 1.6 9.0-2.8 11.8h-8.1z" fill={sh} />
            <path d="M22.5 14.8l1.9 2.8-1.9 2.8-1.9-2.8z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.6 23.8h15.8c-.2 3.4 1.0 6.8 2.6 10.2H12.0c1.6-3.4 2.8-6.8 2.6-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.4 23.8h6.0c-.2 3.4 1.0 6.8 2.6 10.2h-6.2c-1.1-3.4-1.8-6.8-2.4-10.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_base"
            d="M11.4 34.0h22.2c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0H9.0c0-1.2.4-2.2 1.6-3.0 2.0-1.0 1.8-1.8.8-3.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.0 34.0h4.6c-1.0 1.4-1.2 2.2.8 3.2 1.2.8 1.6 1.8 1.6 3.0h-5.2c-.2-1.8-.6-3.8-1.8-6.2z" fill={sh} />
          </ClippedShape>
        </g>
      );
  }
}

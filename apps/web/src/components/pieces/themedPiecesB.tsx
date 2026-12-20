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

export type ThemedGroupBId =
  | 'emerald_gem'
  | 'classic'
  | 'gold'
  | 'retro'
  | 'monochrome_bold'
  | 'celestial'
  | 'orbital_horizon';

export function isThemedGroupB(set: string): set is ThemedGroupBId {
  return (
    set === 'emerald_gem' ||
    set === 'classic' ||
    set === 'gold' ||
    set === 'retro' ||
    set === 'monochrome_bold' ||
    set === 'celestial' ||
    set === 'orbital_horizon'
  );
}

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

/* ================================================================== */
/*  KING FINIALS (Zero Crosses — Theme-Styled Crescent / Star / Both) */
/* ================================================================== */

export function renderThemedKingFinialB(p: PieceRenderProps): React.ReactNode {
  const { uid, fillRef, inner, sheen, sw, cutoutSw, kingFinial, join, cap } = p;
  const st = themedStroke(p);
  const set = p.set as ThemedGroupBId;
  const finSw = thinBorder(sw, 0.85);

  if (set === 'retro') {
    // True 8-bit pixel-stepped Crescent, Star, and Crescent + Star (zero crosses)
    if (kingFinial === 'star') {
      return (
        <g shapeRendering="crispEdges">
          <ClippedRect uid={uid} part="kfin_ped" x={21} y={7} width={3} height={2} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} shapeRendering="crispEdges" />
          <ClippedShape
            uid={uid}
            part="kfin_star"
            d="M21 1h3v2h4v2h-2v3h-1V6h-5v2h-1V5h-2V3h4z"
            fill={fillRef}
            stroke={st}
            sw={finSw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="22" y="4" width="1" height="1" fill={inner} />
          </ClippedShape>
        </g>
      );
    }
    if (kingFinial === 'crescent_star') {
      return (
        <g shapeRendering="crispEdges">
          <ClippedShape
            uid={uid}
            part="kfin_cresc"
            d="M17 3h2v3h7V3h2v4h-2v2h-7V7h-2z"
            fill={fillRef}
            stroke={st}
            sw={finSw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          />
          <rect x="21" y="2" width="3" height="3" fill={inner} />
        </g>
      );
    }
    return (
      <g shapeRendering="crispEdges">
        <ClippedShape
          uid={uid}
          part="kfin_cresc"
          d="M17 3h2v3h7V3h2v4h-2v2h-7V7h-2z"
          fill={fillRef}
          stroke={st}
          sw={finSw}
          join={join}
          cap={cap}
          shapeRendering="crispEdges"
        >
          <rect x="21" y="7" width="3" height="1" fill={inner} />
        </ClippedShape>
      </g>
    );
  }

  const renderEmblem = (cx: number, cy: number, mountPath: string, accentMode: 'inner' | 'sheen' | 'fill') => {
    const jewelFill = accentMode === 'inner' ? inner : fillRef;
    if (kingFinial === 'star') {
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_mount" d={mountPath} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="kfin_star" d={star5Path(cx, cy, 4.35, 1.9)} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap}>
            <circle cx={cx} cy={cy + 0.15} r="1.05" fill={inner} opacity="0.88" />
          </ClippedShape>
        </g>
      );
    }
    if (kingFinial === 'crescent_star') {
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_mount" d={mountPath} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="kfin_cresc" d={crescentPath(cx, cy + 0.35, 4.75, 0.85)} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ClippedShape uid={uid} part="kfin_smstar" d={star5Path(cx, cy - 0.7, 2.35, 1.0)} fill={jewelFill} stroke={st} sw={thinBorder(sw, 0.78)} join={join} cap={cap} />
        </g>
      );
    }
    return (
      <g strokeLinejoin={join} strokeLinecap={cap}>
        <ClippedShape uid={uid} part="kfin_mount" d={mountPath} fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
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
    case 'emerald_gem': // Jade: carved lotus pedestal cradling jade crescent / 5-pt star / both
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_ped" d="M20.6 10.6c.7-1.1 3.1-1.1 3.8 0l-.3 3.6h-3.2z" fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          {renderEmblem(22.5, 5.2, 'M19.8 10.4c1.2-1.2 4.2-1.2 5.4 0z', 'inner')}
        </g>
      );

    case 'classic': // Granite: carved stone arch pedestal cradling mineral crescent / 5-pt star / both
      return renderEmblem(22.5, 5.2, 'M18.4 9.8c1.5-1.5 6.7-1.5 8.2 0l-.6 1.2h-7.0z', 'inner');

    case 'gold': // Throne: imperial royal orb pedestal cradling sovereign crescent / 5-pt star / both
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_ped" d="M20.6 10.4c.7-1.1 3.1-1.1 3.8 0l-.4 3.4h-3.0z" fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          {renderEmblem(22.5, 5.1, 'M19.6 10.2c1.2-1.2 4.6-1.2 5.8 0z', 'inner')}
        </g>
      );

    case 'monochrome_bold': // Venom: swept organic collar cradling venomous crescent / 5-pt star / both
      return renderEmblem(22.5, 5.2, 'M18.6 9.8c1.4-1.5 6.4-1.5 7.8 0l-.6 1.2h-6.6z', 'inner');

    case 'celestial': // Celestial: astrolabe ring halo cradling celestial crescent / 5-pt star / both
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="kfin_ped" d="M20.6 10.6c.7-1.1 3.1-1.1 3.8 0l-.3 3.6h-3.2z" fill={fillRef} stroke={st} sw={finSw} join={join} cap={cap} />
          <ellipse cx="22.5" cy="9.4" rx="4.4" ry="1.15" fill="none" stroke={inner} strokeWidth={cutoutSw} />
          {renderEmblem(22.5, 5.1, 'M19.8 10.4c1.2-1.2 4.2-1.2 5.4 0z', 'inner')}
        </g>
      );

    case 'orbital_horizon': // Orbital: aerospace telemetry ring cradling orbital crescent / 5-pt star / both
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ellipse cx="22.5" cy="9.2" rx="4.8" ry="1.25" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.05} />
          {renderEmblem(22.5, 5.1, 'M18.8 9.6c1.4-1.4 6.0-1.4 7.4 0z', 'inner')}
        </g>
      );
  }
}

/* ================================================================== */
/*  PAWNS                                                              */
/* ================================================================== */

export function renderThemedPawnB(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const collarSw = thinBorder(sw, 0.94);

  switch (set as ThemedGroupBId) {
    case 'emerald_gem': // Jade: smooth carved seal-knob, flared ruyi cloud collar & gentle curved cloud foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.6} r={4.1} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.7a4.1 4.1 0 0 1 0 7.8c1.3-1.0 1.9-2.5 1.9-3.9s-.6-2.9-1.9-3.9z" fill={sh} />
          </ClippedCircle>
          <ClippedShape
            uid={uid}
            part="p_collar"
            d="M16.2 18.0c2.2-1.4 4.2-.8 6.3-.8s4.1-.6 6.3.8c-.4 1.1-1.4 1.5-2.6 1.5h-7.4c-1.2 0-2.2-.4-2.6-1.5z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M19.2 19.5c-.2 4.8-1.4 9.6-4.0 14.3h14.6c-2.6-4.7-3.8-9.5-4.0-14.3z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.6 19.5h2.2c.2 4.8 1.4 9.6 4.0 14.3h-4.4c-1.1-4.6-1.6-9.4-1.8-14.3z" fill={sh} />
            <circle cx="22.5" cy="26.8" r="1.4" fill="none" stroke={inner} strokeWidth={cutoutSw} opacity="0.85" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_base"
            d="M12.2 33.8h20.6c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H11.8c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.4 33.8h4.4c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-4.8c1.0-1.8 1.0-4.4 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'classic': // Granite: honed architectural stone sphere, curved torus collar, concave stem & smoothly chamfered plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.5} r={4.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.7a4.0 4.0 0 0 1 0 7.6c1.3-1.0 1.9-2.4 1.9-3.8s-.6-2.8-1.9-3.8z" fill={sh} />
          </ClippedCircle>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={18.0} rx={5.8} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M18.8 19.4c-.3 4.8-1.6 9.6-4.0 14.4h15.4c-2.4-4.8-3.7-9.6-4.0-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.2 19.4h3.0c.3 4.8 1.6 9.6 4.0 14.4h-4.8c-.9-4.6-1.6-9.4-2.2-14.4z" fill={sh} />
            <polygon points="22.5,24.2 24.0,26.6 22.5,29.0 21.0,26.6" fill={inner} opacity="0.9" />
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

    case 'gold': // Throne: ornate turned royal pawn with flared baroque base & jewel collar
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.2} r={4.2} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.2a4.2 4.2 0 0 1 0 8.0c1.4-1.0 2.0-2.5 2.0-4.0s-.6-3.0-2.0-4.0z" fill={sh} />
          </ClippedCircle>
          <ClippedShape
            uid={uid}
            part="p_collar"
            d="M16.0 17.4c0-1.0 2.8-1.4 6.5-1.4s6.5.4 6.5 1.4-2.8 1.4-6.5 1.4-6.5-.4-6.5-1.4z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M19.0 18.8c-.4 5.0-2.2 9.8-5.4 14.6h17.8c-3.2-4.8-5.0-9.6-5.4-14.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 18.8h2.2c.4 5.0 2.2 9.8 5.4 14.6h-5.0c-1.3-4.6-2.2-9.4-2.6-14.6z" fill={sh} />
            <path d="M22.5 24.0l1.6 2.2-1.6 2.2-1.6-2.2z" fill={inner} opacity="0.88" />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b1" d="M11.6 33.4h21.8l1.6 2.8H10.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.4 33.4h5.0l1.6 2.8h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b2" x={9.6} y={36.2} width={25.8} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.6, y: 36.2, w: 25.8, h: 4.0 })}
          </ClippedRect>
        </g>
      );

    case 'retro': // Arcade: true 8-bit pixel-stepped pawn
      return (
        <g shapeRendering="crispEdges">
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M19 9h7v2h2v5h-2v2h2v2H17v-2h2v-2h-2v-5h2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="19" y="10" width="5" height="1" fill={sheen} opacity="0.34" />
            <rect x="21" y="12" width="3" height="2" fill={sheen} opacity="0.68" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M18 20h9v5h2v4h2v5H14v-5h2v-4h2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="25" y="21" width="2" height="12" fill="#090314" opacity="0.24" />
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b1" x={12} y={34} width={21} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="28" y="34" width="5" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="p_b2" x={10} y={37} width={25} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="37" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </g>
      );

    case 'monochrome_bold': // Venom: sleek serpent-droplet dome, swept crescent collar, concave torso & curved predator plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="p_head"
            d="M22.5 8.2c-3.0 2.0-4.2 5.2-3.2 8.4h6.4c1.0-3.2-.2-6.4-3.2-8.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.2c2.0 2.2 2.8 5.2 1.8 8.4h1.4c1.0-3.2-.2-6.4-3.2-8.4z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="p_collar"
            d="M16.0 17.8c2.2-1.2 10.8-1.2 13.0 0-.4 1.1-1.3 1.6-2.5 1.6h-8.0c-1.2 0-2.1-.5-2.5-1.6z"
            fill={fillRef}
            stroke={st}
            sw={collarSw}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M18.8 19.4c-.3 4.8-1.6 9.6-4.0 14.4h15.4c-2.4-4.8-3.7-9.6-4.0-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 19.4h2.4c.3 4.8 1.6 9.6 4.0 14.4h-4.8c-.9-4.6-1.4-9.4-1.6-14.4z" fill={sh} />
            <path d="M22.5 23.2c1.2 1.8 1.4 3.4 0 5.0-1.4-1.6-1.2-3.2 0-5.0z" fill={inner} />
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

    case 'celestial': // Celestial: astral orb head, tilted astrolabe collar ring & flared comet skirt (5-pt star)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={12.2} r={4.0} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.5 8.4a4.0 4.0 0 0 1 0 7.6c1.3-1.0 1.9-2.4 1.9-3.8s-.6-2.8-1.9-3.8z" fill={sh} />
            <circle cx="22.5" cy="12.2" r="1.15" fill={inner} />
          </ClippedCircle>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={17.8} rx={6.6} ry={1.65} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M19.0 19.4c-.3 4.8-2.0 9.6-5.2 14.4h17.4c-3.2-4.8-4.9-9.6-5.2-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 19.4h2.2c.3 4.8 2.0 9.6 5.2 14.4h-5.0c-1.2-4.6-2.0-9.4-2.4-14.4z" fill={sh} />
            <path d={star5Path(22.5, 27.2, 2.3, 1.0)} fill={inner} opacity="0.88" />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b1" d="M12.0 33.8h21.0l1.6 3.0H10.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.2 33.8h4.8l1.6 3.0h-5.0z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b2" x={9.8} y={36.8} width={25.4} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.8, y: 36.8, w: 25.4, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'orbital_horizon': // Orbital: sleek starfleet probe with telemetry visor, ring collar & thruster fuselage
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <line x1="22.5" y1="8.0" x2="22.5" y2="11.0" stroke={st} strokeWidth={thinBorder(sw, 0.9)} />
          <ClippedCircle uid={uid} part="p_ant" cx={22.5} cy={7.2} r={1.2} fill={inner} stroke={st} sw={thinBorder(sw, 0.8)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="p_head" cx={22.5} cy={14.6} r={4.1} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.5 10.7a4.1 4.1 0 0 1 0 7.8c1.3-1.0 1.9-2.5 1.9-3.9s-.6-2.9-1.9-3.9z" fill={sh} />
            <path d="M19.6 14.4h5.8" stroke={inner} strokeWidth={cutoutSw * 1.25} />
          </ClippedCircle>
          <ClippedEllipse uid={uid} part="p_collar" cx={22.5} cy={20.0} rx={6.2} ry={1.45} fill={fillRef} stroke={st} sw={collarSw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="p_body"
            d="M18.6 21.4h7.8l3.6 12.8H15.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.8 21.4h2.6l3.6 12.8h-4.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="p_b1" d="M12.4 34.2h20.2l1.6 2.6H10.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.2 34.2h4.4l1.6 2.6h-4.8z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="p_b2" x={10.2} y={36.8} width={24.6} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 10.2, y: 36.8, w: 24.6, h: 3.4 })}
          </ClippedRect>
        </g>
      );
  }
}

/* ================================================================== */
/*  ROOKS                                                              */
/* ================================================================== */

export function renderThemedRookB(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  switch (set as ThemedGroupBId) {
    case 'emerald_gem': // Jade: upturned pagoda-tiered roof keep, smooth jade trunk & curved cloud-scroll foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M11.0 12.2c2.2 0 4.2-.8 5.2-2.6h3.2v2.4h6.2V9.6h3.2c1.0 1.8 3.0 2.6 5.2 2.6l-2.6 4.6H13.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.6 9.6h3.2c1.0 1.8 3.0 2.6 5.2 2.6l-2.6 4.6h-5.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_collar"
            d="M14.2 16.8h16.6c-.4 1.6-1.4 2.4-2.8 2.4H17.0c-1.4 0-2.4-.8-2.8-2.4z"
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M16.2 19.2h12.6l1.4 14.6H14.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 19.2h4.6l1.4 14.6h-5.2z" fill={sh} />
            <rect x="20.4" y="23.2" width="4.2" height="6.4" rx="1.2" fill="none" stroke={inner} strokeWidth={cutoutSw} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_b1"
            d="M11.6 33.8h21.8c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H11.2c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 33.8h4.6c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-5.0c1.0-1.8 1.0-4.4 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'classic': // Granite: carved stone battlement tower with curved torus collar, concave shaft & chamfered plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M11.6 10.6c0-.8.6-1.2 1.4-1.2h2.8v3.0h4.0V9.4h5.4v3.0h4.0V9.4h2.8c.8 0 1.4.4 1.4 1.2v6.0H11.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.2 9.4h2.8c.8 0 1.4.4 1.4 1.2v6.0h-5.0v-4.2h.8z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={18.0} rx={9.4} ry={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.94)} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.8 19.4c-.2 4.8-1.0 9.6-2.4 14.4h20.2c-1.4-4.8-2.2-9.6-2.4-14.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M23.4 19.4h6.8c.2 4.8 1.0 9.6 2.4 14.4h-6.4c-.9-4.8-1.8-9.6-2.8-14.4z" fill={sh} />
            <polygon points="22.5,23.2 24.4,26.4 22.5,29.6 20.6,26.4" fill={inner} opacity="0.9" />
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

    case 'gold': // Throne: imperial crenellated bastion with jewel crest & broad royal plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M10.8 9.2h4.4v3.4h4.2V9.2h6.2v3.4h4.2V9.2h4.4l-1.6 7.4H12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.8 9.2h4.4l-1.6 7.4h-4.8l2.0-4.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_collar" d="M14.0 16.6h17.0l-1.4 2.6H15.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M15.4 19.2h14.2c.4 4.8 1.6 9.6 3.2 14.2H12.2c1.6-4.6 2.8-9.4 3.2-14.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 19.2h5.4c.4 4.8 1.6 9.6 3.2 14.2h-6.0c-1.1-4.6-2.0-9.4-2.6-14.2z" fill={sh} />
            <path d="M22.5 22.8l2.4 3.4-2.4 3.4-2.4-3.4z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d="M10.6 33.4h23.8l1.6 2.8H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.2 33.4h5.2l1.6 2.8h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b2" x={8.8} y={36.2} width={27.4} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.2, w: 27.4, h: 4.0 })}
          </ClippedRect>
        </g>
      );

    case 'retro': // Arcade: true 8-bit pixel turret
      return (
        <g shapeRendering="crispEdges">
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M12 9h4v3h4V9h5v3h4V9h4v7H12z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="13" y="10" width="3" height="1" fill={sheen} opacity="0.34" />
            <rect x="30" y="9" width="3" height="7" fill="#090314" opacity="0.22" />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_collar" x={14} y={16} width={17} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges" />
          <ClippedRect uid={uid} part="r_body" x={15} y={19} width={15} height={15} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="27" y="19" width="3" height="15" fill="#090314" opacity="0.24" />
            <rect x="21" y="23" width="3" height="6" fill={inner} />
          </ClippedRect>
          <ClippedRect uid={uid} part="r_b1" x={11} y={34} width={23} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="28" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="r_b2" x={9} y={37} width={27} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="37" width="7" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </g>
      );

    case 'monochrome_bold': // Venom: swept cobra-hood parapet with smooth U-notches, concave tower & curved predator plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M11.2 9.4c1.4 0 2.6 1.2 3.4 3.0h3.0c.8-2.0 1.8-3.0 3.0-3.0h3.8c1.2 0 2.2 1.0 3.0 3.0h3.0c.8-1.8 2.0-3.0 3.4-3.0l-1.4 7.4H12.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M27.4 12.4h3.0c.8-1.8 2.0-3.0 3.4-3.0l-1.4 7.4h-5.8z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={18.1} rx={9.0} ry={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.94)} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.4 19.5c-.2 4.8-1.0 9.6-2.4 14.3h21.0c-1.4-4.7-2.2-9.5-2.4-14.3z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.6 19.5h6.0c.2 4.8 1.0 9.6 2.4 14.3h-6.0c-1.0-4.6-1.8-9.4-2.4-14.3z" fill={sh} />
            <path d="M22.5 22.0c1.6 2.2 1.8 4.4 0 6.6-1.8-2.2-1.6-4.4 0-6.6z" fill={inner} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="r_b1"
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

    case 'celestial': // Celestial: astral observatory turret with astrolabe ring & 5-pt star port
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M12.4 10.6h3.8v2.8h4.2V9.4h4.2v4.0h4.2v-2.8h3.8v6.2H12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 10.6h3.8v6.2h-4.8v-3.4h1.0z" fill={sh} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="r_collar" cx={22.5} cy={18.2} rx={10.2} ry={1.65} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M15.2 19.8h14.6l2.0 14.0H13.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.0 19.8h4.8l2.0 14.0h-5.6z" fill={sh} />
            <path d={star5Path(22.5, 27.0, 2.7, 1.15)} fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d="M10.8 33.8h23.4l1.4 3.0H9.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 33.8h5.2l1.4 3.0h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b2" x={9.0} y={36.8} width={27.0} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.8, w: 27.0, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'orbital_horizon': // Orbital: starfleet launch gantry bastion with twin sensor masts & core
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="r_top"
            d="M11.6 10.6h3.8v3.0h4.2V9.2h5.8v4.4h4.2v-3.0h3.8v6.6H11.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.6 10.6h3.8v6.6h-4.8v-3.6h1.0z" fill={sh} />
          </ClippedShape>
          <line x1="13.5" y1="7.2" x2="13.5" y2="10.6" stroke={inner} strokeWidth={cutoutSw * 1.15} />
          <line x1="31.5" y1="7.2" x2="31.5" y2="10.6" stroke={inner} strokeWidth={cutoutSw * 1.15} />
          <ClippedShape uid={uid} part="r_collar" d="M13.0 17.2h19.0l-1.8 2.4H14.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="r_wings"
            d="M14.2 26.8l-3.4 5.0h2.8zM30.8 26.8l3.4 5.0h-2.8z"
            strokeD="M14.2 26.8l-3.4 5.0h2.8M30.8 26.8l3.4 5.0h-2.8"
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.85)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="r_body"
            d="M14.8 19.6h15.4l2.0 14.6H12.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.2 19.6h5.0l2.0 14.6h-5.8z" fill={sh} />
            <path d="M22.5 23.0l2.6 4.0-2.6 4.0-2.6-4.0z" fill={inner} />
          </ClippedShape>
          <ClippedShape uid={uid} part="r_b1" d="M10.4 34.2h24.2l1.4 2.6H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 34.2h5.2l1.4 2.6h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="r_b2" x={8.8} y={36.8} width={27.4} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.8, w: 27.4, h: 3.4 })}
          </ClippedRect>
        </g>
      );
  }
}

/* ================================================================== */
/*  KNIGHTS (Left-Facing, Sculpted Jaw/Chin, Clean Face)               */
/* ================================================================== */

export function renderThemedKnightB(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  switch (set as ThemedGroupBId) {
    case 'emerald_gem': // Jade: flowing carved jade dragon-steed with smooth S-curved neck, jaw & cloud-scroll foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.2 9.0l-1.8-3.6 3.8 2.4 2.6-2.2 1.0 3.6c5.8 2.2 8.2 8.6 7.0 17.4l-.6 7.2H14.6c.5-4.8 3.0-8.6 6.8-11.4-2.0 1.8-4.8 2.6-7.8 2.2-1.8-.2-3.0-.9-3.2-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.3 4.8-2.7z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c5.2 2.2 7.6 8.6 6.4 17.4l-.6 7.2h-5.8c.8-7.6-.2-15.8 0-24.6z" fill={sh} />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
            <path d="M26.2 12.0c3.4 2.6 4.4 7.8 3.4 14.4" stroke={inner} strokeWidth={cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_b1"
            d="M11.6 33.8h21.8c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H11.2c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 33.8h4.6c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-5.0c1.0-1.8 1.0-4.4 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'classic': // Granite: sculpted limestone/basalt stallion with deep carved jaw & smooth chamfered stone plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 9.0l-1.8-3.6 3.8 2.4 2.6-2.2 1.0 3.6c5.6 2.4 8.0 8.6 7.0 17.4l-.6 7.2H14.6c.5-4.8 3.0-8.6 6.8-11.4-2.0 1.8-4.8 2.6-7.8 2.2-1.8-.2-3.0-.9-3.2-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.3 4.6-2.7z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c5.0 2.4 7.4 8.6 6.4 17.4l-.6 7.2h-5.8c.8-7.6-.2-15.8 0-24.6z" fill={sh} />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
            <path d="M26.6 11.6c3.0 2.4 4.2 6.8 3.6 12.6" stroke={inner} strokeWidth={cutoutSw} fill="none" opacity="0.82" />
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

    case 'gold': // Throne: proud curved royal charger with plumed mane & diamond inlay
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.4 9.0l-1.8-3.6 3.8 2.4 2.6-2.2 1.0 3.6c5.8 2.4 7.8 9.0 6.4 17.2l-.4 7.0H14.8c.5-4.8 3.0-8.4 6.6-11.2-2.0 1.8-4.8 2.5-7.6 2.1-1.7-.2-2.9-.9-3.1-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.8-2.2 4.7-2.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.0 9.2c5.2 2.4 7.2 8.8 5.8 17.0l-.4 7.2h-5.8c.8-7.6-.2-15.6.4-24.2z" fill={sh} />
            <circle cx="15.8" cy="14.2" r="1.15" fill={inner} />
            <path d="M26.6 11.6c3.2 2.8 4.2 7.6 3.2 14.0" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
            <path d="M22.0 28.0l1.6 2.2-1.6 2.2-1.6-2.2z" fill={inner} opacity="0.88" />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d="M10.6 33.4h23.8l1.6 2.8H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.2 33.4h5.2l1.6 2.8h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b2" x={8.8} y={36.2} width={27.4} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.2, w: 27.4, h: 4.0 })}
          </ClippedRect>
        </g>
      );

    case 'retro': // Arcade: crisp 8-bit pixel stallion
      return (
        <g shapeRendering="crispEdges">
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M19 6h3v3h3V6h3v3h3v3h2v7h2v7h-2v8H15v-6h3v-4h3v-2h-5v1h-6v-4h2v-3h3v-3h3z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="29" y="13" width="6" height="21" fill="#090314" opacity="0.24" />
            <rect x="14" y="12" width="3" height="1" fill={sheen} opacity="0.34" />
            <rect x="16" y="13" width="3" height="2" fill={inner} />
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b1" x={11} y={34} width={23} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="28" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="n_b2" x={9} y={37} width={27} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="37" width="7" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </g>
      );

    case 'monochrome_bold': // Venom: sinuous cobra-hooded predator war-steed with swept curved fins & smooth jaw
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.0 8.8l-1.5-3.4 3.5 2.2 2.6-2.0.8 3.4c3.0.7 5.2 1.8 6.4 3.4-1.2.4-2.2 1.0-3.0 1.8 2.0.6 3.5 1.8 4.4 3.2-1.2.4-2.2 1.0-2.8 2.0 1.5 1.0 2.6 2.4 2.8 4.2-.8 3.6-1.0 7.0-.6 10.2H14.8c.7-4.6 3.0-8.2 6.8-11.0-2.0 1.4-4.6 2.0-7.4 1.6-1.8-.2-3.0-1.0-3.2-2.0-.1-.4.2-.8.8-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.8-4.0 5.4-5.8 1.0-1.2 2.2-2.0 3.7-2.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c3.2.7 5.6 1.8 6.8 3.4-1.2.4-2.2 1.0-3.0 1.8 2.0.6 3.5 1.8 4.4 3.2-1.2.4-2.2 1.0-2.8 2.0 1.5 1.0 2.6 2.4 2.8 4.2-.8 3.6-1.0 7.0-.6 10.2h-5.8c.8-7.4-.6-15.6-1.8-24.8z" fill={sh} />
            <path d="M14.8 14.6c1.4-.9 2.8-1.2 4.0-.8" stroke={inner} strokeWidth={cutoutSw * 1.25} fill="none" />
            <path d="M26.0 11.8c3.0 2.6 4.0 7.4 3.2 14.2" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="n_b1"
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

    case 'celestial': // Celestial: Pegasus astral steed with swept celestial wing crest & clean jaw
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M20.8 9.0l-1.8-3.6 3.8 2.4 2.6-2.2 1.0 3.6c3.8 1.8 6.0 5.0 6.8 9.0 2.4-2.4 4.0-5.2 4.2-8.0.4 5.2-1.2 10.2-4.2 13.6l.4 10.0H14.8c.5-4.8 3.0-8.4 6.6-11.2-2.0 1.8-4.8 2.5-7.6 2.1-1.7-.2-2.9-.9-3.1-2.0-.1-.4.2-.8.7-1.0-1.6.1-3.0-.5-3.1-1.9-.1-1.4 1.2-3.2 3.2-5.2 2.0-2.0 3.6-4.0 5.2-5.8 1.2-1.4 2.6-2.2 4.1-2.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.8 9.2c3.8 1.8 6.0 5.0 6.8 9.0 2.4-2.4 4.0-5.2 4.2-8.0.4 5.2-1.2 10.2-4.2 13.6l.4 10.0h-6.4c.8-7.8-.2-16.0-.8-24.6z" fill={sh} />
            <circle cx="15.6" cy="14.2" r="1.15" fill={inner} />
            <path d="M26.8 17.4c3.2-1.2 5.6-3.0 7.4-5.4M27.2 21.4c2.6-.8 4.8-2.2 6.0-4.0" stroke={inner} strokeWidth={cutoutSw} fill="none" />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d="M10.8 33.8h23.4l1.4 3.0H9.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 33.8h5.2l1.4 3.0h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b2" x={9.0} y={36.8} width={27.0} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.8, w: 27.0, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'orbital_horizon': // Orbital: sleek aerodynamic starfighter interceptor Knight
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="n_body"
            d="M21.2 9.0l2.8-4.2 2.6 4.2 6.2 6.0-1.6 11.4.8 7.8H14.8l5.4-10.2-6.2.4-4.2-2.0 4.6-7.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.0 4.8l2.6 4.2 6.2 6.0-1.6 11.4.8 7.8h-5.6c.4-8.8-.6-18.8-2.4-29.4z" fill={sh} />
            <path d="M15.4 15.0l4.6-1.3-2.1 3.1z" fill={inner} />
            <path d="M25.6 14.8l8.2-5.2-1.8 10.4" stroke={inner} strokeWidth={cutoutSw * 1.15} fill="none" />
            <circle cx="25.8" cy="21.0" r="1.15" fill={inner} />
          </ClippedShape>
          <ClippedShape uid={uid} part="n_b1" d="M11.6 34.2h22.6l1.4 2.6H10.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 34.2h5.2l1.4 2.6h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="n_b2" x={9.2} y={36.8} width={26.6} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.8, w: 26.6, h: 3.4 })}
          </ClippedRect>
        </g>
      );
  }
}

/* ================================================================== */
/*  BISHOPS                                                            */
/* ================================================================== */

export function renderThemedBishopB(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  switch (set as ThemedGroupBId) {
    case 'emerald_gem': // Jade: smooth carved jade lotus-bud mitre, ruyi collar & cloud-scroll foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.9} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 7.8c-5.6 3.6-6.8 9.8-4.8 15.2h9.6c2.0-5.4.8-11.6-4.8-15.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.8c3.6 4.4 4.2 9.8 2.4 15.2h2.4c2.0-5.4.8-11.6-4.8-15.2z" fill={sh} />
            <path d="M25.2 11.8l-4.6 4.6" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_collar"
            d="M15.4 24.4c2.2-1.4 4.6-.8 7.1-.8s4.9-.6 7.1.8c-.4 1.1-1.4 1.5-2.8 1.5h-8.6c-1.4 0-2.4-.4-2.8-1.5z"
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="b_body"
            d="M17.2 26.0c-.3 2.6-1.4 5.2-3.2 7.8h17.0c-1.8-2.6-2.9-5.2-3.2-7.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 26.0h3.6c.3 2.6 1.4 5.2 3.2 7.8h-5.0c-1.0-2.5-1.5-5.1-1.8-7.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_b1"
            d="M11.6 33.8h21.8c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H11.2c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M28.8 33.8h4.6c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-5.0c1.0-1.8 1.0-4.4 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'classic': // Granite: honed carved stone almond mitre, curved collar & smooth chamfered stone plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.85} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.0c-5.4 3.4-6.6 9.4-4.6 14.8h9.2c2.0-5.4.8-11.4-4.6-14.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c3.6 4.4 4.2 9.4 2.4 14.8h2.2c2.0-5.4.8-11.4-4.6-14.8z" fill={sh} />
            <path d="M25.2 12.0l-4.6 4.6" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.2} rx={7.0} ry={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.94)} />
          <ClippedShape
            uid={uid}
            part="b_body"
            d="M16.8 25.6c-.3 2.8-1.4 5.4-3.4 8.2h18.2c-2.0-2.8-3.1-5.4-3.4-8.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.6h4.0c.3 2.8 1.4 5.4 3.4 8.2h-5.2c-1.1-2.7-1.8-5.4-2.2-8.2z" fill={sh} />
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

    case 'gold': // Throne: sovereign jeweled Bishop mitre & flared royal plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.6} r={1.95} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 7.8c-5.8 3.6-7.0 9.6-4.8 15.0h9.6c2.2-5.4 1.0-11.4-4.8-15.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.8c3.6 4.4 4.2 9.6 2.4 15.0h2.4c2.2-5.4 1.0-11.4-4.8-15.0z" fill={sh} />
            <path d="M25.2 11.6l-4.8 4.8" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.1} rx={7.2} ry={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.94)} />
          <ClippedShape
            uid={uid}
            part="b_body"
            d="M16.8 25.6c-.3 2.8-1.4 5.4-3.6 7.8h18.6c-2.2-2.4-3.3-5.0-3.6-7.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.6h4.0c.3 2.8 1.4 5.4 3.6 7.8h-5.4c-1.1-2.5-1.8-5.1-2.2-7.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d="M10.8 33.4h23.4l1.6 2.8H9.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.2 33.4h5.0l1.6 2.8h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="b_b2" x={9.0} y={36.2} width={27.0} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.2, w: 27.0, h: 4.0 })}
          </ClippedRect>
        </g>
      );

    case 'retro': // Arcade: true 8-bit pixel Bishop
      return (
        <g shapeRendering="crispEdges">
          <ClippedRect uid={uid} part="b_fin" x={21} y={4} width={3} height={3} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering="crispEdges" />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M19 7h7v3h2v8h-2v4h-7v-4h-2v-8h2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="25" y="10" width="3" height="12" fill="#090314" opacity="0.24" />
            <rect x="19" y="8" width="2" height="5" fill={sheen} opacity="0.34" />
            <path d="M24 11h-2v2h-2v2h2v-2h2z" fill={inner} />
          </ClippedShape>
          <ClippedRect uid={uid} part="b_collar" x={16} y={22} width={13} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges" />
          <ClippedRect uid={uid} part="b_body" x={15} y={25} width={15} height={9} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="27" y="25" width="3" height="9" fill="#090314" opacity="0.24" />
          </ClippedRect>
          <ClippedRect uid={uid} part="b_b1" x={11} y={34} width={23} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="28" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="b_b2" x={9} y={37} width={27} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="37" width="7" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </g>
      );

    case 'monochrome_bold': // Venom: sleek hooded serpent-mitre with curved venom slit & curved predator plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.8} r={1.8} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 8.0c-5.4 3.4-6.4 9.4-4.4 15.0h8.8c2.0-5.6 1.0-11.6-4.4-15.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 8.0c3.4 4.4 4.0 9.6 2.2 15.0h2.2c2.0-5.6 1.0-11.6-4.4-15.0z" fill={sh} />
            <path d="M25.4 12.0c-1.8 1.2-3.4 2.8-4.8 4.6" stroke={inner} strokeWidth={cutoutSw * 1.4} fill="none" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.2} rx={7.0} ry={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.94)} />
          <ClippedShape
            uid={uid}
            part="b_body"
            d="M16.8 25.6c-.3 2.8-1.4 5.4-3.4 8.2h18.2c-2.0-2.8-3.1-5.4-3.4-8.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.6h4.0c.3 2.8 1.4 5.4 3.4 8.2h-5.2c-1.1-2.7-1.8-5.4-2.2-8.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="b_b1"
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

    case 'celestial': // Celestial: astral beacon mitre with tilted astrolabe ring collar
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.4} r={1.85} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 7.6c-5.4 3.4-6.6 9.4-4.6 14.8h9.2c2.0-5.4.8-11.4-4.6-14.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.6c3.6 4.4 4.2 9.4 2.4 14.8h2.2c2.0-5.4.8-11.4-4.6-14.8z" fill={sh} />
            <path d="M25.0 11.4l-4.4 4.4" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.0} rx={8.4} ry={1.8} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} />
          <ClippedShape
            uid={uid}
            part="b_body"
            d="M16.8 25.8c-.3 2.8-1.4 5.4-3.4 8.0h18.2c-2.0-2.6-3.1-5.2-3.4-8.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.8h4.0c.3 2.8 1.4 5.4 3.4 8.0h-5.2c-1.1-2.6-1.8-5.3-2.2-8.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d="M11.0 33.8h23.0l1.4 3.0H9.6z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 33.8h5.0l1.4 3.0h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="b_b2" x={9.2} y={36.8} width={26.6} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.8, w: 26.6, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'orbital_horizon': // Orbital: deep-space telemetry relay cone Bishop
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="b_fin" cx={22.5} cy={5.6} r={1.8} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape
            uid={uid}
            part="b_head"
            d="M22.5 7.6c-5.4 3.4-6.4 9.6-4.4 15.2h8.8c2.0-5.6 1.0-11.8-4.4-15.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M22.5 7.6c3.4 4.4 4.0 9.8 2.2 15.2h2.2c2.0-5.6 1.0-11.8-4.4-15.2z" fill={sh} />
            <path d="M25.0 11.4l-4.4 4.4" stroke={inner} strokeWidth={cutoutSw * 1.4} />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="b_collar" cx={22.5} cy={24.2} rx={7.6} ry={1.65} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} />
          <ClippedShape
            uid={uid}
            part="b_body"
            d="M16.6 25.8h11.8l2.8 8.4H13.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 25.8h4.2l2.8 8.4h-5.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="b_b1" d="M11.2 34.2h22.6l1.4 2.6H9.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.0 34.2h4.8l1.4 2.6h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="b_b2" x={9.4} y={36.8} width={26.2} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 36.8, w: 26.2, h: 3.4 })}
          </ClippedRect>
        </g>
      );
  }
}

/* ================================================================== */
/*  QUEENS                                                             */
/* ================================================================== */

export function renderThemedQueenB(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  switch (set as ThemedGroupBId) {
    case 'emerald_gem': // Jade: East-Asian upturned cloud-scroll Queen crown & ceremonial seal foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M9.8 12.6c1.6 3.6 3.2 7.4 4.6 11.2h16.2c1.4-3.8 3.0-7.6 4.6-11.2-2.0 1.4-3.6 2.8-5.0 4.6-1.0-2.4-1.8-4.8-2.4-7.2-1.8 2.2-3.4 4.4-5.3 6.2-1.9-1.8-3.5-4.0-5.3-6.2-.6 2.4-1.4 4.8-2.4 7.2-1.4-1.8-3.0-3.2-5.0-4.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.2 12.4c.6-0.8 1.1-1.6 1.6-2.4.6 2.4 1.4 4.8 2.4 7.2 1.4-1.8 3.0-3.2 5.0-4.6-1.6 3.6-3.2 7.4-4.6 11.2h-5.8c.9-3.9 1.3-7.7 1.4-11.4z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_orb1" cx={9.4} cy={11.2} r={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb2" cx={17.2} cy={8.6} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb3" cx={22.5} cy={7.0} r={1.65} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb4" cx={27.8} cy={8.6} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb5" cx={35.6} cy={11.2} r={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape uid={uid} part="q_body" d="M14.6 23.8h15.8l2.2 10.0H12.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 23.8h4.8l2.2 10.0h-5.6z" fill={sh} />
            <circle cx="22.5" cy="28.8" r="1.75" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.15} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_b1"
            d="M11.2 33.8h22.6c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H10.8c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.0 33.8h4.8c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-5.2c1.0-1.8 1.0-4.4 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'classic': // Granite: smooth arched 5-point stone coronet, curved waist & chamfered stone plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.2 12.6c1.4 3.8 2.8 7.6 4.2 11.2h16.2c1.4-3.6 2.8-7.4 4.2-11.2-1.8 2.0-3.4 4.0-5.0 6.2-.6-3.2-1.4-6.2-2.2-9.2-1.2 2.8-2.4 5.6-3.4 8.2-.4-3.2-1.0-6.4-1.7-9.6-.7 3.2-1.3 6.4-1.7 9.6-1.0-2.6-2.2-5.4-3.4-8.2-.8 3.0-1.6 6.0-2.2 9.2-1.6-2.2-3.2-4.2-5.0-6.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.0 13.4c.6-1.3 1.1-2.5 1.6-3.8.8 3.0 1.6 6.0 2.2 9.2 1.6-2.2 3.2-4.2 5.0-6.2-1.4 3.8-2.8 7.6-4.2 11.2h-5.8c.7-3.5 1.1-7.0 1.2-10.4z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_orb3" cx={22.5} cy={6.8} r={1.6} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.4 23.8c-.2 3.4-1.0 6.8-2.4 10.0h21.0c-1.4-3.2-2.2-6.6-2.4-10.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.6 23.8h5.0c.2 3.4 1.0 6.8 2.4 10.0h-5.8c-.8-3.2-1.4-6.5-1.6-10.0z" fill={sh} />
            <polygon points="22.5,26.4 24.3,29.0 22.5,31.6 20.7,29.0" fill={inner} opacity="0.9" />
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

    case 'gold': // Throne: ornate 5-pearl sovereign coronet & royal jeweled robe
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M9.8 13.0l4.6 10.8h16.2l4.6-10.8-5.4 6.4-2.0-9.4-3.4 8.4-1.9-10.2-1.9 10.2-3.4-8.4-2.0 9.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.2 13.8l1.6-3.8 2.0 9.4 5.4-6.4-4.6 10.8h-5.8c.7-3.4 1.1-6.8 1.4-10.0z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_orb1" cx={9.4} cy={11.6} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb2" cx={16.2} cy={8.6} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb3" cx={22.5} cy={7.0} r={1.7} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb4" cx={28.8} cy={8.6} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb5" cx={35.6} cy={11.6} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape uid={uid} part="q_body" d="M14.4 23.8h16.2l2.4 9.6H12.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 23.8h5.0l2.4 9.6h-5.8z" fill={sh} />
            <path d="M22.5 26.2l2.0 2.6-2.0 2.6-2.0-2.6z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d="M10.4 33.4h24.2l1.6 2.8H8.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 33.4h5.2l1.6 2.8h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="q_b2" x={8.6} y={36.2} width={27.8} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 36.2, w: 27.8, h: 4.0 })}
          </ClippedRect>
        </g>
      );

    case 'retro': // Arcade: true 8-bit pixel Queen crown
      return (
        <g shapeRendering="crispEdges">
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10 10h3v4h3V7h3v7h2V5h3v9h2V7h3v7h3v-4h3v7l-2 7H12l-2-7z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="31" y="10" width="4" height="14" fill="#090314" opacity="0.24" />
            <rect x="11" y="11" width="1" height="5" fill={sheen} opacity="0.34" />
            <rect x="21" y="18" width="3" height="3" fill={inner} />
          </ClippedShape>
          <ClippedRect uid={uid} part="q_body" x={13} y={24} width={19} height={10} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="24" width="3" height="10" fill="#090314" opacity="0.24" />
          </ClippedRect>
          <ClippedRect uid={uid} part="q_b1" x={10} y={34} width={25} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="q_b2" x={8} y={37} width={29} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="30" y="37" width="7" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </g>
      );

    case 'monochrome_bold': // Venom: sinuous 5-horn organic predator coronet & curved predator plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.0 12.2c1.4 3.8 2.8 7.8 4.4 11.6h16.2c1.6-3.8 3.0-7.8 4.4-11.6-1.8 2.2-3.4 4.2-5.0 6.4-.6-3.2-1.4-6.4-2.2-9.4-1.2 2.8-2.4 5.6-3.4 8.2-.4-3.4-1.0-6.6-1.9-9.8-.9 3.2-1.5 6.4-1.9 9.8-1.0-2.6-2.2-5.4-3.4-8.2-.8 3.0-1.6 6.2-2.2 9.4-1.6-2.2-3.2-4.2-5.0-6.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.0 13.2c.6-1.3 1.2-2.6 1.8-4.0.8 3.0 1.6 6.2 2.2 9.4 1.6-2.2 3.2-4.2 5.0-6.4-1.4 3.8-2.8 7.8-4.4 11.6h-5.8c.7-3.6 1.1-7.2 1.2-10.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_body"
            d="M14.4 23.8c-.2 3.4-1.0 6.8-2.4 10.0h21.0c-1.4-3.2-2.2-6.6-2.4-10.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.6 23.8h5.0c.2 3.4 1.0 6.8 2.4 10.0h-5.8c-.8-3.2-1.4-6.5-1.6-10.0z" fill={sh} />
            <path d="M22.5 26.0c1.4 2.0 1.6 3.8 0 5.6-1.6-1.8-1.4-3.6 0-5.6z" fill={inner} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="q_b1"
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

    case 'celestial': // Celestial: 5-star radiant celestial coronet + ringed robe
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.2 13.0l4.4 10.8h15.8l4.4-10.8-5.2 6.0-2.0-9.2-3.4 8.2-1.7-9.8-1.7 9.8-3.4-8.2-2.0 9.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.2 13.6l1.4-3.8 2.0 9.2 5.2-6.0-4.4 10.8h-5.6c.7-3.4 1.1-6.8 1.4-10.2z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="q_orb1" cx={9.8} cy={11.6} r={1.4} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb2" cx={16.4} cy={8.8} r={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb3" cx={22.5} cy={7.0} r={1.7} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb4" cx={28.6} cy={8.8} r={1.45} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb5" cx={35.2} cy={11.6} r={1.4} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape uid={uid} part="q_body" d="M14.6 23.8h15.8l2.4 10.0H12.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 23.8h4.8l2.4 10.0h-5.6z" fill={sh} />
          </ClippedShape>
          <ellipse cx="22.5" cy="24.2" rx="9.4" ry="1.5" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.1} />
          <ClippedShape uid={uid} part="q_b1" d="M10.6 33.8h23.8l1.6 3.0H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.2 33.8h5.2l1.6 3.0h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="q_b2" x={8.8} y={36.8} width={27.4} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.8, w: 27.4, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'orbital_horizon': // Orbital: ringed exoplanet sovereign Queen
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="q_crown"
            d="M10.6 12.6l4.2 10.2h15.4l4.2-10.2-5.2 5.6-2.2-8.4-4.5 7.2-4.5-7.2-2.2 8.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.8 12.0l1.2-2.2 2.2 8.4 5.2-5.6-4.2 10.2h-5.6c.6-3.6 1.0-7.2 1.2-10.8z" fill={sh} />
          </ClippedShape>
          <ellipse cx="22.5" cy="22.8" rx="11.2" ry="2.2" transform="rotate(-10 22.5 22.8)" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.2} />
          <ClippedCircle uid={uid} part="q_orb1" cx={10.2} cy={11.4} r={1.4} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb2" cx={16.4} cy={8.4} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <circle cx="22.5" cy="14.4" r="1.6" fill={inner} />
          <ClippedCircle uid={uid} part="q_orb4" cx={28.6} cy={8.4} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedCircle uid={uid} part="q_orb5" cx={34.8} cy={11.4} r={1.4} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} />
          <ClippedShape uid={uid} part="q_body" d="M14.8 24.6h15.4l2.4 9.6H12.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.4 24.6h4.8l2.4 9.6h-5.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="q_b1" d="M10.4 34.2h24.2l1.4 2.6H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 34.2h5.2l1.4 2.6h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="q_b2" x={8.8} y={36.8} width={27.4} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.8, w: 27.4, h: 3.4 })}
          </ClippedRect>
        </g>
      );
  }
}

/* ================================================================== */
/*  KING BODIES                                                        */
/* ================================================================== */

export function renderThemedKingBodyB(p: PieceRenderProps): React.ReactNode {
  const { uid, set, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  switch (set as ThemedGroupBId) {
    case 'emerald_gem': // Jade: smooth ceremonial East-Asian robes, seal collar & curved cloud-scroll foot
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M14.0 23.6c-4.4-2.8-6.0-8.6-2.8-11.8 3.2-3.2 7.8-.6 11.3 2.2 3.5-2.8 8.1-5.4 11.3-2.2 3.2 3.2 1.6 9.0-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.6 11.6c2.6-1.2 5.4-1.6 7.2.2 3.2 3.2 1.6 9.0-2.8 11.8h-5.8c1.2-3.8 1.6-8.0 1.4-12.0z" fill={sh} />
            <circle cx="22.5" cy="17.8" r="1.75" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.15} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_body" d="M14.6 23.8h15.8l2.2 10.0H12.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 23.8h4.8l2.2 10.0h-5.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_b1"
            d="M11.2 33.8h22.6c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H10.8c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M29.0 33.8h4.8c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-5.2c1.0-1.8 1.0-4.4 0-6.4z" fill={sh} />
          </ClippedShape>
        </g>
      );

    case 'classic': // Granite: sculpted curved limestone crown arches, concave shaft & smoothly chamfered stone plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M14.2 23.8c-4.2-2.6-5.8-8.4-2.8-11.8 3.0-3.4 7.6-2.0 11.1-.6 3.5-1.4 8.1-2.8 11.1.6 3.0 3.4 1.4 9.2-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.6 10.6c2.6-.6 5.2-.4 7.0 1.4 3.0 3.4 1.4 9.2-2.8 11.8h-5.6c1.2-4.2 1.6-8.6 1.4-13.2z" fill={sh} />
            <polygon points="22.5,14.2 24.4,17.2 22.5,20.2 20.6,17.2" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.4 23.8c-.2 3.4-1.0 6.8-2.4 10.0h21.0c-1.4-3.2-2.2-6.6-2.4-10.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.6 23.8h5.0c.2 3.4 1.0 6.8 2.4 10.0h-5.8c-.8-3.2-1.4-6.5-1.6-10.0z" fill={sh} />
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

    case 'gold': // Throne: broad imperial sovereign arches, jeweled sash & broad royal plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M14.0 23.6c-4.6-2.8-6.4-9.0-3.0-12.4 3.4-3.4 8.0-.4 11.5 2.4 3.5-2.8 8.1-5.8 11.5-2.4 3.4 3.4 1.6 9.6-3.0 12.4z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.6 11.4c2.6-1.4 5.5-1.9 7.4-.2 3.4 3.4 1.6 9.6-3.0 12.4h-5.8c1.2-4.0 1.6-8.1 1.4-12.2z" fill={sh} />
            <path d="M22.5 14.2l2.0 2.8-2.0 2.8-2.0-2.8z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_body" d="M14.4 23.8h16.2l2.4 9.6H12.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 23.8h5.0l2.4 9.6h-5.8z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d="M10.4 33.4h24.2l1.6 2.8H8.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 33.4h5.2l1.6 2.8h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="k_b2" x={8.6} y={36.2} width={27.8} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.6, y: 36.2, w: 27.8, h: 4.0 })}
          </ClippedRect>
        </g>
      );

    case 'retro': // Arcade: true 8-bit pixel King body
      return (
        <g shapeRendering="crispEdges">
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M11 9h23v8l-3 7H14l-3-7z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
            shapeRendering="crispEdges"
          >
            <rect x="31" y="9" width="4" height="15" fill="#090314" opacity="0.24" />
            <rect x="12" y="10" width="3" height="3" fill={sheen} opacity="0.34" />
            <rect x="21" y="13" width="3" height="6" fill={inner} />
          </ClippedShape>
          <ClippedRect uid={uid} part="k_body" x={13} y={24} width={19} height={10} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="24" width="3" height="10" fill="#090314" opacity="0.24" />
          </ClippedRect>
          <ClippedRect uid={uid} part="k_b1" x={10} y={34} width={25} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="29" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="k_b2" x={8} y={37} width={29} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="30" y="37" width="7" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </g>
      );

    case 'monochrome_bold': // Venom: broad cobra-hood sovereign shoulders & curved predator plinth
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M14.0 23.6c-4.4-2.8-6.0-8.4-2.8-11.8 3.2-3.4 7.8-2.0 11.3-.6 3.5-1.4 8.1-2.8 11.3.6 3.2 3.4 1.6 9.0-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.6 10.6c2.6-.6 5.4-.5 7.2 1.2 3.2 3.4 1.6 9.0-2.8 11.8h-5.8c1.2-4.2 1.6-8.6 1.4-13.0z" fill={sh} />
            <path d="M22.5 13.6c1.6 2.2 1.8 4.4 0 6.8-1.8-2.4-1.6-4.6 0-6.8z" fill={inner} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_body"
            d="M14.4 23.6c-.2 3.4-1.0 6.8-2.4 10.2h21.0c-1.4-3.4-2.2-6.8-2.4-10.2z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M25.6 23.6h5.0c.2 3.4 1.0 6.8 2.4 10.2h-5.8c-.8-3.3-1.4-6.7-1.6-10.2z" fill={sh} />
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="k_b1"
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

    case 'celestial': // Celestial: astral sovereign shoulders & astrolabe collar ring (5-pt star)
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M14.2 23.6c-4.4-2.8-6.0-8.6-2.8-11.8 3.2-3.2 7.8-.6 11.1 2.2 3.3-2.8 7.9-5.4 11.1-2.2 3.2 3.2 1.6 9.0-2.8 11.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.6 11.6c2.6-1.2 5.2-1.6 7.0.2 3.2 3.2 1.6 9.0-2.8 11.8h-5.6c1.2-3.8 1.6-8.0 1.4-12.0z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_body" d="M14.6 24.0h15.8l2.4 9.8H12.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.6 24.0h4.8l2.4 9.8h-5.6z" fill={sh} />
            <path d={star5Path(22.5, 29.2, 2.4, 1.05)} fill={inner} opacity="0.88" />
          </ClippedShape>
          <ellipse cx="22.5" cy="24.2" rx="9.4" ry="1.5" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.1} />
          <ClippedShape uid={uid} part="k_b1" d="M10.6 33.8h23.8l1.6 3.0H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.2 33.8h5.2l1.6 3.0h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="k_b2" x={8.8} y={36.8} width={27.4} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.8, w: 27.4, h: 3.4 })}
          </ClippedRect>
        </g>
      );

    case 'orbital_horizon': // Orbital: starfleet flagship command core King body
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape
            uid={uid}
            part="k_shoulders"
            d="M13.8 9.4h17.4l4.2 6.0-4.4 8.6H14.0l-4.4-8.6z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M26.2 9.4h5.0l4.2 6.0-4.4 8.6h-5.6c.8-4.8 1.0-9.6.8-14.6z" fill={sh} />
            <path d="M18.6 15.6h7.8l-1.4 3.4h-5.0z" fill={inner} opacity="0.9" />
          </ClippedShape>
          <ClippedEllipse uid={uid} part="k_collar" cx={22.5} cy={24.2} rx={9.4} ry={1.55} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.92)} />
          <ClippedShape uid={uid} part="k_body" d="M14.8 25.6h15.4l2.4 8.6H12.4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M25.4 25.6h4.8l2.4 8.6h-5.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="k_b1" d="M10.4 34.2h24.2l1.4 2.6H9.0z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M29.4 34.2h5.2l1.4 2.6h-5.4z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="k_b2" x={8.8} y={36.8} width={27.4} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 8.8, y: 36.8, w: 27.4, h: 3.4 })}
          </ClippedRect>
        </g>
      );
  }
}

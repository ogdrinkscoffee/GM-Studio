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
import { ThemedGroupBId } from './themedPiecesB';
import { renderSculptedDuck } from './duckPiece';

function thinBorder(sw: number, scale: number = 1): number {
  return Math.max(1.0, Number((sw * scale).toFixed(2)));
}

/**
 * Subtle restrained royal crescent / 5-pt star inlay for royal variants (z, f, m, a)
 * without mimicking the King's elevated finial silhouette.
 */
function subtleRoyalInlayB(p: PieceRenderProps, cx: number, cy: number, r: number = 1.85): React.ReactNode {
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
 * Theme-matched pedestal/collar base for Group B Signature themes.
 */
export function themedBaseB(
  set: ThemedGroupBId,
  p: PieceRenderProps,
  opts: { collarY: number; skirtTopY: number; topW: number; botW: number; accentNode?: React.ReactNode }
): React.ReactNode {
  const { uid, fillRef, sw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);
  const { collarY, skirtTopY, topW, accentNode } = opts;
  const xL = 22.5 - topW / 2;

  switch (set) {
    case 'emerald_gem': // Jade: ruyi cloud collar + smooth jade trunk + curved cloud-scroll foot
      return (
        <>
          <ClippedShape
            uid={uid}
            part="vb_collar"
            d={`M${xL - 1.4} ${collarY + 1.0}c2.0-1.4 4.2-.8 6.4-.8s4.4-.6 6.4.8c-.4 1.1-1.4 1.5-2.6 1.5h-${(topW - 2.4).toFixed(1)}c-1.2 0-2.2-.4-2.6-1.5z`}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.94)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.2 2.6-1.4 5.2-3.2 7.8h${topW + 6.4}c-1.8-2.6-3.0-5.2-3.2-7.8z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${(topW / 2 - 1.1).toFixed(1)}c.2 2.6 1.4 5.2 3.2 7.8h-4.6c-.7-2.6-1.2-5.2-1.5-7.8z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="vb_base"
            d="M11.4 33.8h22.2c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8H11.0c-1.2 0-1.4-1.0-1.0-1.8h.6c-.8-.2-1.5-.8-1.6-1.8-.2-1.6.8-2.8 2.4-2.8z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path
              d="M28.4 33.8h5.2c1.6 0 2.6 1.2 2.4 2.8-.1 1.0-.8 1.6-1.6 1.8h.6c.4.8.2 1.8-1.0 1.8h-4.8c1.0-1.8 1.0-4.4 0-6.4z"
              fill={sh}
            />
          </ClippedShape>
        </>
      );

    case 'classic': // Granite: honed curved stone torus collar + concave skirt + smoothly chamfered plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.1}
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
            <path d={`M23.4 ${skirtTopY}h${(topW / 2 - 0.9).toFixed(1)}c.2 2.8 1.0 5.4 2.4 8.0h-4.6c-.6-2.6-1.0-5.3-1.3-8.0z`} fill={sh} />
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

    case 'gold': // Throne: ornate royal collar + flared gown + broad throne plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.0}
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
            d={`M${xL} ${skirtTopY}c-.3 2.6-1.4 5.2-3.4 7.6h${topW + 6.8}c-2.0-2.4-3.1-5.0-3.4-7.6z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${(topW / 2 - 1.1).toFixed(1)}c.3 2.6 1.4 5.2 3.4 7.6h-5.0c-.9-2.5-1.5-5.1-1.8-7.6z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d="M10.8 33.4h23.4l1.6 2.8H9.2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.4 33.4h5.8l1.6 2.8h-5.2z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="vb_b2" x={9.0} y={36.2} width={27.0} height={4.0} rx={1.8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.0, y: 36.2, w: 27.0, h: 4.0 })}
          </ClippedRect>
        </>
      );

    case 'monochrome_bold': // Venom: swept organic collar + concave chassis + smooth curved predator plinth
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
            d={`M${xL} ${skirtTopY}c-.2 2.8-1.0 5.4-2.4 8.0h${topW + 4.8}c-1.4-2.6-2.2-5.2-2.4-8.0z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${(topW / 2 - 1.1).toFixed(1)}c.2 2.8 1.0 5.4 2.4 8.0h-4.6c-.7-2.6-1.2-5.3-1.6-8.0z`} fill={sh} />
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
            <path d="M28.6 33.8h6.6c1.6 0 2.6 1.2 2.4 3.0-.2 2.0-1.0 3.4-2.8 3.4h-4.4c1.0-1.6 1.2-4.2 0-6.4z" fill={sh} />
          </ClippedShape>
        </>
      );

    case 'celestial': // Celestial: astrolabe halo collar + starlight flared skirt + smooth comet plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.1}
            rx={topW / 2 + 1.6}
            ry={1.65}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.92)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}c-.3 2.6-1.4 5.2-3.4 7.8h${topW + 6.8}c-2.0-2.6-3.1-5.2-3.4-7.8z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${(topW / 2 - 1.1).toFixed(1)}c.3 2.6 1.4 5.2 3.4 7.8h-4.8c-.8-2.6-1.4-5.2-1.8-7.8z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d="M11.0 33.8h23.0l1.4 3.0H9.6z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.4 33.8h5.6l1.4 3.0h-5.0z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="vb_b2" x={9.2} y={36.8} width={26.6} height={3.4} rx={1.7} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.2, y: 36.8, w: 26.6, h: 3.4 })}
          </ClippedRect>
        </>
      );

    case 'orbital_horizon': // Orbital: exoplanet ring collar + flagship hull + aerodynamic plinth
      return (
        <>
          <ClippedEllipse
            uid={uid}
            part="vb_collar"
            cx={22.5}
            cy={collarY + 1.2}
            rx={topW / 2 + 1.4}
            ry={1.6}
            fill={fillRef}
            stroke={st}
            sw={thinBorder(sw, 0.92)}
            join={join}
            cap={cap}
          />
          <ClippedShape
            uid={uid}
            part="vb_skirt"
            d={`M${xL} ${skirtTopY}h${topW}l2.8 8.4H${(xL - 2.8).toFixed(1)}z`}
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d={`M23.6 ${skirtTopY}h${(topW / 2 - 1.1).toFixed(1)}l2.8 8.4h-4.6c-.6-2.8-1.1-5.6-1.4-8.4z`} fill={sh} />
            {accentNode}
          </ClippedShape>
          <ClippedShape uid={uid} part="vb_b1" d="M11.2 34.2h22.6l1.4 2.6H9.8z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M28.4 34.2h5.4l1.4 2.6h-4.8z" fill={sh} />
          </ClippedShape>
          <ClippedRect uid={uid} part="vb_b2" x={9.4} y={36.8} width={26.2} height={3.4} rx={1.6} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            {plinthRightShade(p, { x: 9.4, y: 36.8, w: 26.2, h: 3.4 })}
          </ClippedRect>
        </>
      );

    case 'retro':
    default:
      return (
        <>
          <ClippedRect uid={uid} part="vb_collar" x={xL - 0.6} y={collarY} width={topW + 1.2} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges" />
          <ClippedRect uid={uid} part="vb_skirt" x={xL - 1.6} y={collarY + 3} width={topW + 3.2} height={8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x={xL + topW - 1.2} y={collarY + 3} width="2" height="8" fill="#090314" opacity="0.24" />
            {accentNode}
          </ClippedRect>
          <ClippedRect uid={uid} part="vb_b1" x={11} y={34} width={23} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="28" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
          <ClippedRect uid={uid} part="vb_b2" x={9} y={37} width={27} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
            <rect x="30" y="37" width="6" height="3" fill="#090314" opacity="0.22" />
          </ClippedRect>
        </>
      );
  }
}

export function renderThemedVariantB(type: PieceType, p: PieceRenderProps): React.ReactNode {
  const set = p.set as ThemedGroupBId;
  const { uid, fillRef, inner, sheen, sw, cutoutSw, isWhite, join, cap } = p;
  const st = themedStroke(p);
  const sh = themedFacetShadow(isWhite, set);

  // Retro 8-bit Pixel Sprite Set across ALL 8 variants (zero crosses)
  if (set === 'retro') {
    switch (type) {
      case 'e': // 8-bit Left-Facing Pixel Elephant
        return (
          <g shapeRendering="crispEdges">
            <ClippedRect uid={uid} part="e_howdah" x={19} y={6} width={7} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="19" y="7" width="5" height="1" fill={sheen} opacity="0.34" />
            </ClippedRect>
            <ClippedShape uid={uid} part="e_head" d="M16 9h13v3h3v7h-2v4H15v-5h-5v-2H8v-3h3v2h3v-4h2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="16" y="10" width="7" height="1" fill={sheen} opacity="0.34" />
              <rect x="29" y="13" width="2" height="10" fill="#090314" opacity="0.24" />
              <rect x="17" y="13" width="2" height="2" fill={inner} />
            </ClippedShape>
            <ClippedRect uid={uid} part="e_tusk" x={10} y={19} width={6} height={2} fill={isWhite ? '#ffffff' : '#fef08a'} stroke={st} sw={thinBorder(sw, 0.75)} join={join} cap={cap} shapeRendering="crispEdges" />
            <ClippedRect uid={uid} part="e_collar" x={15} y={23} width={15} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges" />
            <ClippedRect uid={uid} part="e_skirt" x={14} y={26} width={17} height={8} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="29" y="26" width="2" height="8" fill="#090314" opacity="0.24" />
            </ClippedRect>
            <ClippedRect uid={uid} part="e_b1" x={11} y={34} width={23} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="28" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
            </ClippedRect>
            <ClippedRect uid={uid} part="e_b2" x={9} y={37} width={27} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="30" y="37" width="6" height="3" fill="#090314" opacity="0.22" />
            </ClippedRect>
          </g>
        );
      case 'f': // 8-bit Pixel Ferz with subtle pixel royal crest
        return (
          <g shapeRendering="crispEdges">
            <ClippedRect uid={uid} part="f_fin" x={21} y={5} width={3} height={3} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering="crispEdges" />
            <ClippedShape uid={uid} part="f_crown" d="M18 8h9v3h2v8h-2v4h-9v-4h-2v-8h2z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="19" y="9" width="5" height="1" fill={sheen} opacity="0.34" />
              <rect x="27" y="9" width="2" height="14" fill="#090314" opacity="0.24" />
              <rect x="21" y="13" width="3" height="3" fill={inner} />
            </ClippedShape>
            {themedBaseB('retro', p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case 'c': // 8-bit Left-Facing Pixel Chancellor (Knight atop Pixel Rook)
        return (
          <g shapeRendering="crispEdges">
            <ClippedShape uid={uid} part="c_head" d="M18 5h3v2h3V5h3v3h3v6h2v5H15v-4h3v-2h-5v1H9v-3h2V9h3V7h4z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="18" y="6" width="3" height="1" fill={sheen} opacity="0.34" />
              <rect x="16" y="10" width="2" height="2" fill={inner} />
            </ClippedShape>
            <ClippedShape uid={uid} part="c_turret" d="M12 19h4v2h4v-2h5v2h4v-2h4v4H12z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="12" y="20" width="8" height="1" fill={sheen} opacity="0.34" />
            </ClippedShape>
            <ClippedRect uid={uid} part="c_skirt" x={14} y={23} width={17} height={11} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="29" y="23" width="2" height="11" fill="#090314" opacity="0.24" />
            </ClippedRect>
            <ClippedRect uid={uid} part="c_b1" x={11} y={34} width={23} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="28" y="34" width="6" height="3" fill="#090314" opacity="0.22" />
            </ClippedRect>
            <ClippedRect uid={uid} part="c_b2" x={9} y={37} width={27} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="30" y="37" width="6" height="3" fill="#090314" opacity="0.22" />
            </ClippedRect>
          </g>
        );
      case 'a': // 8-bit Pixel Archbishop
        return (
          <g shapeRendering="crispEdges">
            <ClippedRect uid={uid} part="a_fin" x={21} y={4} width={3} height={3} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering="crispEdges" />
            <ClippedShape uid={uid} part="a_mitre" d="M13 13h3v3h2v-6h2V7h5v3h2v6h2v-3h3v5h-3v4H16v-4h-3z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="20" y="8" width="4" height="1" fill={sheen} opacity="0.34" />
              <rect x="26" y="13" width="2" height="9" fill="#090314" opacity="0.24" />
              <path d="M24 11h-2v2h-2v2h2v-2h2z" fill={inner} />
            </ClippedShape>
            {themedBaseB('retro', p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case 'z': // 8-bit Pixel Amazon
        return (
          <g shapeRendering="crispEdges">
            <ClippedShape uid={uid} part="z_crown" d="M10 10h3v4h3V7h3v7h2V5h3v9h2V7h3v7h3v-4h3v7l-2 6H12l-2-6z" fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="11" y="11" width="4" height="1" fill={sheen} opacity="0.34" />
              <rect x="30" y="17" width="2" height="6" fill="#090314" opacity="0.24" />
              <rect x="21" y="17" width="3" height="3" fill={inner} />
            </ClippedShape>
            {themedBaseB('retro', p, {
              collarY: 23,
              skirtTopY: 26,
              topW: 15,
              botW: 22,
              accentNode: <rect x="21" y="28" width="3" height="3" fill={inner} />,
            })}
          </g>
        );
      case 'o': // 8-bit Pixel Cannon
        return (
          <g shapeRendering="crispEdges">
            <ClippedRect uid={uid} part="o_top" x={15} y={9} width={15} height={3} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="16" y="10" width="10" height="1" fill={sheen} opacity="0.34" />
            </ClippedRect>
            <ClippedRect uid={uid} part="o_body" x={17} y={12} width={11} height={11} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="26" y="13" width="2" height="10" fill="#090314" opacity="0.24" />
              <rect x="18" y="16" width="9" height="2" fill={inner} />
            </ClippedRect>
            {themedBaseB('retro', p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case 'm': // 8-bit Pixel Guard (clean T-visor slit, zero '+' cross)
        return (
          <g shapeRendering="crispEdges">
            <ClippedRect uid={uid} part="m_fin" x={21} y={6} width={3} height={4} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} shapeRendering="crispEdges" />
            <ClippedRect uid={uid} part="m_head" x={16} y={10} width={13} height={13} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap} shapeRendering="crispEdges">
              <rect x="17" y="11" width="7" height="1" fill={sheen} opacity="0.34" />
              <rect x="27" y="11" width="2" height="12" fill="#090314" opacity="0.24" />
              <rect x="18" y="14" width="9" height="2" fill={inner} />
              <rect x="21" y="16" width="3" height="5" fill={inner} />
            </ClippedRect>
            {themedBaseB('retro', p, { collarY: 23, skirtTopY: 26, topW: 13, botW: 20 })}
          </g>
        );
      case 'd': // 8-bit Left-Facing Pixel Duck
      default:
        return renderSculptedDuck(p);
    }
  }

  switch (type) {
    /* -------------------- ELEPHANT (Left-Facing, Sleek Theme-Tailored Bust) -------------------- */
    case 'e': {
      const tuskFill = isWhite ? '#ffffff' : '#f3ece0';
      const howdah =
        set === 'monochrome_bold'
          ? 'M18.6 9.5c1.1-2.4 2.0-3.2 3.9-3.2s2.8.8 3.9 3.2z'
          : 'M18.6 9.5l1.5-3.1h4.8l1.5 3.1z';
      const headPath =
        'M18.0 9.5C21.5 8.5 25.8 9.0 28.6 11.0C30.8 13.2 31.4 18.2 29.6 23.2H16.4C16.2 21.4 15.6 19.8 14.6 18.8C12.2 20.4 8.6 19.8 7.8 17.0C7.4 15.2 8.5 13.8 10.0 13.8C11.1 13.8 11.7 14.7 11.2 15.7C10.8 16.6 12.6 16.4 13.8 14.0C14.8 11.8 16.2 10.2 18.0 9.5Z';
      const smoothEar = 'M22.4 12.4c3.0-2.0 7.4-1.4 9.6 1.2 1.4 1.7 1.2 5.0-.8 6.8-2.0 1.8-5.0 1.8-7.2 0-.8-.7-1.4-1.8-1.6-3.2';

      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <ClippedShape uid={uid} part="e_howdah" d={howdah} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.9)} join="round" cap="round">
            {set === 'orbital_horizon' && <circle cx="22.5" cy="7.9" r="0.95" fill={inner} />}
          </ClippedShape>
          {themedBaseB(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.2, botW: 18.2 })}
          <ClippedShape uid={uid} part="e_head" d={headPath} fill={fillRef} stroke={st} sw={sw} join="round" cap="round">
            <path d="M25.4 10.4c2.8 1.8 4.2 5.6 3.6 12.8h-4.4c.8-4.2.4-8.8-.6-12.8h1.4z" fill={sh} />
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
            join="round"
            cap="round"
          >
            {set === 'orbital_horizon' && <path d="M25.0 14.2c1.8-.3 3.4.5 4.2 2.0" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />}
          </ClippedShape>
          <ClippedShape
            uid={uid}
            part="e_tusk"
            d="M15.8 19.2c-1.5 1.6-3.6 2.2-6.2 1.9 1.9 1.5 4.4 1.5 6.8.1z"
            fill={set === 'orbital_horizon' ? inner : tuskFill}
            stroke={st}
            sw={thinBorder(sw, 0.8)}
            join="round"
            cap="round"
          />
        </g>
      );
    }

    /* -------------------- FERZ (Centered Counselor + Subtle Royal Motif) -------------------- */
    case 'f': {
      if (set === 'orbital_horizon') {
        return (
          <g strokeLinejoin="round" strokeLinecap="round">
            <ClippedCircle uid={uid} part="f_orb" cx={22.5} cy={15.2} r={7.0} fill={fillRef} stroke={st} sw={sw} join="round" cap="round">
              <path d="M24.5 8.5a7.0 7.0 0 0 1 0 13.4c2.2-1.6 3.2-4.2 3.2-6.7s-1.0-5.1-3.2-6.7z" fill={sh} />
              {subtleRoyalInlayB(p, 22.5, 15.2, 2.2)}
            </ClippedCircle>
            <ellipse cx="22.5" cy="15.2" rx="10.2" ry="3.1" transform="rotate(-24 22.5 15.2)" fill="none" stroke={inner} strokeWidth={cutoutSw * 1.15} />
            <ellipse cx="22.5" cy="15.2" rx="10.2" ry="3.1" transform="rotate(24 22.5 15.2)" fill="none" stroke={st} strokeWidth={thinBorder(sw, 0.9)} />
            {themedBaseB(set, p, { collarY: 23.2, skirtTopY: 25.8, topW: 12.4, botW: 18.2 })}
          </g>
        );
      }
      const diadem = 'M15.4 23.2c-1.8-4.4-.2-9.6 7.1-13.2 7.3 3.6 8.9 8.8 7.1 13.2z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="f_fin" cx={22.5} cy={6.8} r={1.85} fill={inner} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          {themedBaseB(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.2, botW: 18.2 })}
          <ClippedShape uid={uid} part="f_crown" d={diadem} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.0 11.2c5.0 3.0 6.6 7.6 5.2 12.0h-4.0c1.2-3.8.2-8.0-1.2-12.0z" fill={sh} />
            <path d="M19.4 18.6c1.9-1.4 4.3-1.4 6.2 0" stroke={inner} strokeWidth={cutoutSw * 0.95} fill="none" />
            {subtleRoyalInlayB(p, 22.5, 14.7, 1.85)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- CHANCELLOR (Rook + Left-Facing Knight) -------------------- */
    case 'c': {
      const turret =
        set === 'emerald_gem'
          ? 'M11.6 19.6c2.0 0 3.8-.6 4.6-2.0h2.8v1.8h7.0v-1.8h2.8c.8 1.4 2.6 2.0 4.6 2.0l-1.8 4.0H13.4z'
          : set === 'monochrome_bold'
          ? 'M11.8 19.4c1.2 0 2.4.8 3.2 2.2h3.0c.6-1.4 1.4-2.2 2.4-2.2h4.2c1.0 0 1.8.8 2.4 2.2h3.0c.8-1.4 2.0-2.2 3.2-2.2l-1.0 4.4H12.8z'
          : 'M12.2 19.6h3.8v2.2h3.6v-2.2h5.8v2.2h3.6v-2.2h3.8v4.2H12.2z';
      const headPath =
        'M20.4 7.7l-1.2-2.6 2.8 1.9 2.1-1.8.8 2.6c5.3 1.6 7.6 6.3 6.6 11.8H15.6c.6-2.4 2.2-4.4 4.7-5.9c-1.5 1.3-3.4 2.0-5.6 2.0-1.6 0-3.1-.5-3.8-1.5-.5-.8-.2-1.8.8-2.6 1.7-1.4 3.4-2.6 5.1-3.3 1.1-.4 2.3-.6 3.6-.6z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          {themedBaseB(set, p, { collarY: 23.6, skirtTopY: 25.8, topW: 14.6, botW: 19.2 })}
          <ClippedShape uid={uid} part="c_turret" d={turret} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M26.4 19.6h4.6l-1.0 4.0h-4.6z" fill={sh} />
          </ClippedShape>
          <ClippedShape uid={uid} part="c_head" d={headPath} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M24.2 8.5c4.0 1.6 5.6 5.2 4.8 10.2H24c.7-3.6-.2-7.2-1.2-10.2h1.4z" fill={sh} />
            <circle cx="16.6" cy="11.2" r="1.15" fill={inner} />
            <circle cx="12.2" cy="13.6" r="0.72" fill={st} />
            <path d="M26.2 10.0c2.2 1.8 3.2 4.6 2.8 8.2" stroke={inner} strokeWidth={cutoutSw * 0.95} fill="none" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- ARCHBISHOP (Centered Mitre + Winged Crests + Subtle Royal Motif) -------------------- */
    case 'a': {
      const mitre = 'M22.5 7.6C17.0 10.8 15.8 16.6 17.6 22.8h9.8C29.2 16.6 28.0 10.8 22.5 7.6Z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedCircle uid={uid} part="a_fin" cx={22.5} cy={5.5} r={1.8} fill={inner} stroke={st} sw={thinBorder(sw, 0.9)} join={join} cap={cap} />
          <ClippedShape
            uid={uid}
            part="a_wings"
            d="M17.6 22.8c-3.2-2.0-5.0-5.4-3.6-9.4l3.6 3.0zM27.4 22.8c3.2-2.0 5.0-5.4 3.6-9.4l-3.6 3.0z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M27.4 22.8c3.2-2.0 5.0-5.4 3.6-9.4l-3.6 3.0z" fill={sh} opacity="0.32" />
          </ClippedShape>
          {themedBaseB(set, p, { collarY: 23.2, skirtTopY: 25.6, topW: 12.2, botW: 18.4 })}
          <ClippedShape uid={uid} part="a_mitre" d={mitre} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.8 8.8c3.8 2.8 4.6 7.4 3.6 14.0h-3.8c.8-4.4.2-9.2-1.2-14.0h1.4z" fill={sh} />
            <path d="M25.0 11.2l-4.6 4.6" stroke={inner} strokeWidth={cutoutSw * 1.25} />
            {subtleRoyalInlayB(p, 22.5, 19.6, 1.45)}
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- AMAZON (Centered Coronet + Subtle Royal Chest Crest) -------------------- */
    case 'z': {
      const coronet =
        set === 'classic' || set === 'monochrome_bold'
          ? 'M10.8 12.4c1.4 3.4 2.8 6.8 4.4 10.2h14.6c1.6-3.4 3.0-6.8 4.4-10.2-1.8 1.8-3.4 3.6-5.0 5.6-.6-2.8-1.2-5.6-2.0-8.2-1.2 2.4-2.4 4.8-3.4 7.0-.4-2.8-.8-5.4-1.3-8.0-.5 2.6-.9 5.2-1.3 8.0-1.0-2.2-2.2-4.6-3.4-7.0-.8 2.6-1.4 5.4-2.0 8.2-1.6-2.0-3.2-3.8-5.0-5.6z'
          : 'M11.0 12.6l4.2 10.0h14.6l4.2-10.0-5.2 5.8-1.6-8.4-4.7 6.8-4.7-6.8-1.6 8.4z';
      return (
        <g strokeLinejoin={join} strokeLinecap={cap}>
          <ClippedShape uid={uid} part="z_crown" d={coronet} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M27.2 12.6l4.2 10.0h-4.4l-3.2-8.0z" fill={sh} />
          </ClippedShape>
          <ClippedCircle uid={uid} part="z_orb1" cx={10.6} cy={11.3} r={1.45} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb2" cx={16.8} cy={8.7} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb3" cx={22.5} cy={7.2} r={1.7} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb4" cx={28.2} cy={8.7} r={1.5} fill={fillRef} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          <ClippedCircle uid={uid} part="z_orb5" cx={34.4} cy={11.3} r={1.45} fill={inner} stroke={st} sw={thinBorder(sw, 0.85)} join={join} cap={cap} />
          {themedBaseB(set, p, {
            collarY: 23.0,
            skirtTopY: 25.4,
            topW: 14.6,
            botW: 20.2,
            accentNode: subtleRoyalInlayB(p, 22.5, 29.6, 2.05),
          })}
        </g>
      );
    }

    /* -------------------- CANNON (Centered Upright Mortar) -------------------- */
    case 'o': {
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
          {themedBaseB(set, p, { collarY: 23.4, skirtTopY: 25.8, topW: 12.6, botW: 18.6 })}
          <ClippedShape
            uid={uid}
            part="o_body"
            d="M17.8 11.9h9.4c.4 3.7 1.0 7.5 1.4 11.3H16.4c.4-3.8 1.0-7.6 1.4-11.3z"
            fill={fillRef}
            stroke={st}
            sw={sw}
            join={join}
            cap={cap}
          >
            <path d="M24.2 11.9h3.0c.4 3.7 1.0 7.5 1.4 11.3h-4.0c-.3-3.8-.5-7.6-.4-11.3z" fill={sh} />
            <line x1="17.3" y1="16.2" x2="27.7" y2="16.2" stroke={inner} strokeWidth={cutoutSw * 0.95} opacity="0.82" />
            <line x1="16.8" y1="19.8" x2="28.2" y2="19.8" stroke={inner} strokeWidth={cutoutSw * 0.95} opacity="0.82" />
          </ClippedShape>
        </g>
      );
    }

    /* -------------------- GUARD / MANN (Centered Plumed Guard + Subtle Royal Motif) -------------------- */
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
          {themedBaseB(set, p, { collarY: 23.2, skirtTopY: 25.6, topW: 12.6, botW: 18.6 })}
          <ClippedShape uid={uid} part="m_head" d={helm} fill={fillRef} stroke={st} sw={sw} join={join} cap={cap}>
            <path d="M23.5 11.0c4.0 1.2 5.8 5.4 6.3 11.8h-4.2c-.4-4.2-1.5-8.2-3.5-11.8h1.4z" fill={sh} />
            <path d="M16.8 18.0c3.6 1.4 7.8 1.4 11.4 0" stroke={inner} strokeWidth={cutoutSw * 1.05} fill="none" />
            {subtleRoyalInlayB(p, 22.5, 14.8, 1.6)}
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

/**
 * Compatibility barrel for the Solo Chess engine stack.
 * The canonical implementation lives in soloChessEngine.ts (rules),
 * soloChessSolver.ts (exact backtracking solver) and soloChessGenerator.ts
 * (deterministic reverse-construction generator), with the curated packs in
 * ../data/soloChessPacks.ts.
 */
export * from './soloChessEngine';
export * from './soloChessSolver';
export * from './soloChessGenerator';

use web_time::Instant;

use crate::chess::{index_to_square, square_to_index, ChessBoard, ChessMove};
use crate::error::AppResult;
use crate::rng::FastRng;
use crate::types::{
    BotPlayStyle, BotProfile, EngineLine, MoveAnalysis, MoveClassification, MoveInput,
    MoveQualityAnalysis, MoveQualityInputs, PieceColor, PieceType,
};

#[inline]
pub fn piece_value(pt: PieceType) -> i32 {
    match pt {
        PieceType::P => 100,
        PieceType::N => 320,
        PieceType::B => 330,
        PieceType::R => 500,
        PieceType::Q => 900,
        PieceType::K => 20000,
        _ => pt.standard_value(),
    }
}

const PAWN_TABLE: [i32; 64] = [
    0, 0, 0, 0, 0, 0, 0, 0, //
    50, 50, 50, 50, 50, 50, 50, 50, //
    10, 10, 20, 30, 30, 20, 10, 10, //
    5, 5, 10, 25, 25, 10, 5, 5, //
    0, 0, 0, 20, 20, 0, 0, 0, //
    5, -5, -10, 0, 0, -10, -5, 5, //
    5, 10, 10, -20, -20, 10, 10, 5, //
    0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_TABLE: [i32; 64] = [
    -50, -40, -30, -30, -30, -30, -40, -50, //
    -40, -20, 0, 0, 0, 0, -20, -40, //
    -30, 0, 10, 15, 15, 10, 0, -30, //
    -30, 5, 15, 20, 20, 15, 5, -30, //
    -30, 0, 15, 20, 20, 15, 0, -30, //
    -30, 5, 10, 15, 15, 10, 5, -30, //
    -40, -20, 0, 5, 5, 0, -20, -40, //
    -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_TABLE: [i32; 64] = [
    -20, -10, -10, -10, -10, -10, -10, -20, //
    -10, 0, 0, 0, 0, 0, 0, -10, //
    -10, 0, 5, 10, 10, 5, 0, -10, //
    -10, 5, 5, 10, 10, 5, 5, -10, //
    -10, 0, 10, 10, 10, 10, 0, -10, //
    -10, 10, 10, 10, 10, 10, 10, -10, //
    -10, 5, 0, 0, 0, 0, 5, -10, //
    -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_TABLE: [i32; 64] = [
    0, 0, 0, 0, 0, 0, 0, 0, //
    5, 10, 10, 10, 10, 10, 10, 5, //
    -5, 0, 0, 0, 0, 0, 0, -5, //
    -5, 0, 0, 0, 0, 0, 0, -5, //
    -5, 0, 0, 0, 0, 0, 0, -5, //
    -5, 0, 0, 0, 0, 0, 0, -5, //
    -5, 0, 0, 0, 0, 0, 0, -5, //
    0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_TABLE: [i32; 64] = [
    -20, -10, -10, -5, -5, -10, -10, -20, //
    -10, 0, 0, 0, 0, 0, 0, -10, //
    -10, 0, 5, 5, 5, 5, 0, -10, //
    -5, 0, 5, 5, 5, 5, 0, -5, //
    0, 0, 5, 5, 5, 5, 0, -5, //
    -10, 5, 5, 5, 5, 5, 0, -10, //
    -10, 0, 5, 0, 0, 0, 0, -10, //
    -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MIDGAME_TABLE: [i32; 64] = [
    -30, -40, -40, -50, -50, -40, -40, -30, //
    -30, -40, -40, -50, -50, -40, -40, -30, //
    -30, -40, -40, -50, -50, -40, -40, -30, //
    -30, -40, -40, -50, -50, -40, -40, -30, //
    -20, -30, -30, -40, -40, -30, -30, -20, //
    -10, -20, -20, -20, -20, -20, -20, -10, //
    20, 20, 0, 0, 0, 0, 20, 20, //
    20, 30, 10, 0, 0, 10, 30, 20,
];

const KING_ENDGAME_TABLE: [i32; 64] = [
    -50, -40, -30, -20, -20, -30, -40, -50, //
    -30, -20, -10, 0, 0, -10, -20, -30, //
    -30, -10, 20, 30, 30, 20, -10, -30, //
    -30, -10, 30, 40, 40, 30, -10, -30, //
    -30, -10, 30, 40, 40, 30, -10, -30, //
    -30, -10, 20, 30, 30, 20, -10, -30, //
    -30, -30, 0, 0, 0, 0, -30, -30, //
    -50, -30, -30, -30, -30, -30, -30, -50,
];

#[inline]
fn pst_index(row: usize, col: usize, color: PieceColor) -> usize {
    if color == PieceColor::W {
        row * 8 + col
    } else {
        (7 - row) * 8 + col
    }
}

/// Static positional evaluation from White's perspective in centipawns.
pub fn evaluate_board(chess: &mut ChessBoard) -> i32 {
    if chess.is_checkmate() {
        return if chess.turn() == PieceColor::W {
            -20000
        } else {
            20000
        };
    }
    if chess.is_draw() {
        return 0;
    }

    let mut white_material = 0i32;
    let mut black_material = 0i32;
    let mut white_pst = 0i32;
    let mut black_pst = 0i32;
    let mut white_bishops = 0u8;
    let mut black_bishops = 0u8;

    let mut white_pawns_per_file = [0i32; 8];
    let mut black_pawns_per_file = [0i32; 8];
    let mut white_pawns: Vec<(usize, usize)> = Vec::with_capacity(8);
    let mut black_pawns: Vec<(usize, usize)> = Vec::with_capacity(8);
    let mut white_rooks: Vec<usize> = Vec::with_capacity(4);
    let mut black_rooks: Vec<usize> = Vec::with_capacity(4);

    let board = *chess.board();
    let mut total_non_pawns = 0u8;
    for p in board.iter().flatten() {
        if !matches!(p.piece_type, PieceType::P | PieceType::K) {
            total_non_pawns += 1;
        }
    }
    let is_endgame = total_non_pawns <= 4;

    for r in 0..8 {
        for c in 0..8 {
            let Some(piece) = board[r * 8 + c] else {
                continue;
            };
            let val = piece_value(piece.piece_type);
            let idx = pst_index(r, c, piece.color);
            let pst_bonus = match piece.piece_type {
                PieceType::P => {
                    if piece.color == PieceColor::W {
                        white_pawns_per_file[c] += 1;
                        white_pawns.push((r, c));
                    } else {
                        black_pawns_per_file[c] += 1;
                        black_pawns.push((r, c));
                    }
                    PAWN_TABLE[idx]
                }
                PieceType::N => KNIGHT_TABLE[idx],
                PieceType::B => {
                    if piece.color == PieceColor::W {
                        white_bishops += 1;
                    } else {
                        black_bishops += 1;
                    }
                    BISHOP_TABLE[idx]
                }
                PieceType::R => {
                    if piece.color == PieceColor::W {
                        white_rooks.push(c);
                    } else {
                        black_rooks.push(c);
                    }
                    ROOK_TABLE[idx]
                }
                PieceType::Q => QUEEN_TABLE[idx],
                PieceType::K => {
                    if is_endgame {
                        KING_ENDGAME_TABLE[idx]
                    } else {
                        KING_MIDGAME_TABLE[idx]
                    }
                }
                _ => 0,
            };

            if piece.color == PieceColor::W {
                white_material += val;
                white_pst += pst_bonus;
            } else {
                black_material += val;
                black_pst += pst_bonus;
            }
        }
    }

    let mut positional_score = 0i32;
    if white_bishops >= 2 {
        positional_score += 35;
    }
    if black_bishops >= 2 {
        positional_score -= 35;
    }

    for f in 0..8 {
        if white_pawns_per_file[f] > 1 {
            positional_score -= 14 * (white_pawns_per_file[f] - 1);
        }
        if black_pawns_per_file[f] > 1 {
            positional_score += 14 * (black_pawns_per_file[f] - 1);
        }
        if white_pawns_per_file[f] > 0 {
            let has_left = f > 0 && white_pawns_per_file[f - 1] > 0;
            let has_right = f < 7 && white_pawns_per_file[f + 1] > 0;
            if !has_left && !has_right {
                positional_score -= 12 * white_pawns_per_file[f];
            }
        }
        if black_pawns_per_file[f] > 0 {
            let has_left = f > 0 && black_pawns_per_file[f - 1] > 0;
            let has_right = f < 7 && black_pawns_per_file[f + 1] > 0;
            if !has_left && !has_right {
                positional_score += 12 * black_pawns_per_file[f];
            }
        }
    }

    const PASSED_BONUS: [i32; 8] = [0, 12, 18, 28, 44, 68, 95, 0];
    for &(wr, wc) in &white_pawns {
        let mut is_passed = true;
        for &(br, bc) in &black_pawns {
            if bc.abs_diff(wc) <= 1 && br < wr {
                is_passed = false;
                break;
            }
        }
        if is_passed {
            let adv = 7 - wr;
            let bonus = PASSED_BONUS.get(adv).copied().unwrap_or(20);
            positional_score += if bonus == 0 { 20 } else { bonus };
        }
    }
    for &(br, bc) in &black_pawns {
        let mut is_passed = true;
        for &(wr, wc) in &white_pawns {
            if wc.abs_diff(bc) <= 1 && wr > br {
                is_passed = false;
                break;
            }
        }
        if is_passed {
            let adv = br;
            let bonus = PASSED_BONUS.get(adv).copied().unwrap_or(20);
            positional_score -= if bonus == 0 { 20 } else { bonus };
        }
    }

    for &file in &white_rooks {
        if white_pawns_per_file[file] == 0 {
            positional_score += if black_pawns_per_file[file] == 0 { 22 } else { 12 };
        }
    }
    for &file in &black_rooks {
        if black_pawns_per_file[file] == 0 {
            positional_score -= if white_pawns_per_file[file] == 0 { 22 } else { 12 };
        }
    }

    let current_turn = chess.turn();
    let legal_count = chess.legal_moves_fast().len() as i32;
    let tempo = if current_turn == PieceColor::W { 10 } else { -10 };
    let sign = if current_turn == PieceColor::W { 1.0 } else { -1.0 };
    let mobility = ((legal_count - 20) as f64 * 1.5 * sign).round() as i32;

    (white_material - black_material) + (white_pst - black_pst) + positional_score + tempo + mobility
}

fn quiescence(chess: &mut ChessBoard, mut alpha: i32, beta: i32, depth_left: u8) -> i32 {
    if chess.is_checkmate() {
        return -19000;
    }
    if chess.is_draw() {
        return 0;
    }

    let eval_white = evaluate_board(chess);
    let stand_pat = if chess.turn() == PieceColor::W {
        eval_white
    } else {
        -eval_white
    };

    if depth_left == 0 {
        return stand_pat;
    }
    if stand_pat >= beta {
        return beta;
    }
    if alpha < stand_pat {
        alpha = stand_pat;
    }

    let mut captures: Vec<ChessMove> = chess
        .legal_moves_fast()
        .into_iter()
        .filter(|m| m.captured.is_some())
        .collect();
    captures.sort_by(|a, b| {
        let va = a.captured.map(piece_value).unwrap_or(0) * 10 - piece_value(a.piece);
        let vb = b.captured.map(piece_value).unwrap_or(0) * 10 - piece_value(b.piece);
        vb.cmp(&va)
    });

    for mv in captures {
        chess.apply_unchecked(&mv);
        let score = -quiescence(chess, -beta, -alpha, depth_left - 1);
        chess.undo_unchecked();

        if score >= beta {
            return beta;
        }
        if score > alpha {
            alpha = score;
        }
    }

    alpha
}

pub fn order_moves(moves: &mut [ChessMove], preferred_uci: Option<(u8, u8, Option<PieceType>)>) {
    moves.sort_by(|a, b| {
        let mut sa = 0i32;
        let mut sb = 0i32;
        if let Some((pf, pt, pp)) = preferred_uci {
            if a.from == pf && a.to == pt && a.promotion == pp {
                sa += 50000;
            }
            if b.from == pf && b.to == pt && b.promotion == pp {
                sb += 50000;
            }
        }
        if let Some(cap) = a.captured {
            sa += 1000 + piece_value(cap) * 10 - piece_value(a.piece);
        }
        if let Some(cap) = b.captured {
            sb += 1000 + piece_value(cap) * 10 - piece_value(b.piece);
        }
        if let Some(pr) = a.promotion {
            sa += 850 + piece_value(pr);
        }
        if let Some(pr) = b.promotion {
            sb += 850 + piece_value(pr);
        }
        if a.gives_check {
            sa += 300;
        }
        if b.gives_check {
            sb += 300;
        }
        if a.is_castle.is_some() {
            sa += 90;
        }
        if b.is_castle.is_some() {
            sb += 90;
        }
        sb.cmp(&sa)
    });
}

#[derive(Debug, Clone)]
pub struct MinimaxResult {
    pub score: i32,
    pub best_move: Option<ChessMove>,
    pub timed_out: bool,
}

pub const INF: i32 = 1_000_000;

#[allow(clippy::too_many_arguments)]
pub fn minimax(
    chess: &mut ChessBoard,
    depth: u8,
    mut alpha: i32,
    mut beta: i32,
    is_maximizing_turn: bool,
    nodes_count: &mut u64,
    deadline: Option<(Instant, u64)>,
    quiescence_depth: u8,
    preferred_root: Option<(u8, u8, Option<PieceType>)>,
) -> MinimaxResult {
    *nodes_count += 1;

    if let Some((start, limit_ms)) = deadline {
        if (*nodes_count).is_multiple_of(128)
            && (start.elapsed().as_millis() as u64) >= limit_ms
        {
            return MinimaxResult {
                score: evaluate_board(chess),
                best_move: None,
                timed_out: true,
            };
        }
    }

    if chess.is_game_over() {
        if chess.is_checkmate() {
            let d = depth as i32;
            return MinimaxResult {
                score: if is_maximizing_turn {
                    -19000 - d
                } else {
                    19000 + d
                },
                best_move: None,
                timed_out: false,
            };
        }
        return MinimaxResult {
            score: 0,
            best_move: None,
            timed_out: false,
        };
    }

    if depth == 0 {
        let q = if is_maximizing_turn {
            quiescence(chess, alpha, beta, quiescence_depth)
        } else {
            -quiescence(chess, -beta, -alpha, quiescence_depth)
        };
        return MinimaxResult {
            score: q,
            best_move: None,
            timed_out: false,
        };
    }

    let mut moves = chess.legal_moves_fast();
    if moves.is_empty() {
        return MinimaxResult {
            score: 0,
            best_move: None,
            timed_out: false,
        };
    }
    order_moves(&mut moves, preferred_root);

    let mut best_move = moves[0].clone();

    if is_maximizing_turn {
        let mut max_eval = i32::MIN;
        for mv in &moves {
            chess.apply_unchecked(mv);
            let child = minimax(
                chess,
                depth - 1,
                alpha,
                beta,
                false,
                nodes_count,
                deadline,
                quiescence_depth,
                None,
            );
            chess.undo_unchecked();

            if child.timed_out {
                return MinimaxResult {
                    score: if max_eval == i32::MIN {
                        evaluate_board(chess)
                    } else {
                        max_eval
                    },
                    best_move: Some(best_move),
                    timed_out: true,
                };
            }

            if child.score > max_eval {
                max_eval = child.score;
                best_move = mv.clone();
            }
            alpha = alpha.max(child.score);
            if beta <= alpha {
                break;
            }
        }
        MinimaxResult {
            score: max_eval,
            best_move: Some(best_move),
            timed_out: false,
        }
    } else {
        let mut min_eval = i32::MAX;
        for mv in &moves {
            chess.apply_unchecked(mv);
            let child = minimax(
                chess,
                depth - 1,
                alpha,
                beta,
                true,
                nodes_count,
                deadline,
                quiescence_depth,
                None,
            );
            chess.undo_unchecked();

            if child.timed_out {
                return MinimaxResult {
                    score: if min_eval == i32::MAX {
                        evaluate_board(chess)
                    } else {
                        min_eval
                    },
                    best_move: Some(best_move),
                    timed_out: true,
                };
            }

            if child.score < min_eval {
                min_eval = child.score;
                best_move = mv.clone();
            }
            beta = beta.min(child.score);
            if beta <= alpha {
                break;
            }
        }
        MinimaxResult {
            score: min_eval,
            best_move: Some(best_move),
            timed_out: false,
        }
    }
}

#[derive(Debug, Clone)]
pub struct IterativeDeepeningResult {
    pub score: i32,
    pub best_move: Option<ChessMove>,
    pub completed_depth: u8,
    pub nodes: u64,
}

fn decorate_single_san(chess: &mut ChessBoard, mv: ChessMove) -> ChessMove {
    let legal = chess.legal_moves();
    legal
        .into_iter()
        .find(|m| m.from == mv.from && m.to == mv.to && m.promotion == mv.promotion)
        .unwrap_or(mv)
}

pub fn iterative_deepening_search(
    chess: &mut ChessBoard,
    max_depth: u8,
    time_limit_ms: u64,
    quiescence_depth: u8,
) -> IterativeDeepeningResult {
    let is_max = chess.turn() == PieceColor::W;
    let start = Instant::now();
    let deadline = Some((start, time_limit_ms));
    let mut nodes_count = 0u64;

    let mut best_result = minimax(
        chess,
        1,
        -INF,
        INF,
        is_max,
        &mut nodes_count,
        None,
        quiescence_depth,
        None,
    );
    let mut completed_depth = 1u8;

    for d in 2..=max_depth {
        if (start.elapsed().as_millis() as u64) >= time_limit_ms {
            break;
        }
        let pref = best_result
            .best_move
            .as_ref()
            .map(|m| (m.from, m.to, m.promotion));
        let candidate = minimax(
            chess,
            d,
            -INF,
            INF,
            is_max,
            &mut nodes_count,
            deadline,
            quiescence_depth,
            pref,
        );
        if !candidate.timed_out && candidate.best_move.is_some() {
            best_result = candidate;
            completed_depth = d;
        } else {
            break;
        }
    }

    let best_move = best_result
        .best_move
        .map(|m| decorate_single_san(chess, m));

    IterativeDeepeningResult {
        score: best_result.score,
        best_move,
        completed_depth,
        nodes: nodes_count,
    }
}

fn is_center_sq(idx: u8) -> bool {
    let r = idx / 8;
    let c = idx % 8;
    (r == 3 || r == 4) && (c == 3 || c == 4)
}

fn is_extended_center_sq(idx: u8) -> bool {
    let r = idx / 8;
    let c = idx % 8;
    (2..=5).contains(&r) && (2..=5).contains(&c) && !is_center_sq(idx)
}

pub fn score_move_style_bias(
    chess_before: &mut ChessBoard,
    mv: &ChessMove,
    play_style: BotPlayStyle,
) -> i32 {
    if matches!(play_style, BotPlayStyle::Balanced | BotPlayStyle::Adaptive) {
        return 0;
    }

    let mut sim = chess_before.clone();
    sim.apply_unchecked(mv);
    let is_check = sim.in_check();
    let is_capture = mv.captured.is_some();
    let is_queen_trade = mv.piece == PieceType::Q && mv.captured == Some(PieceType::Q);
    let is_castle = mv.is_castle.is_some();

    let to_rank = 8 - (mv.to / 8) as i32;
    let from_rank = 8 - (mv.from / 8) as i32;
    let forward_advance = if mv.color == PieceColor::W {
        to_rank - from_rank
    } else {
        from_rank - to_rank
    };
    let in_center = is_center_sq(mv.to);
    let in_ext_center = is_extended_center_sq(mv.to);
    let to_file = mv.to % 8; // 0=a, 7=h
    let attacked_targets = sim
        .legal_moves_fast()
        .into_iter()
        .filter(|m| m.from == mv.to && m.captured.is_some())
        .count();

    match play_style {
        BotPlayStyle::Aggressive => {
            let mut bias = 0;
            if is_check {
                bias += 26;
            }
            if is_capture {
                bias += 18;
            }
            if forward_advance > 0 {
                bias += forward_advance * 6;
            }
            if mv.piece == PieceType::P && matches!(to_file, 5..=7) {
                bias += 12;
            }
            if is_queen_trade {
                bias -= 22;
            }
            bias
        }
        BotPlayStyle::Positional => {
            let mut bias = 0;
            if in_center {
                bias += 24;
            } else if in_ext_center && matches!(mv.piece, PieceType::N | PieceType::B) {
                bias += 18;
            }
            if is_castle {
                bias += 28;
            }
            if mv.piece == PieceType::R && matches!(to_file, 2..=4) {
                bias += 14;
            }
            if is_check && !is_capture {
                bias -= 6;
            }
            bias
        }
        BotPlayStyle::Tactical => {
            let mut bias = 0;
            if is_check {
                bias += 24;
            }
            if attacked_targets >= 2 {
                bias += 28;
            }
            if is_capture {
                bias += 16;
            }
            if mv.promotion.is_some() {
                bias += 25;
            }
            bias
        }
        BotPlayStyle::Defensive => {
            let mut bias = 0;
            if is_castle {
                bias += 34;
            }
            if let Some(cap) = mv.captured {
                if piece_value(cap) >= piece_value(mv.piece) || is_queen_trade {
                    bias += 20;
                }
            }
            if mv.piece == PieceType::P && forward_advance == 1 && !is_capture {
                bias += 8;
            }
            if forward_advance >= 3 && !is_capture {
                bias -= 12;
            }
            bias
        }
        BotPlayStyle::Endgame => {
            let mut bias = 0;
            if is_queen_trade {
                bias += 42;
            } else if let Some(cap) = mv.captured {
                if piece_value(cap) >= 300 {
                    bias += 18;
                }
            }
            if mv.piece == PieceType::P
                && ((mv.color == PieceColor::W && to_rank >= 5)
                    || (mv.color == PieceColor::B && to_rank <= 4))
            {
                bias += 16;
            }
            if mv.piece == PieceType::K && !is_castle && in_ext_center {
                bias += 12;
            }
            bias
        }
        BotPlayStyle::Chaotic => {
            let mut bias = 0;
            if is_check {
                bias += 30;
            }
            if is_capture {
                bias += 24;
            }
            if mv.piece == PieceType::Q && forward_advance >= 2 {
                bias += 14;
            }
            if mv.piece == PieceType::P && matches!(to_file, 0 | 1 | 6 | 7) {
                bias += 14;
            }
            if is_castle {
                bias -= 10;
            }
            bias
        }
        BotPlayStyle::Balanced | BotPlayStyle::Adaptive => 0,
    }
}

pub fn get_ai_move(chess: &mut ChessBoard, bot: &BotProfile, rng: &mut FastRng) -> Option<ChessMove> {
    let mut moves = chess.legal_moves();
    if moves.is_empty() {
        return None;
    }

    if bot.elo >= 600 {
        for m in &moves {
            chess.apply_unchecked(m);
            let mated = chess.is_checkmate();
            chess.undo_unchecked();
            if mated {
                return Some(m.clone());
            }
        }
    }

    if bot.blunder_rate > 0.0 && rng.next_f64() < bot.blunder_rate && moves.len() > 1 {
        if bot.elo < 350 {
            let idx = rng.gen_usize(moves.len());
            return Some(moves[idx].clone());
        }
        let is_max = chess.turn() == PieceColor::W;
        let style = bot.play_style.unwrap_or(BotPlayStyle::Balanced);
        let mut scored: Vec<(ChessMove, i32)> = moves
            .iter()
            .map(|m| {
                chess.apply_unchecked(m);
                let val = evaluate_board(chess);
                chess.undo_unchecked();
                let bias = score_move_style_bias(chess, m, style);
                (m.clone(), val + if is_max { bias } else { -bias })
            })
            .collect();
        scored.sort_by(|a, b| if is_max { b.1.cmp(&a.1) } else { a.1.cmp(&b.1) });
        let pool_end = ((scored.len() as f64 * 0.45).ceil() as usize)
            .max(2)
            .min(scored.len());
        let pick_idx = rng.gen_usize(pool_end);
        return Some(scored[pick_idx].0.clone());
    }

    let style = bot.play_style.unwrap_or(BotPlayStyle::Balanced);
    let use_style_variety = !matches!(style, BotPlayStyle::Balanced | BotPlayStyle::Adaptive)
        && moves.len() > 1
        && bot.elo < 3100;

    if use_style_variety {
        let is_max = chess.turn() == PieceColor::W;
        let budget_ms = bot.time_limit_ms.unwrap_or(match bot.depth {
            1 => 45,
            2 => 150,
            3 => 240,
            4 => 340,
            _ => 600,
        });
        order_moves(&mut moves, None);
        let slice_len = moves.len().min(8);
        let start = Instant::now();
        let sub_depth = bot.depth.saturating_sub(1);
        let q_depth = bot.quiescence_depth.unwrap_or(2);
        let mut nodes = 0u64;

        let mut evals: Vec<(ChessMove, i32)> = moves[..slice_len]
            .iter()
            .map(|m| {
                let mut sim = chess.clone();
                sim.apply_unchecked(m);
                let score = if sim.is_checkmate() {
                    if is_max {
                        20000
                    } else {
                        -20000
                    }
                } else if sim.is_draw() {
                    0
                } else {
                    minimax(
                        &mut sim,
                        sub_depth,
                        -INF,
                        INF,
                        !is_max,
                        &mut nodes,
                        Some((start, budget_ms)),
                        q_depth,
                        None,
                    )
                    .score
                };
                (m.clone(), score)
            })
            .collect();

        evals.sort_by(|a, b| if is_max { b.1.cmp(&a.1) } else { a.1.cmp(&b.1) });
        let best_score = evals[0].1;
        let tolerance_cp = if bot.elo < 900 {
            85
        } else if bot.elo < 1500 {
            55
        } else if bot.elo < 2100 {
            38
        } else {
            22
        };

        let near_top: Vec<&(ChessMove, i32)> = evals
            .iter()
            .filter(|e| {
                if is_max {
                    best_score - e.1 <= tolerance_cp
                } else {
                    e.1 - best_score <= tolerance_cp
                }
            })
            .collect();

        if near_top.len() > 1 {
            let mut chosen = near_top[0].0.clone();
            let mut best_combined = i32::MIN;
            for item in near_top {
                let directional = if is_max { item.1 } else { -item.1 };
                let combined = directional + score_move_style_bias(chess, &item.0, style);
                if combined > best_combined {
                    best_combined = combined;
                    chosen = item.0.clone();
                }
            }
            return Some(chosen);
        }
        return Some(evals[0].0.clone());
    }

    if bot.depth >= 2 || bot.time_limit_ms.is_some() {
        let budget_ms = bot.time_limit_ms.unwrap_or(match bot.depth {
            2 => 150,
            3 => 240,
            4 => 340,
            _ => 600,
        });
        let res = iterative_deepening_search(
            chess,
            bot.depth,
            budget_ms,
            bot.quiescence_depth.unwrap_or(3),
        );
        return res.best_move.or_else(|| moves.into_iter().next());
    }

    let is_max = chess.turn() == PieceColor::W;
    let mut nodes = 0u64;
    let res = minimax(chess, bot.depth, -INF, INF, is_max, &mut nodes, None, 3, None);
    res.best_move
        .map(|m| decorate_single_san(chess, m))
        .or_else(|| moves.into_iter().next())
}

pub fn compute_human_think_delay_ms(
    chess: &mut ChessBoard,
    bot: &BotProfile,
    initial_time_sec: f64,
    bot_remaining_sec: f64,
    jitter_sample: f64,
) -> u64 {
    let moves = chess.legal_moves_fast();
    let clamped_jitter = jitter_sample.clamp(0.0, 1.0);
    if moves.len() <= 1 {
        return (240.0 + clamped_jitter * 160.0).round() as u64;
    }

    let is_bullet = initial_time_sec <= 120.0;
    let is_blitz = !is_bullet && initial_time_sec <= 300.0;
    let scramble_threshold = if is_bullet { 12.0 } else { 20.0 };

    if bot_remaining_sec <= scramble_threshold {
        let scramble_ratio = (bot_remaining_sec / scramble_threshold).max(0.2);
        let raw = (240.0 + scramble_ratio * 360.0) * (0.85 + clamped_jitter * 0.35);
        return raw.clamp(220.0, 720.0).round() as u64;
    }

    let mut base_ms: f64 = if is_bullet {
        580.0
    } else if is_blitz {
        1150.0
    } else {
        1650.0
    };
    let max_ms: f64 = if is_bullet {
        1350.0
    } else if is_blitz {
        2500.0
    } else {
        4200.0
    };

    let history = chess.history();
    if history.len() <= 6 {
        base_ms *= 0.58;
    }
    if let Some(last) = history.last() {
        if last.captured.is_some()
            && moves
                .iter()
                .any(|m| m.to == last.to && m.captured.is_some())
        {
            base_ms *= 0.65;
        }
    }

    if moves.len() <= 4 {
        base_ms *= 0.55;
    } else if chess.in_check() {
        base_ms *= 1.18;
    } else if moves.len() >= 30 {
        base_ms *= 1.28;
    }

    let elo_pace = if bot.elo < 700 {
        0.8
    } else if bot.elo >= 1800 {
        1.12
    } else {
        1.0
    };
    base_ms *= elo_pace;

    let jittered = base_ms * (0.78 + clamped_jitter * 0.46);
    jittered.clamp(240.0, max_ms).round() as u64
}

pub fn win_chance_from_cp(cp: i32) -> i32 {
    if cp >= 15000 {
        return 100;
    }
    if cp <= -15000 {
        return 0;
    }
    let val = 50.0 + 50.0 * (2.0 / (1.0 + (-0.00368208 * (cp as f64)).exp()) - 1.0);
    val.round() as i32
}

pub fn format_evaluation(cp: i32) -> String {
    if cp >= 15000 {
        let mate_moves = (((20000 - cp) as f64) / 2.0).ceil() as i32;
        return format!("+M{}", mate_moves.max(1));
    }
    if cp <= -15000 {
        let mate_moves = (((20000 + cp) as f64) / 2.0).ceil() as i32;
        return format!("-M{}", mate_moves.max(1));
    }
    let pawns = cp as f64 / 100.0;
    if pawns > 0.0 {
        format!("+{:.1}", pawns)
    } else {
        format!("{:.1}", pawns)
    }
}

pub fn classify_move(
    eval_before: i32,
    eval_after: i32,
    turn: PieceColor,
    is_best_move: bool,
    is_capture_sacrifice: bool,
) -> MoveClassification {
    let delta = if turn == PieceColor::W {
        eval_after - eval_before
    } else {
        eval_before - eval_after
    };

    if is_best_move {
        if is_capture_sacrifice && delta >= -30 {
            return MoveClassification::Brilliant;
        }
        return MoveClassification::Best;
    }

    if is_capture_sacrifice && delta >= -40 {
        return MoveClassification::Brilliant;
    }

    if delta >= -15 {
        return MoveClassification::Great;
    }
    if delta >= -40 {
        return MoveClassification::Excellent;
    }
    if delta >= -90 {
        return MoveClassification::Good;
    }
    if delta >= -180 {
        return MoveClassification::Inaccuracy;
    }
    if delta >= -320 {
        return MoveClassification::Mistake;
    }

    let was_decisive = if turn == PieceColor::W {
        eval_before > 300
    } else {
        eval_before < -300
    };
    let is_lost_or_drawn = if turn == PieceColor::W {
        eval_after < 100
    } else {
        eval_after > -100
    };
    if was_decisive && is_lost_or_drawn {
        return MoveClassification::MissedWin;
    }

    MoveClassification::Blunder
}

pub fn calculate_single_move_accuracy(
    eval_before: i32,
    eval_after: i32,
    turn: PieceColor,
    is_best_move: bool,
    classification: MoveClassification,
) -> f64 {
    if matches!(
        classification,
        MoveClassification::Brilliant | MoveClassification::Book
    ) {
        return 100.0;
    }
    if classification == MoveClassification::Best || is_best_move {
        return 98.5;
    }

    let win_before = if turn == PieceColor::W {
        win_chance_from_cp(eval_before)
    } else {
        100 - win_chance_from_cp(eval_before)
    };
    let win_after = if turn == PieceColor::W {
        win_chance_from_cp(eval_after)
    } else {
        100 - win_chance_from_cp(eval_after)
    };
    let win_drop = (win_before - win_after).max(0) as f64;

    let raw = 103.1668 * (-0.04354 * win_drop).exp() - 3.1668;
    let clamped = (raw.clamp(0.0, 100.0) * 10.0).round() / 10.0;

    match classification {
        MoveClassification::Great => clamped.max(94.0),
        MoveClassification::Excellent => clamped.max(87.0),
        MoveClassification::Good => clamped.clamp(72.0, 91.0),
        MoveClassification::Inaccuracy => clamped.clamp(48.0, 72.0),
        MoveClassification::Mistake => clamped.clamp(22.0, 48.0),
        MoveClassification::MissedWin => clamped.clamp(18.0, 42.0),
        _ => clamped.clamp(2.0, 22.0),
    }
}

pub fn calculate_accuracy_from_moves(moves: &[MoveAnalysis], color: PieceColor) -> f64 {
    let player_moves: Vec<&MoveAnalysis> = moves
        .iter()
        .enumerate()
        .filter(|(idx, _)| {
            let is_w = idx % 2 == 0;
            (color == PieceColor::W) == is_w
        })
        .map(|(_, m)| m)
        .collect();

    if player_moves.is_empty() {
        return 90.0;
    }

    let total: f64 = player_moves
        .iter()
        .map(|m| {
            m.move_accuracy.unwrap_or(match m.classification {
                MoveClassification::Brilliant => 100.0,
                MoveClassification::Great => 97.0,
                MoveClassification::Best => 98.5,
                MoveClassification::Excellent => 92.0,
                MoveClassification::Book => 98.0,
                MoveClassification::Good => 83.0,
                MoveClassification::Inaccuracy => 64.0,
                MoveClassification::Mistake => 40.0,
                MoveClassification::MissedWin => 34.0,
                MoveClassification::Blunder => 12.0,
            })
        })
        .sum();
    ((total / player_moves.len() as f64) * 10.0).round() / 10.0
}

pub fn decode_move_reasons(
    chess_before: &ChessBoard,
    mv: &ChessMove,
    score_cp: Option<i32>,
) -> Vec<String> {
    let mut reasons = Vec::new();
    let mut sim = chess_before.clone();
    sim.apply_unchecked(mv);

    if sim.is_checkmate() {
        reasons.push("Delivers immediate checkmate against the enemy king.".to_string());
        return reasons;
    }

    if sim.in_check() {
        reasons.push("Delivers check, forcing the opponent into a defensive response.".to_string());
    }

    if mv.is_castle.is_some() {
        reasons.push("Castles to safeguard the king and activate the corner rook.".to_string());
    }

    if let Some(promo) = mv.promotion {
        reasons.push(format!(
            "Promotes a pawn into a {} for decisive material gain.",
            promo.english_name()
        ));
    }

    if let Some(cap) = mv.captured {
        let cap_name = cap.english_name();
        let mover_name = mv.piece.english_name();
        let diff = piece_value(cap) - piece_value(mv.piece);
        if diff > 50 {
            reasons.push(format!(
                "Wins a higher-value {} (+{:.1} net material trade).",
                cap_name,
                diff as f64 / 100.0
            ));
        } else if diff == 0 {
            reasons.push(format!(
                "Initiates a balanced {}-for-{} exchange to simplify.",
                mover_name, cap_name
            ));
        } else {
            reasons.push(format!("Removes an active {} defending key lines.", cap_name));
        }
    }

    let to_sq = index_to_square(mv.to);
    if is_center_sq(mv.to) {
        reasons.push(format!("Seizes direct control over central square {}.", to_sq));
    } else if is_extended_center_sq(mv.to) && matches!(mv.piece, PieceType::N | PieceType::B) {
        reasons.push(format!(
            "Develops {} toward an active central outpost on {}.",
            mv.piece.english_name(),
            to_sq
        ));
    }

    if mv.piece == PieceType::P {
        let rank = 8 - (mv.to / 8);
        if (mv.color == PieceColor::W && rank >= 6) || (mv.color == PieceColor::B && rank <= 3) {
            reasons.push(format!(
                "Advances pawn deep to {}, creating dangerous promotion threats.",
                to_sq
            ));
        }
    }

    let attackers = sim
        .legal_moves_fast()
        .into_iter()
        .filter(|m| m.from == mv.to && m.captured.is_some())
        .count();
    if attackers >= 2 {
        reasons.push("Creates simultaneous pressure against multiple enemy targets.".to_string());
    }

    if reasons.is_empty() {
        if let Some(sc) = score_cp {
            let side_winning = if mv.color == PieceColor::W {
                sc > 120
            } else {
                sc < -120
            };
            reasons.push(if side_winning {
                "Consolidates an existing advantage and restricts enemy counterplay.".to_string()
            } else {
                "Improves piece harmony and prepares future pawn breaks.".to_string()
            });
        } else {
            reasons.push("Improves piece harmony and maintains structural flexibility.".to_string());
        }
    }

    reasons.truncate(3);
    reasons
}

pub fn analyze_top_lines(
    chess: &mut ChessBoard,
    depth: u8,
    count: usize,
    time_limit_ms: u64,
) -> Vec<EngineLine> {
    let mut legal = chess.legal_moves();
    if legal.is_empty() {
        return Vec::new();
    }
    order_moves(&mut legal, None);

    let is_max = chess.turn() == PieceColor::W;
    let start = Instant::now();
    let deadline = Some((start, time_limit_ms));
    let mut nodes = 0u64;

    struct Screened {
        mv: ChessMove,
        score: i32,
        is_mate: bool,
    }

    let mut quick_screened: Vec<Screened> = legal
        .into_iter()
        .map(|mv| {
            let mut sim = chess.clone();
            sim.apply_unchecked(&mv);
            if sim.is_checkmate() {
                Screened {
                    mv,
                    score: if is_max { 20000 } else { -20000 },
                    is_mate: true,
                }
            } else {
                let res = minimax(&mut sim, 0, -INF, INF, !is_max, &mut nodes, None, 1, None);
                Screened {
                    mv,
                    score: res.score,
                    is_mate: false,
                }
            }
        })
        .collect();

    quick_screened.sort_by(|a, b| {
        if is_max {
            b.score.cmp(&a.score)
        } else {
            a.score.cmp(&b.score)
        }
    });

    let slice_len = quick_screened.len().min(8);
    let mut deep_results: Vec<(ChessMove, i32)> = Vec::with_capacity(slice_len);

    for (i, item) in quick_screened.into_iter().take(slice_len).enumerate() {
        if item.is_mate {
            deep_results.push((item.mv, item.score));
            continue;
        }
        if i >= count && (start.elapsed().as_millis() as u64) >= time_limit_ms {
            deep_results.push((item.mv, item.score));
            continue;
        }
        let mut sim = chess.clone();
        sim.apply_unchecked(&item.mv);
        let search_depth = depth.saturating_sub(1).max(1);
        let res = minimax(
            &mut sim,
            search_depth,
            -INF,
            INF,
            !is_max,
            &mut nodes,
            deadline,
            3,
            None,
        );
        let final_score = if res.timed_out { item.score } else { res.score };
        deep_results.push((item.mv, final_score));
    }

    deep_results.sort_by(|a, b| {
        if is_max {
            b.1.cmp(&a.1)
        } else {
            a.1.cmp(&b.1)
        }
    });

    deep_results
        .into_iter()
        .take(count)
        .map(|(mv, score_cp)| {
            let mut pv_san = vec![mv.san.clone()];
            let mut pv_board = chess.clone();
            pv_board.apply_unchecked(&mv);
            for _ in 0..2 {
                if pv_board.is_game_over() {
                    break;
                }
                let mut pv_nodes = 0u64;
                let pv_start = Instant::now();
                let pv_is_max = pv_board.turn() == PieceColor::W;
                let follow = minimax(
                    &mut pv_board,
                    2,
                    -INF,
                    INF,
                    pv_is_max,
                    &mut pv_nodes,
                    Some((pv_start, 100)),
                    2,
                    None,
                );
                let Some(next_mv) = follow.best_move else {
                    break;
                };
                let dec = decorate_single_san(&mut pv_board, next_mv);
                pv_san.push(dec.san.clone());
                pv_board.apply_unchecked(&dec);
            }

            let reasons = decode_move_reasons(chess, &mv, Some(score_cp));
            EngineLine {
                san: mv.san.clone(),
                from: mv.from_name(),
                to: mv.to_name(),
                promotion: mv.promotion.map(|p| p.as_char().to_string()),
                pv_san,
                score_cp,
                formatted_eval: format_evaluation(score_cp),
                reasons,
            }
        })
        .collect()
}

pub fn get_threatened_squares(chess: &ChessBoard, target_color: PieceColor) -> Vec<String> {
    let opp = target_color.opposite();
    let board = chess.board();
    let mut threatened = Vec::new();

    for idx in 0u8..64u8 {
        let Some(piece) = board[idx as usize] else {
            continue;
        };
        if piece.color != target_color || piece.piece_type == PieceType::K {
            continue;
        }
        let enemy_attackers = chess.attackers(idx, opp);
        if enemy_attackers.is_empty() {
            continue;
        }
        let defenders = chess.attackers(idx, target_color);
        if defenders.is_empty() {
            threatened.push(index_to_square(idx));
            continue;
        }
        let lowest_atk = enemy_attackers
            .iter()
            .filter_map(|&sq| board[sq as usize].map(|p| piece_value(p.piece_type)))
            .min()
            .unwrap_or(9999);
        if lowest_atk < piece_value(piece.piece_type) {
            threatened.push(index_to_square(idx));
        }
    }

    threatened
}

pub fn analyze_move_in_position(
    chess_before: &mut ChessBoard,
    executed_move: &ChessMove,
    budget_ms: u64,
    ply_index: usize,
) -> MoveQualityAnalysis {
    let turn = executed_move.color;
    let is_max = turn == PieceColor::W;
    let start = Instant::now();
    let deadline = Some((start, budget_ms));

    let mut legal_before = chess_before.legal_moves();
    let legal_count = legal_before.len();
    order_moves(&mut legal_before, None);

    let mut best_move_obj = executed_move.clone();
    let best_score: i32;

    let second_best_score: i32 = if !legal_before.is_empty() {
        let slice_len = legal_before.len().min(10);
        let mut top_slice: Vec<ChessMove> = legal_before.into_iter().take(slice_len).collect();
        if !top_slice.iter().any(|m| {
            m.from == executed_move.from
                && m.to == executed_move.to
                && m.promotion == executed_move.promotion
        }) {
            top_slice.push(executed_move.clone());
        }

        let mut candidate_scores: Vec<(ChessMove, i32)> = Vec::with_capacity(top_slice.len());
        let mut nodes = 0u64;
        for (i, m) in top_slice.into_iter().enumerate() {
            let mut sim = chess_before.clone();
            sim.apply_unchecked(&m);
            let s = if sim.is_checkmate() {
                if is_max { 20000 } else { -20000 }
            } else if sim.is_draw() {
                0
            } else {
                let use_depth = if i < 5 && (start.elapsed().as_millis() as u64) < budget_ms {
                    1
                } else {
                    0
                };
                minimax(&mut sim, use_depth, -INF, INF, !is_max, &mut nodes, deadline, 2, None).score
            };
            candidate_scores.push((m, s));
        }

        candidate_scores.sort_by(|a, b| if is_max { b.1.cmp(&a.1) } else { a.1.cmp(&b.1) });
        best_move_obj = candidate_scores[0].0.clone();
        best_score = candidate_scores[0].1;
        if candidate_scores.len() > 1 {
            candidate_scores[1].1
        } else {
            best_score
        }
    } else {
        best_score = evaluate_board(chess_before);
        best_score
    };

    let mut chess_after = chess_before.clone();
    chess_after.apply_unchecked(executed_move);
    let eval_after = if chess_after.is_checkmate() {
        if is_max { 20000 } else { -20000 }
    } else if chess_after.is_draw() {
        0
    } else {
        let mut nodes = 0u64;
        let after_budget = ((budget_ms as f64 * 0.6).floor() as u64).max(20);
        let after_start = Instant::now();
        minimax(
            &mut chess_after,
            1,
            -INF,
            INF,
            !is_max,
            &mut nodes,
            Some((after_start, after_budget)),
            2,
            None,
        )
        .score
    };

    build_move_quality_internal(
        chess_before,
        executed_move,
        &best_move_obj,
        best_score,
        second_best_score,
        eval_after,
        legal_count,
        &[],
        ply_index,
    )
}

pub fn build_move_quality(
    chess_before: &ChessBoard,
    executed_move: &ChessMove,
    inputs: &MoveQualityInputs,
    ply_index: usize,
) -> AppResult<MoveQualityAnalysis> {
    let mut probe = chess_before.clone();
    let best_move_obj = probe.make_move_coords(
        &inputs.best_move.from,
        &inputs.best_move.to,
        inputs.best_move.promotion.as_deref(),
    )?;
    Ok(build_move_quality_internal(
        chess_before,
        executed_move,
        &best_move_obj,
        inputs.best_score,
        inputs.second_best_score,
        inputs.eval_after,
        inputs.legal_move_count,
        &inputs.pv_san,
        ply_index,
    ))
}

#[allow(clippy::too_many_arguments)]
fn build_move_quality_internal(
    chess_before: &ChessBoard,
    executed_move: &ChessMove,
    best_move_obj: &ChessMove,
    best_score: i32,
    second_best_score: i32,
    eval_after: i32,
    legal_move_count: usize,
    provided_pv_san: &[String],
    ply_index: usize,
) -> MoveQualityAnalysis {
    let turn = executed_move.color;
    let is_max = turn == PieceColor::W;
    let mut chess_after = chess_before.clone();
    chess_after.apply_unchecked(executed_move);

    let eval_before = best_score;
    let delta = if is_max {
        eval_after - eval_before
    } else {
        eval_before - eval_after
    };

    let is_best_move = executed_move.from == best_move_obj.from
        && executed_move.to == best_move_obj.to
        && executed_move.promotion == best_move_obj.promotion;

    let opp_color = turn.opposite();
    let moved_val = piece_value(executed_move.piece);
    let captured_val = executed_move.captured.map(piece_value).unwrap_or(0);
    let is_risky_landing = moved_val >= 320
        && chess_after.attackers(executed_move.to, opp_color).len()
            > chess_after.attackers(executed_move.to, turn).len();
    let is_capture_sacrifice =
        (executed_move.captured.is_some() && moved_val > captured_val + 100) || is_risky_landing;

    let already_crushing = if is_max {
        eval_before > 700
    } else {
        eval_before < -700
    };
    let only_good_move_gap = if is_max {
        best_score - second_best_score
    } else {
        second_best_score - best_score
    };

    let classification = if ply_index < 6 && delta >= -30 && !is_capture_sacrifice {
        MoveClassification::Book
    } else if is_capture_sacrifice && delta >= -45 && !already_crushing {
        MoveClassification::Brilliant
    } else if is_best_move && only_good_move_gap >= 115 && legal_move_count >= 3 {
        MoveClassification::Great
    } else if is_best_move || delta >= -10 {
        MoveClassification::Best
    } else {
        classify_move(eval_before, eval_after, turn, false, false)
    };

    let move_accuracy =
        calculate_single_move_accuracy(eval_before, eval_after, turn, is_best_move, classification);

    let mut pv_san: Vec<String> = if !provided_pv_san.is_empty() {
        provided_pv_san.iter().take(3).cloned().collect()
    } else {
        vec![best_move_obj.san.clone()]
    };

    if provided_pv_san.is_empty() {
        let mut pv_cursor = chess_before.clone();
        pv_cursor.apply_unchecked(best_move_obj);
        for _ in 0..2 {
            if pv_cursor.is_game_over() {
                break;
            }
            let mut nodes = 0u64;
            let pv_start = Instant::now();
            let pv_is_max = pv_cursor.turn() == PieceColor::W;
            let reply = minimax(
                &mut pv_cursor,
                1,
                -INF,
                INF,
                pv_is_max,
                &mut nodes,
                Some((pv_start, 18)),
                1,
                None,
            );
            let Some(next_mv) = reply.best_move else {
                break;
            };
            let dec = decorate_single_san(&mut pv_cursor, next_mv);
            pv_san.push(dec.san.clone());
            pv_cursor.apply_unchecked(&dec);
        }
    }

    let played_reasons = decode_move_reasons(chess_before, executed_move, Some(eval_after));
    let best_reasons = if is_best_move {
        played_reasons.clone()
    } else {
        decode_move_reasons(chess_before, best_move_obj, Some(eval_before))
    };

    let played_reason_0 = played_reasons.first().map(String::as_str).unwrap_or("");
    let best_reason_0 = best_reasons.first().map(String::as_str);

    let commentary = match classification {
        MoveClassification::Brilliant => format!(
            "Brilliant sacrifice! {} creates decisive pressure. {}",
            executed_move.san, played_reason_0
        )
        .trim()
        .to_string(),
        MoveClassification::Great => format!(
            "Great find — {} was the only move keeping full control. {}",
            executed_move.san, played_reason_0
        )
        .trim()
        .to_string(),
        MoveClassification::Best | MoveClassification::Book => format!(
            "{} is {}. {}",
            executed_move.san,
            if classification == MoveClassification::Book {
                "sound opening theory"
            } else {
                "the top engine choice"
            },
            played_reason_0
        )
        .trim()
        .to_string(),
        MoveClassification::Excellent | MoveClassification::Good => {
            let note = if !is_best_move {
                format!(", though {} was slightly sharper", best_move_obj.san)
            } else {
                String::new()
            };
            format!(
                "{} maintains a solid position{}. {}",
                executed_move.san, note, played_reason_0
            )
            .trim()
            .to_string()
        }
        MoveClassification::Inaccuracy => format!(
            "Inaccuracy: {} concedes slight momentum ({} → {}). {} was stronger: {}",
            executed_move.san,
            format_evaluation(eval_before),
            format_evaluation(eval_after),
            best_move_obj.san,
            best_reason_0.unwrap_or("improves piece coordination.")
        ),
        MoveClassification::MissedWin => format!(
            "Missed win! {} converted the decisive advantage ({}).",
            best_move_obj.san,
            pv_san.join(" ")
        ),
        MoveClassification::Blunder | MoveClassification::Mistake => format!(
            "{}: {} drops the evaluation ({} → {}). Best was {}: {}",
            if classification == MoveClassification::Blunder {
                "Blunder"
            } else {
                "Mistake"
            },
            executed_move.san,
            format_evaluation(eval_before),
            format_evaluation(eval_after),
            best_move_obj.san,
            best_reason_0.unwrap_or("defends key squares.")
        ),
    };

    MoveQualityAnalysis {
        classification,
        eval_before,
        eval_after,
        move_accuracy,
        best_move_san: best_move_obj.san.clone(),
        best_move_from: best_move_obj.from_name(),
        best_move_to: best_move_obj.to_name(),
        pv_san,
        commentary,
        is_sacrifice: is_capture_sacrifice,
    }
}

pub fn analyze_completed_game(moves: &[MoveAnalysis], start_fen: Option<&str>) -> Vec<MoveAnalysis> {
    let mut board = start_fen
        .and_then(|f| ChessBoard::from_fen_unchecked(f).ok())
        .unwrap_or_default();
    let mut enriched = Vec::with_capacity(moves.len());

    for (i, item) in moves.iter().enumerate() {
        let already_rich = item.move_accuracy.is_some()
            && item
                .best_move_san
                .as_ref()
                .map(|s| !s.is_empty())
                .unwrap_or(false)
            && item
                .commentary
                .as_ref()
                .map(|s| !s.is_empty())
                .unwrap_or(false)
            && item
                .pv_san
                .as_ref()
                .map(|v| !v.is_empty())
                .unwrap_or(false);

        let played_res = board
            .make_move_coords(
                &item.from,
                &item.to,
                item.promotion.as_deref().or(Some("q")),
            )
            .or_else(|_| board.make_san_move(&item.san));

        let Ok(played) = played_res else {
            enriched.push(item.clone());
            continue;
        };

        if already_rich {
            enriched.push(item.clone());
            continue;
        }

        board.undo_unchecked();
        let q = analyze_move_in_position(&mut board, &played, 28, i);
        board.apply_unchecked(&played);

        let keep_book = item.classification == MoveClassification::Book && i < 8;
        let mut next = item.clone();
        next.classification = if keep_book {
            MoveClassification::Book
        } else {
            q.classification
        };
        next.eval_before = q.eval_before;
        next.eval_after = q.eval_after;
        next.move_accuracy = Some(if keep_book { 100.0 } else { q.move_accuracy });
        next.best_move_san = Some(q.best_move_san);
        next.best_move_from = Some(q.best_move_from);
        next.best_move_to = Some(q.best_move_to);
        next.pv_san = Some(q.pv_san);
        next.commentary = Some(q.commentary);
        enriched.push(next);
    }

    enriched
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GamePhaseAccuracy {
    pub opening: Option<f64>,
    pub middlegame: Option<f64>,
    pub endgame: Option<f64>,
}

pub fn compute_game_phase_accuracy(moves: &[MoveAnalysis], color: PieceColor) -> GamePhaseAccuracy {
    let player_plies: Vec<(usize, &MoveAnalysis)> = moves
        .iter()
        .enumerate()
        .filter(|(idx, _)| {
            let is_w = idx % 2 == 0;
            (color == PieceColor::W) == is_w
        })
        .collect();

    let avg = |list: &[(usize, &MoveAnalysis)]| -> Option<f64> {
        if list.is_empty() {
            return None;
        }
        let sum: f64 = list
            .iter()
            .map(|(_, m)| {
                m.move_accuracy.unwrap_or_else(|| {
                    calculate_single_move_accuracy(
                        m.eval_before,
                        m.eval_after,
                        color,
                        m.classification == MoveClassification::Best,
                        m.classification,
                    )
                })
            })
            .sum();
        Some(((sum / list.len() as f64) * 10.0).round() / 10.0)
    };

    let opening: Vec<(usize, &MoveAnalysis)> =
        player_plies.iter().copied().filter(|(i, _)| *i < 16).collect();
    let middlegame: Vec<(usize, &MoveAnalysis)> = player_plies
        .iter()
        .copied()
        .filter(|(i, _)| (16..48).contains(i))
        .collect();
    let endgame: Vec<(usize, &MoveAnalysis)> =
        player_plies.iter().copied().filter(|(i, _)| *i >= 48).collect();

    GamePhaseAccuracy {
        opening: avg(&opening),
        middlegame: avg(&middlegame),
        endgame: avg(&endgame),
    }
}

pub fn estimate_performance_elo(accuracy: f64, opponent_elo: i32, result_score: f64) -> i32 {
    let base_opp = if opponent_elo > 0 { opponent_elo } else { 1200 } as f64;
    let acc_delta = (accuracy - 75.0) * 18.0;
    let result_bonus = if (result_score - 1.0).abs() < 0.01 {
        140.0
    } else if (result_score - 0.5).abs() < 0.01 {
        0.0
    } else {
        -110.0
    };
    let raw = ((base_opp + acc_delta + result_bonus) / 25.0).round() * 25.0;
    (raw as i32).clamp(200, 3400)
}

pub fn parse_move_input(chess: &mut ChessBoard, mv: &MoveInput) -> AppResult<ChessMove> {
    chess.make_move_coords(&mv.from, &mv.to, mv.promotion.as_deref())
}

pub fn decode_reasons_for_input(
    fen: &str,
    mv: &MoveInput,
    score_cp: i32,
) -> AppResult<Vec<String>> {
    let board = ChessBoard::from_fen_unchecked(fen)?;
    let mut probe = board.clone();
    let executed = probe.make_move_coords(&mv.from, &mv.to, mv.promotion.as_deref())?;
    Ok(decode_move_reasons(&board, &executed, Some(score_cp)))
}

pub fn square_index_checked(sq: &str) -> Option<u8> {
    square_to_index(sq)
}

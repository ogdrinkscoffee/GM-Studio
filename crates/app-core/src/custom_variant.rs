use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::rng::FastRng;
use crate::types::{
    CustomBoardSquare, CustomPieceDef, CustomVariantConfig, CustomVariantRules, PieceColor,
    PieceType, VariantId, WinConditions,
};
use crate::variants::{
    chess_variants, generate_chess960_fen, generate_transcendental_fen,
};

pub fn all_custom_piece_defs() -> Vec<CustomPieceDef> {
    vec![
        CustomPieceDef {
            piece_type: PieceType::K,
            name: "King / Raja".to_string(),
            hindi_name: Some("Raja".to_string()),
            tagline: "Moves 1 step in any direction".to_string(),
            description: "The royal piece. Must be defended against checkmate.".to_string(),
            icon: "K".to_string(),
            is_fairy: false,
        },
        CustomPieceDef {
            piece_type: PieceType::Q,
            name: "Queen".to_string(),
            hindi_name: None,
            tagline: "Slides orthogonally & diagonally".to_string(),
            description: "Most powerful modern piece combining Rook and Bishop powers.".to_string(),
            icon: "Q".to_string(),
            is_fairy: false,
        },
        CustomPieceDef {
            piece_type: PieceType::R,
            name: "Rook / Ratha".to_string(),
            hindi_name: Some("Ratha (Chariot)".to_string()),
            tagline: "Slides orthogonally any distance".to_string(),
            description: "Ancient chariot; powerful linear flank attacker.".to_string(),
            icon: "R".to_string(),
            is_fairy: false,
        },
        CustomPieceDef {
            piece_type: PieceType::B,
            name: "Bishop".to_string(),
            hindi_name: None,
            tagline: "Slides diagonally any distance".to_string(),
            description: "Long-range diagonal attacker bound to one square color.".to_string(),
            icon: "B".to_string(),
            is_fairy: false,
        },
        CustomPieceDef {
            piece_type: PieceType::N,
            name: "Knight / Ashva".to_string(),
            hindi_name: Some("Ashva (Horse)".to_string()),
            tagline: "Jumps in a 2x1 L-shape".to_string(),
            description: "Hops over any intervening piece on the board.".to_string(),
            icon: "N".to_string(),
            is_fairy: false,
        },
        CustomPieceDef {
            piece_type: PieceType::P,
            name: "Pawn / Padati".to_string(),
            hindi_name: Some("Padati (Infantry)".to_string()),
            tagline: "Steps forward, captures diagonally".to_string(),
            description: "Foot soldier. Promotes upon reaching the far rank.".to_string(),
            icon: "P".to_string(),
            is_fairy: false,
        },
        CustomPieceDef {
            piece_type: PieceType::E,
            name: "Elephant / Gaja".to_string(),
            hindi_name: Some("Gaja (Elephant)".to_string()),
            tagline: "Leaps exactly 2 squares diagonally".to_string(),
            description: "Ancestral Chaturanga piece. Jumps over any intervening square/piece.".to_string(),
            icon: "E".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::F,
            name: "Mantri / Ferz".to_string(),
            hindi_name: Some("Mantri (Counselor)".to_string()),
            tagline: "Moves 1 square diagonally".to_string(),
            description: "Ancestral counselor in Chaturanga. Short-range defensive bodyguard.".to_string(),
            icon: "F".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::C,
            name: "Chancellor".to_string(),
            hindi_name: None,
            tagline: "Compound of Rook + Knight".to_string(),
            description: "Moves as either a Rook or a Knight. Tremendous tactical power.".to_string(),
            icon: "C".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::A,
            name: "Archbishop".to_string(),
            hindi_name: None,
            tagline: "Compound of Bishop + Knight".to_string(),
            description: "Moves as either a Bishop or a Knight. Delivers devastating forks.".to_string(),
            icon: "A".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::Z,
            name: "Amazon".to_string(),
            hindi_name: None,
            tagline: "Compound of Queen + Knight".to_string(),
            description: "Supreme super-piece combining Queen sliding with Knight hopping.".to_string(),
            icon: "Z".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::O,
            name: "Cannon / Pao".to_string(),
            hindi_name: None,
            tagline: "Slides like Rook, hops 1 piece to capture".to_string(),
            description: "Xiangqi siege weapon. Moves freely orthogonally, needs a screen to strike.".to_string(),
            icon: "O".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::M,
            name: "Guard / Mann".to_string(),
            hindi_name: None,
            tagline: "Moves 1 step in any direction".to_string(),
            description: "Moves like a King, but is non-royal and can be captured.".to_string(),
            icon: "M".to_string(),
            is_fairy: true,
        },
        CustomPieceDef {
            piece_type: PieceType::D,
            name: "Duck Blocker".to_string(),
            hindi_name: None,
            tagline: "Impassable neutral blocker".to_string(),
            description: "Neutral obstacle that blocks movement and captures for both sides.".to_string(),
            icon: "D".to_string(),
            is_fairy: true,
        },
    ]
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CustomCastlingRights {
    #[serde(rename = "wK")]
    pub wk: bool,
    #[serde(rename = "wQ")]
    pub wq: bool,
    #[serde(rename = "bK")]
    pub bk: bool,
    #[serde(rename = "bQ")]
    pub bq: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GridPos {
    pub row: usize,
    pub col: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShieldedPos {
    pub row: usize,
    pub col: usize,
    pub protected_color: PieceColor,
    pub expires_after_turn: PieceColor,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomMove {
    pub from_row: usize,
    pub from_col: usize,
    pub to_row: usize,
    pub to_col: usize,
    pub piece: CustomBoardSquare,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured: Option<CustomBoardSquare>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub promotion: Option<PieceType>,
    pub san: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_castle: Option<char>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_en_passant: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ep_capture_row: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ep_capture_col: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitialPieceTypes {
    pub w: Vec<PieceType>,
    pub b: Vec<PieceType>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CustomWinner {
    W,
    B,
    Draw,
}

impl CustomWinner {
    pub fn from_color(c: PieceColor) -> Self {
        match c {
            PieceColor::W => CustomWinner::W,
            PieceColor::B => CustomWinner::B,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomGameState {
    pub config: CustomVariantConfig,
    pub grid: Vec<Vec<Option<CustomBoardSquare>>>,
    pub turn: PieceColor,
    pub move_number: u32,
    pub history: Vec<CustomMove>,
    pub duck_pos: Option<GridPos>,
    pub white_checks: u32,
    pub black_checks: u32,
    pub winner: Option<CustomWinner>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub win_reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub en_passant_target: Option<GridPos>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub castling_rights: Option<CustomCastlingRights>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shielded_pos: Option<ShieldedPos>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gladiator_used: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initial_piece_types: Option<InitialPieceTypes>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending_racing_kings_white_goal: Option<bool>,
}

#[inline]
pub fn is_within_board(row: isize, col: isize, height: usize, width: usize) -> bool {
    row >= 0 && (row as usize) < height && col >= 0 && (col as usize) < width
}

pub fn coords_to_square(row: usize, col: usize, height: usize) -> String {
    let file = (b'a' + (col as u8)) as char;
    let rank = height.saturating_sub(row);
    format!("{file}{rank}")
}

pub fn create_empty_grid(width: usize, height: usize) -> Vec<Vec<Option<CustomBoardSquare>>> {
    vec![vec![None; width]; height]
}

pub fn compute_initial_piece_types(
    grid: &[Vec<Option<CustomBoardSquare>>],
) -> InitialPieceTypes {
    let mut w = Vec::new();
    let mut b = Vec::new();
    for row in grid {
        for sq in row.iter().flatten() {
            if sq.piece_type == PieceType::D {
                continue;
            }
            let target = if sq.color == PieceColor::W { &mut w } else { &mut b };
            if !target.contains(&sq.piece_type) {
                target.push(sq.piece_type);
            }
        }
    }
    InitialPieceTypes { w, b }
}

pub fn infer_castling_rights(
    grid: &[Vec<Option<CustomBoardSquare>>],
    rules: &CustomVariantRules,
) -> CustomCastlingRights {
    if !rules.castling || grid.is_empty() || grid[0].len() != 8 {
        return CustomCastlingRights {
            wk: false,
            wq: false,
            bk: false,
            bq: false,
        };
    }
    let h = grid.len();
    let is_piece = |r: usize, c: usize, pt: PieceType, color: PieceColor| -> bool {
        grid.get(r)
            .and_then(|row| row.get(c))
            .and_then(|sq| sq.as_ref())
            .is_some_and(|p| p.piece_type == pt && p.color == color)
    };
    let w_king = is_piece(h - 1, 4, PieceType::K, PieceColor::W);
    let b_king = is_piece(0, 4, PieceType::K, PieceColor::B);
    CustomCastlingRights {
        wk: w_king && is_piece(h - 1, 7, PieceType::R, PieceColor::W),
        wq: w_king && is_piece(h - 1, 0, PieceType::R, PieceColor::W),
        bk: b_king && is_piece(0, 7, PieceType::R, PieceColor::B),
        bq: b_king && is_piece(0, 0, PieceType::R, PieceColor::B),
    }
}

pub fn create_custom_game_state(config: CustomVariantConfig, turn: PieceColor) -> CustomGameState {
    let grid = config.grid.clone();
    let castling_rights = infer_castling_rights(&grid, &config.rules);
    let initial_piece_types = compute_initial_piece_types(&grid);
    CustomGameState {
        config,
        grid,
        turn,
        move_number: 1,
        history: Vec::new(),
        duck_pos: None,
        white_checks: 0,
        black_checks: 0,
        winner: None,
        win_reason: None,
        en_passant_target: None,
        castling_rights: Some(castling_rights),
        shielded_pos: None,
        gladiator_used: Some(false),
        initial_piece_types: Some(initial_piece_types),
        pending_racing_kings_white_goal: Some(false),
    }
}

pub fn fen_to_grid(fen: &str) -> Vec<Vec<Option<CustomBoardSquare>>> {
    let placement = fen.split(' ').next().unwrap_or("");
    let mut grid = Vec::new();
    for row_str in placement.split('/') {
        let mut row = Vec::new();
        for ch in row_str.chars() {
            if let Some(digit) = ch.to_digit(10) {
                for _ in 0..digit {
                    row.push(None);
                }
            } else if let Some(pt) = PieceType::from_char(ch) {
                let color = if ch.is_ascii_uppercase() {
                    PieceColor::W
                } else {
                    PieceColor::B
                };
                row.push(Some(CustomBoardSquare {
                    piece_type: pt,
                    color,
                    absorbed: None,
                }));
            }
        }
        grid.push(row);
    }
    grid
}

#[derive(Debug, Clone, Default)]
pub struct PieceMoveOptions {
    pub en_passant_target: Option<GridPos>,
    pub castling_rights: Option<CustomCastlingRights>,
    pub shielded_pos: Option<ShieldedPos>,
    pub attack_only: bool,
}

fn is_shielded_target(row: usize, col: usize, shielded: Option<&ShieldedPos>) -> bool {
    shielded.is_some_and(|s| s.row == row && s.col == col)
}

pub fn get_piece_moves(
    grid: &[Vec<Option<CustomBoardSquare>>],
    row: usize,
    col: usize,
    rules: &CustomVariantRules,
    duck_pos: Option<GridPos>,
    options: &PieceMoveOptions,
) -> Vec<CustomMove> {
    let height = grid.len();
    if height == 0 {
        return Vec::new();
    }
    let width = grid[0].len();
    let Some(square) = grid.get(row).and_then(|r| r.get(col)).and_then(|s| s.as_ref()) else {
        return Vec::new();
    };

    let moves_cell = std::cell::RefCell::new(Vec::new());
    let seen_keys_cell = std::cell::RefCell::new(HashSet::new());
    let color = square.color;
    let is_white = color == PieceColor::W;
    let base_type = square.piece_type;
    let promo_target = rules.promotion_piece.unwrap_or(PieceType::Q);

    let push_move = |m: CustomMove| {
        let promo_c = m.promotion.map(|p| p.as_char()).unwrap_or(' ');
        let castle_c = m.is_castle.unwrap_or(' ');
        let key = (m.to_row, m.to_col, promo_c, castle_c);
        if seen_keys_cell.borrow_mut().insert(key) {
            moves_cell.borrow_mut().push(m);
        }
    };

    let can_capture_target = |target: &CustomBoardSquare, tr: usize, tc: usize| -> bool {
        if target.piece_type == PieceType::D {
            return false;
        }
        if is_shielded_target(tr, tc, options.shielded_pos.as_ref()) {
            return false;
        }
        if rules.atomic_explosions && base_type == PieceType::K {
            return false;
        }
        if target.color != color {
            return true;
        }
        if rules.anti_queen.unwrap_or(false)
            && base_type == PieceType::Q
            && target.piece_type != PieceType::K
        {
            return true;
        }
        false
    };

    let add_move_if_valid =
        |tr: isize, tc: isize, is_capture_only: bool, is_step_only: bool, piece_label: PieceType| {
            if !is_within_board(tr, tc, height, width) {
                return;
            }
            let r = tr as usize;
            let c = tc as usize;
            if duck_pos.is_some_and(|d| d.row == r && d.col == c) {
                return;
            }
            let target = grid[r][c].as_ref();
            if target.is_some_and(|t| t.piece_type == PieceType::D) {
                return;
            }
            let label_upper = piece_label.as_char().to_ascii_uppercase();
            if target.is_none() {
                if !is_capture_only {
                    push_move(CustomMove {
                        from_row: row,
                        from_col: col,
                        to_row: r,
                        to_col: c,
                        piece: square.clone(),
                        captured: None,
                        promotion: None,
                        san: format!("{}{}", label_upper, coords_to_square(r, c, height)),
                        is_castle: None,
                        is_en_passant: None,
                        ep_capture_row: None,
                        ep_capture_col: None,
                    });
                }
                return;
            }
            if !is_step_only {
                if let Some(t) = target {
                    if can_capture_target(t, r, c) {
                        push_move(CustomMove {
                            from_row: row,
                            from_col: col,
                            to_row: r,
                            to_col: c,
                            piece: square.clone(),
                            captured: Some(t.clone()),
                            promotion: None,
                            san: format!("{}x{}", label_upper, coords_to_square(r, c, height)),
                            is_castle: None,
                            is_en_passant: None,
                            ep_capture_row: None,
                            ep_capture_col: None,
                        });
                    }
                }
            }
        };

    let slide_ray = |dr: isize, dc: isize, piece_label: PieceType| {
        let mut r = row as isize + dr;
        let mut c = col as isize + dc;
        let label_upper = piece_label.as_char().to_ascii_uppercase();
        while is_within_board(r, c, height, width) {
            let ur = r as usize;
            let uc = c as usize;
            if duck_pos.is_some_and(|d| d.row == ur && d.col == uc) {
                break;
            }
            match &grid[ur][uc] {
                None => {
                    push_move(CustomMove {
                        from_row: row,
                        from_col: col,
                        to_row: ur,
                        to_col: uc,
                        piece: square.clone(),
                        captured: None,
                        promotion: None,
                        san: format!("{}{}", label_upper, coords_to_square(ur, uc, height)),
                        is_castle: None,
                        is_en_passant: None,
                        ep_capture_row: None,
                        ep_capture_col: None,
                    });
                }
                Some(t) => {
                    if can_capture_target(t, ur, uc) {
                        push_move(CustomMove {
                            from_row: row,
                            from_col: col,
                            to_row: ur,
                            to_col: uc,
                            piece: square.clone(),
                            captured: Some(t.clone()),
                            promotion: None,
                            san: format!("{}x{}", label_upper, coords_to_square(ur, uc, height)),
                            is_castle: None,
                            is_en_passant: None,
                            ep_capture_row: None,
                            ep_capture_col: None,
                        });
                    }
                    break;
                }
            }
            r += dr;
            c += dc;
        }
    };

    let mut movement_profiles = vec![base_type];
    if rules.absorption.unwrap_or(false) {
        if let Some(absorbed) = &square.absorbed {
            for &ab in absorbed {
                if ab != base_type && ab != PieceType::D && !movement_profiles.contains(&ab) {
                    movement_profiles.push(ab);
                }
            }
        }
    }

    for active_type in movement_profiles {
        match active_type {
            PieceType::P => {
                let reverse_pawns = rules.reverse_pawns.unwrap_or(false);
                let forward_dir: isize = if reverse_pawns {
                    if is_white { 1 } else { -1 }
                } else if is_white {
                    -1
                } else {
                    1
                };
                let default_start_row = if reverse_pawns {
                    if is_white { 1 } else { height.saturating_sub(2) }
                } else if is_white {
                    height.saturating_sub(2)
                } else {
                    1
                };
                let promo_row = if reverse_pawns {
                    if is_white { height.saturating_sub(1) } else { 0 }
                } else if is_white {
                    0
                } else {
                    height.saturating_sub(1)
                };
                let can_double = rules.pawn_double_step
                    && (row == default_start_row
                        || (rules.horde.unwrap_or(false)
                            && is_white
                            && row >= height.saturating_sub(2)));

                if !options.attack_only {
                    let f1_r = row as isize + forward_dir;
                    if is_within_board(f1_r, col as isize, height, width) {
                        let ur = f1_r as usize;
                        if grid[ur][col].is_none()
                            && !duck_pos.is_some_and(|d| d.row == ur && d.col == col)
                        {
                            let is_promo = ur == promo_row && base_type == PieceType::P;
                            let sq_str = coords_to_square(ur, col, height);
                            push_move(CustomMove {
                                from_row: row,
                                from_col: col,
                                to_row: ur,
                                to_col: col,
                                piece: square.clone(),
                                captured: None,
                                promotion: if is_promo { Some(promo_target) } else { None },
                                san: if is_promo {
                                    format!("{sq_str}={}", promo_target.as_char().to_ascii_uppercase())
                                } else {
                                    sq_str
                                },
                                is_castle: None,
                                is_en_passant: None,
                                ep_capture_row: None,
                                ep_capture_col: None,
                            });

                            if can_double {
                                let f2_r = row as isize + forward_dir * 2;
                                if is_within_board(f2_r, col as isize, height, width) {
                                    let ur2 = f2_r as usize;
                                    if grid[ur2][col].is_none()
                                        && !duck_pos.is_some_and(|d| d.row == ur2 && d.col == col)
                                    {
                                        push_move(CustomMove {
                                            from_row: row,
                                            from_col: col,
                                            to_row: ur2,
                                            to_col: col,
                                            piece: square.clone(),
                                            captured: None,
                                            promotion: None,
                                            san: coords_to_square(ur2, col, height),
                                            is_castle: None,
                                            is_en_passant: None,
                                            ep_capture_row: None,
                                            ep_capture_col: None,
                                        });
                                    }
                                }
                            }
                        }
                    }
                }

                for dc in [-1isize, 1] {
                    let cap_r = row as isize + forward_dir;
                    let cap_c = col as isize + dc;
                    if !is_within_board(cap_r, cap_c, height, width) {
                        continue;
                    }
                    let ur = cap_r as usize;
                    let uc = cap_c as usize;
                    if duck_pos.is_some_and(|d| d.row == ur && d.col == uc) {
                        continue;
                    }
                    let from_file = (b'a' + col as u8) as char;
                    if let Some(t) = &grid[ur][uc] {
                        if t.piece_type != PieceType::D
                            && t.color != color
                            && !is_shielded_target(ur, uc, options.shielded_pos.as_ref())
                        {
                            let is_promo = ur == promo_row && base_type == PieceType::P;
                            let suffix = if is_promo {
                                format!("={}", promo_target.as_char().to_ascii_uppercase())
                            } else {
                                String::new()
                            };
                            push_move(CustomMove {
                                from_row: row,
                                from_col: col,
                                to_row: ur,
                                to_col: uc,
                                piece: square.clone(),
                                captured: Some(t.clone()),
                                promotion: if is_promo { Some(promo_target) } else { None },
                                san: format!("{from_file}x{}{suffix}", coords_to_square(ur, uc, height)),
                                is_castle: None,
                                is_en_passant: None,
                                ep_capture_row: None,
                                ep_capture_col: None,
                            });
                        }
                    } else if !options.attack_only && rules.en_passant {
                        if let Some(ep) = options.en_passant_target {
                            if ep.row == ur && ep.col == uc {
                                if let Some(ep_pawn) = &grid[row][uc] {
                                    if ep_pawn.piece_type == PieceType::P
                                        && ep_pawn.color != color
                                        && !is_shielded_target(
                                            row,
                                            uc,
                                            options.shielded_pos.as_ref(),
                                        )
                                    {
                                        push_move(CustomMove {
                                            from_row: row,
                                            from_col: col,
                                            to_row: ur,
                                            to_col: uc,
                                            piece: square.clone(),
                                            captured: Some(ep_pawn.clone()),
                                            promotion: None,
                                            san: format!(
                                                "{from_file}x{}",
                                                coords_to_square(ur, uc, height)
                                            ),
                                            is_castle: None,
                                            is_en_passant: Some(true),
                                            ep_capture_row: Some(row),
                                            ep_capture_col: Some(uc),
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
            }
            PieceType::N => {
                const JUMPS: [(isize, isize); 8] = [
                    (-2, -1),
                    (-2, 1),
                    (-1, -2),
                    (-1, 2),
                    (1, -2),
                    (1, 2),
                    (2, -1),
                    (2, 1),
                ];
                for (dr, dc) in JUMPS {
                    let r1 = row as isize + dr;
                    let c1 = col as isize + dc;
                    add_move_if_valid(r1, c1, false, false, base_type);
                    if rules.knightmare.unwrap_or(false) && is_within_board(r1, c1, height, width) {
                        let ur1 = r1 as usize;
                        let uc1 = c1 as usize;
                        if grid[ur1][uc1].is_none()
                            && !duck_pos.is_some_and(|d| d.row == ur1 && d.col == uc1)
                        {
                            for (dr2, dc2) in JUMPS {
                                let r2 = r1 + dr2;
                                let c2 = c1 + dc2;
                                if r2 == row as isize && c2 == col as isize {
                                    continue;
                                }
                                add_move_if_valid(r2, c2, false, false, base_type);
                            }
                        }
                    }
                }
            }
            PieceType::B => {
                for (dr, dc) in [(-1, -1), (-1, 1), (1, -1), (1, 1)] {
                    slide_ray(dr, dc, base_type);
                }
            }
            PieceType::R => {
                for (dr, dc) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                    slide_ray(dr, dc, base_type);
                }
            }
            PieceType::Q => {
                for (dr, dc) in [
                    (-1, 0),
                    (1, 0),
                    (0, -1),
                    (0, 1),
                    (-1, -1),
                    (-1, 1),
                    (1, -1),
                    (1, 1),
                ] {
                    slide_ray(dr, dc, base_type);
                }
            }
            PieceType::K => {
                for dr in -1..=1 {
                    for dc in -1..=1 {
                        if dr == 0 && dc == 0 {
                            continue;
                        }
                        add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                    }
                }
                if active_type == PieceType::K
                    && !options.attack_only
                    && rules.castling
                    && width == 8
                    && col == 4
                {
                    if let Some(cr) = options.castling_rights {
                        let home_row = if is_white { height - 1 } else { 0 };
                        let opp_color = color.opposite();
                        let can_k = if is_white { cr.wk } else { cr.bk };
                        let can_q = if is_white { cr.wq } else { cr.bq };
                        if row == home_row {
                            let duck_blocks = |r: usize, c: usize| -> bool {
                                duck_pos.is_some_and(|d| d.row == r && d.col == c)
                            };
                            let king_attacked =
                                is_square_attacked(grid, home_row, 4, opp_color, rules, duck_pos);
                            if can_k
                                && !king_attacked
                                && grid[home_row][7]
                                    .as_ref()
                                    .is_some_and(|p| p.piece_type == PieceType::R && p.color == color)
                                && grid[home_row][5].is_none()
                                && grid[home_row][6].is_none()
                                && !duck_blocks(home_row, 5)
                                && !duck_blocks(home_row, 6)
                                && !is_square_attacked(grid, home_row, 5, opp_color, rules, duck_pos)
                                && !is_square_attacked(grid, home_row, 6, opp_color, rules, duck_pos)
                            {
                                push_move(CustomMove {
                                    from_row: row,
                                    from_col: col,
                                    to_row: home_row,
                                    to_col: 6,
                                    piece: square.clone(),
                                    captured: None,
                                    promotion: None,
                                    san: "O-O".to_string(),
                                    is_castle: Some('k'),
                                    is_en_passant: None,
                                    ep_capture_row: None,
                                    ep_capture_col: None,
                                });
                            }
                            if can_q
                                && !king_attacked
                                && grid[home_row][0]
                                    .as_ref()
                                    .is_some_and(|p| p.piece_type == PieceType::R && p.color == color)
                                && grid[home_row][1].is_none()
                                && grid[home_row][2].is_none()
                                && grid[home_row][3].is_none()
                                && !duck_blocks(home_row, 1)
                                && !duck_blocks(home_row, 2)
                                && !duck_blocks(home_row, 3)
                                && !is_square_attacked(grid, home_row, 3, opp_color, rules, duck_pos)
                                && !is_square_attacked(grid, home_row, 2, opp_color, rules, duck_pos)
                            {
                                push_move(CustomMove {
                                    from_row: row,
                                    from_col: col,
                                    to_row: home_row,
                                    to_col: 2,
                                    piece: square.clone(),
                                    captured: None,
                                    promotion: None,
                                    san: "O-O-O".to_string(),
                                    is_castle: Some('q'),
                                    is_en_passant: None,
                                    ep_capture_row: None,
                                    ep_capture_col: None,
                                });
                            }
                        }
                    }
                }
            }
            PieceType::E => {
                for (dr, dc) in [(-2, -2), (-2, 2), (2, -2), (2, 2)] {
                    add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                }
            }
            PieceType::F => {
                for (dr, dc) in [(-1, -1), (-1, 1), (1, -1), (1, 1)] {
                    add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                }
            }
            PieceType::C => {
                for (dr, dc) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                    slide_ray(dr, dc, base_type);
                }
                const JUMPS: [(isize, isize); 8] = [
                    (-2, -1),
                    (-2, 1),
                    (-1, -2),
                    (-1, 2),
                    (1, -2),
                    (1, 2),
                    (2, -1),
                    (2, 1),
                ];
                for (dr, dc) in JUMPS {
                    add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                }
            }
            PieceType::A => {
                for (dr, dc) in [(-1, -1), (-1, 1), (1, -1), (1, 1)] {
                    slide_ray(dr, dc, base_type);
                }
                const JUMPS: [(isize, isize); 8] = [
                    (-2, -1),
                    (-2, 1),
                    (-1, -2),
                    (-1, 2),
                    (1, -2),
                    (1, 2),
                    (2, -1),
                    (2, 1),
                ];
                for (dr, dc) in JUMPS {
                    add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                }
            }
            PieceType::Z => {
                for (dr, dc) in [
                    (-1, 0),
                    (1, 0),
                    (0, -1),
                    (0, 1),
                    (-1, -1),
                    (-1, 1),
                    (1, -1),
                    (1, 1),
                ] {
                    slide_ray(dr, dc, base_type);
                }
                const JUMPS: [(isize, isize); 8] = [
                    (-2, -1),
                    (-2, 1),
                    (-1, -2),
                    (-1, 2),
                    (1, -2),
                    (1, 2),
                    (2, -1),
                    (2, 1),
                ];
                for (dr, dc) in JUMPS {
                    add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                }
            }
            PieceType::O => {
                let label_upper = base_type.as_char().to_ascii_uppercase();
                for (dr, dc) in [(-1isize, 0isize), (1, 0), (0, -1), (0, 1)] {
                    let mut r = row as isize + dr;
                    let mut c = col as isize + dc;
                    let mut hopped = false;
                    while is_within_board(r, c, height, width) {
                        let ur = r as usize;
                        let uc = c as usize;
                        if duck_pos.is_some_and(|d| d.row == ur && d.col == uc) {
                            break;
                        }
                        match &grid[ur][uc] {
                            None if !hopped => {
                                if !options.attack_only {
                                    push_move(CustomMove {
                                        from_row: row,
                                        from_col: col,
                                        to_row: ur,
                                        to_col: uc,
                                        piece: square.clone(),
                                        captured: None,
                                        promotion: None,
                                        san: format!(
                                            "{}{}",
                                            label_upper,
                                            coords_to_square(ur, uc, height)
                                        ),
                                        is_castle: None,
                                        is_en_passant: None,
                                        ep_capture_row: None,
                                        ep_capture_col: None,
                                    });
                                }
                            }
                            Some(_) if !hopped => {
                                hopped = true;
                            }
                            Some(target) => {
                                if target.piece_type != PieceType::D
                                    && target.color != color
                                    && !is_shielded_target(ur, uc, options.shielded_pos.as_ref())
                                {
                                    push_move(CustomMove {
                                        from_row: row,
                                        from_col: col,
                                        to_row: ur,
                                        to_col: uc,
                                        piece: square.clone(),
                                        captured: Some(target.clone()),
                                        promotion: None,
                                        san: format!(
                                            "{}x{}",
                                            label_upper,
                                            coords_to_square(ur, uc, height)
                                        ),
                                        is_castle: None,
                                        is_en_passant: None,
                                        ep_capture_row: None,
                                        ep_capture_col: None,
                                    });
                                }
                                break;
                            }
                            None => {}
                        }
                        r += dr;
                        c += dc;
                    }
                }
            }
            PieceType::M => {
                for dr in -1..=1 {
                    for dc in -1..=1 {
                        if dr == 0 && dc == 0 {
                            continue;
                        }
                        add_move_if_valid(row as isize + dr, col as isize + dc, false, false, base_type);
                    }
                }
            }
            PieceType::D => {}
        }
    }

    moves_cell.into_inner()
}

pub fn find_king_position(
    grid: &[Vec<Option<CustomBoardSquare>>],
    color: PieceColor,
) -> Option<GridPos> {
    for (r, row) in grid.iter().enumerate() {
        for (c, cell) in row.iter().enumerate() {
            if let Some(p) = cell {
                if p.color == color && p.piece_type == PieceType::K {
                    return Some(GridPos { row: r, col: c });
                }
            }
        }
    }
    None
}

pub fn is_square_attacked(
    grid: &[Vec<Option<CustomBoardSquare>>],
    target_row: usize,
    target_col: usize,
    by_color: PieceColor,
    rules: &CustomVariantRules,
    duck_pos: Option<GridPos>,
) -> bool {
    let opts = PieceMoveOptions {
        attack_only: true,
        ..Default::default()
    };
    for (r, row) in grid.iter().enumerate() {
        for (c, cell) in row.iter().enumerate() {
            if let Some(p) = cell {
                if p.color == by_color && p.piece_type != PieceType::D {
                    let opp_moves = get_piece_moves(grid, r, c, rules, duck_pos, &opts);
                    if opp_moves
                        .iter()
                        .any(|m| m.to_row == target_row && m.to_col == target_col)
                    {
                        return true;
                    }
                }
            }
        }
    }
    false
}

pub fn is_king_in_check(
    grid: &[Vec<Option<CustomBoardSquare>>],
    color: PieceColor,
    rules: &CustomVariantRules,
    duck_pos: Option<GridPos>,
) -> bool {
    let Some(king_pos) = find_king_position(grid, color) else {
        return false;
    };
    is_square_attacked(
        grid,
        king_pos.row,
        king_pos.col,
        color.opposite(),
        rules,
        duck_pos,
    )
}

fn apply_raw_move(
    grid: &[Vec<Option<CustomBoardSquare>>],
    mv: &CustomMove,
    rules: &CustomVariantRules,
) -> Vec<Vec<Option<CustomBoardSquare>>> {
    let height = grid.len();
    let width = grid.first().map(|r| r.len()).unwrap_or(0);
    let mut next_grid = grid.to_vec();
    let mut moving_piece = mv.piece.clone();
    if let Some(promo) = mv.promotion {
        moving_piece.piece_type = promo;
    }

    if rules.absorption.unwrap_or(false) && !rules.atomic_explosions {
        if let Some(cap) = &mv.captured {
            let mut existing = moving_piece.absorbed.clone().unwrap_or_default();
            if cap.piece_type != moving_piece.piece_type
                && cap.piece_type != PieceType::D
                && !existing.contains(&cap.piece_type)
            {
                existing.push(cap.piece_type);
            }
            if let Some(cap_ab) = &cap.absorbed {
                for &ab in cap_ab {
                    if ab != moving_piece.piece_type
                        && ab != PieceType::D
                        && !existing.contains(&ab)
                    {
                        existing.push(ab);
                    }
                }
            }
            moving_piece.absorbed = Some(existing);
        }
    }

    next_grid[mv.from_row][mv.from_col] = None;
    next_grid[mv.to_row][mv.to_col] = Some(moving_piece);

    if mv.is_en_passant.unwrap_or(false) {
        if let (Some(er), Some(ec)) = (mv.ep_capture_row, mv.ep_capture_col) {
            if er < height && ec < width {
                next_grid[er][ec] = None;
            }
        }
    }

    if let Some(side) = mv.is_castle {
        if width == 8 {
            let home_row = mv.from_row;
            if side == 'k' {
                let rook = next_grid[home_row][7].take();
                next_grid[home_row][5] = rook;
            } else if side == 'q' {
                let rook = next_grid[home_row][0].take();
                next_grid[home_row][3] = rook;
            }
        }
    }

    if rules.atomic_explosions && mv.captured.is_some() {
        next_grid[mv.to_row][mv.to_col] = None;
        for dr in -1isize..=1 {
            for dc in -1isize..=1 {
                let ar = mv.to_row as isize + dr;
                let ac = mv.to_col as isize + dc;
                if is_within_board(ar, ac, height, width) {
                    let ur = ar as usize;
                    let uc = ac as usize;
                    if let Some(adj) = &next_grid[ur][uc] {
                        if adj.piece_type != PieceType::P {
                            next_grid[ur][uc] = None;
                        }
                    }
                }
            }
        }
    }

    next_grid
}

fn get_pseudo_legal_moves_for_color(
    grid: &[Vec<Option<CustomBoardSquare>>],
    color: PieceColor,
    rules: &CustomVariantRules,
    duck_pos: Option<GridPos>,
    options: &PieceMoveOptions,
) -> Vec<CustomMove> {
    let mut all = Vec::new();
    for (r, row) in grid.iter().enumerate() {
        for (c, cell) in row.iter().enumerate() {
            if let Some(p) = cell {
                if p.color == color && p.piece_type != PieceType::D {
                    all.extend(get_piece_moves(grid, r, c, rules, duck_pos, options));
                }
            }
        }
    }
    all
}

pub fn get_all_legal_moves(state: &CustomGameState) -> Vec<CustomMove> {
    let rules = &state.config.rules;
    let castling_rights = state
        .castling_rights
        .unwrap_or_else(|| infer_castling_rights(&state.grid, rules));
    let opponent = state.turn.opposite();

    let opts = PieceMoveOptions {
        en_passant_target: state.en_passant_target,
        castling_rights: Some(castling_rights),
        shielded_pos: state.shielded_pos.clone(),
        attack_only: false,
    };

    let mut filtered =
        get_pseudo_legal_moves_for_color(&state.grid, state.turn, rules, state.duck_pos, &opts);

    if rules.mandatory_captures {
        let caps: Vec<CustomMove> = filtered
            .iter()
            .filter(|m| m.captured.is_some())
            .cloned()
            .collect();
        if !caps.is_empty() {
            return caps;
        }
        return filtered;
    }

    if rules.atomic_explosions && find_king_position(&state.grid, state.turn).is_some() {
        filtered.retain(|m| {
            let sim_grid = apply_raw_move(&state.grid, m, rules);
            if find_king_position(&sim_grid, state.turn).is_none() {
                return false;
            }
            if find_king_position(&sim_grid, opponent).is_some()
                && is_king_in_check(&sim_grid, state.turn, rules, state.duck_pos)
            {
                return false;
            }
            true
        });
        return filtered;
    }

    if rules.win_conditions.racing_kings {
        filtered.retain(|m| {
            let sim_grid = apply_raw_move(&state.grid, m, rules);
            !is_king_in_check(&sim_grid, state.turn, rules, state.duck_pos)
                && !is_king_in_check(&sim_grid, opponent, rules, state.duck_pos)
        });
        return filtered;
    }

    if rules.checkless.unwrap_or(false) {
        filtered.retain(|m| {
            let sim_grid = apply_raw_move(&state.grid, m, rules);
            if !is_king_in_check(&sim_grid, opponent, rules, state.duck_pos) {
                return true;
            }
            let opp_replies = get_pseudo_legal_moves_for_color(
                &sim_grid,
                opponent,
                rules,
                state.duck_pos,
                &PieceMoveOptions::default(),
            );
            let has_escape = opp_replies.iter().any(|reply| {
                let after = apply_raw_move(&sim_grid, reply, rules);
                !is_king_in_check(&after, opponent, rules, state.duck_pos)
            });
            !has_escape
        });
        return filtered;
    }

    let has_king = find_king_position(&state.grid, state.turn).is_some();
    if rules.win_conditions.checkmate
        && !rules.win_conditions.extinction.unwrap_or(false)
        && has_king
    {
        filtered.retain(|m| {
            let sim_grid = apply_raw_move(&state.grid, m, rules);
            !is_king_in_check(&sim_grid, state.turn, rules, state.duck_pos)
        });
    }

    filtered
}

fn update_castling_rights_for_move(
    prev: CustomCastlingRights,
    mv: &CustomMove,
    height: usize,
) -> CustomCastlingRights {
    let mut next = prev;
    if mv.piece.piece_type == PieceType::K {
        if mv.piece.color == PieceColor::W {
            next.wk = false;
            next.wq = false;
        } else {
            next.bk = false;
            next.bq = false;
        }
    }
    let bottom = height.saturating_sub(1);
    if (mv.from_row == bottom && mv.from_col == 7) || (mv.to_row == bottom && mv.to_col == 7) {
        next.wk = false;
    }
    if (mv.from_row == bottom && mv.from_col == 0) || (mv.to_row == bottom && mv.to_col == 0) {
        next.wq = false;
    }
    if (mv.from_row == 0 && mv.from_col == 7) || (mv.to_row == 0 && mv.to_col == 7) {
        next.bk = false;
    }
    if (mv.from_row == 0 && mv.from_col == 0) || (mv.to_row == 0 && mv.to_col == 0) {
        next.bq = false;
    }
    next
}

pub fn execute_custom_move(state: &CustomGameState, mv: &CustomMove) -> CustomGameState {
    let height = state.grid.len();
    let width = state.grid.first().map(|r| r.len()).unwrap_or(0);
    let rules = &state.config.rules;
    let next_grid = apply_raw_move(&state.grid, mv, rules);
    let next_turn = state.turn.opposite();
    let mut next_history = state.history.clone();
    next_history.push(mv.clone());

    let next_ep = if rules.en_passant
        && mv.piece.piece_type == PieceType::P
        && (mv.to_row as isize - mv.from_row as isize).abs() == 2
    {
        Some(GridPos {
            row: (mv.from_row + mv.to_row) / 2,
            col: mv.to_col,
        })
    } else {
        None
    };

    let current_castling = state
        .castling_rights
        .unwrap_or_else(|| infer_castling_rights(&state.grid, rules));
    let next_castling = update_castling_rights_for_move(current_castling, mv, height);

    let mut next_gladiator_used = state.gladiator_used.unwrap_or(false);
    let mut next_shielded = state.shielded_pos.clone();
    if let Some(s) = &next_shielded {
        if s.expires_after_turn == state.turn {
            next_shielded = None;
        }
    }
    if rules.gladiator.unwrap_or(false)
        && !next_gladiator_used
        && mv.captured.is_some()
        && !rules.atomic_explosions
    {
        next_gladiator_used = true;
        next_shielded = Some(ShieldedPos {
            row: mv.to_row,
            col: mv.to_col,
            protected_color: state.turn,
            expires_after_turn: next_turn,
        });
    }

    let mut white_checks = state.white_checks;
    let mut black_checks = state.black_checks;
    let mut winner: Option<CustomWinner> = None;
    let mut win_reason: Option<String> = None;
    let mut pending_rk = state.pending_racing_kings_white_goal.unwrap_or(false);

    let opponent_in_check = is_king_in_check(&next_grid, next_turn, rules, state.duck_pos);
    if opponent_in_check {
        if state.turn == PieceColor::W {
            white_checks += 1;
        } else {
            black_checks += 1;
        }
    }

    let mover_name = if state.turn == PieceColor::W {
        "White"
    } else {
        "Black"
    };

    if rules.win_conditions.center_hill {
        let mid_r1 = height.saturating_sub(1) / 2;
        let mid_r2 = height / 2;
        let mid_c1 = width.saturating_sub(1) / 2;
        let mid_c2 = width / 2;
        if (mv.to_row == mid_r1 || mv.to_row == mid_r2)
            && (mv.to_col == mid_c1 || mv.to_col == mid_c2)
            && mv.piece.piece_type == PieceType::K
        {
            winner = Some(CustomWinner::from_color(state.turn));
            win_reason = Some(format!("{mover_name} King conquered the center hill!"));
        }
    }

    if winner.is_none() && rules.win_conditions.racing_kings {
        let reached_finish = mv.piece.piece_type == PieceType::K && mv.to_row == 0;
        if pending_rk {
            if reached_finish && state.turn == PieceColor::B {
                winner = Some(CustomWinner::Draw);
                win_reason =
                    Some("Racing Kings Draw — Black matched White to the 8th rank!".to_string());
            } else {
                winner = Some(CustomWinner::W);
                win_reason = Some("White King reached the finish rank first!".to_string());
            }
            pending_rk = false;
        } else if reached_finish {
            if state.turn == PieceColor::W {
                let mut probe = state.clone();
                probe.grid = next_grid.clone();
                probe.turn = PieceColor::B;
                probe.en_passant_target = next_ep;
                probe.castling_rights = Some(next_castling);
                let replies = get_all_legal_moves(&probe);
                if replies
                    .iter()
                    .any(|r| r.piece.piece_type == PieceType::K && r.to_row == 0)
                {
                    pending_rk = true;
                } else {
                    winner = Some(CustomWinner::W);
                    win_reason = Some("White King reached the finish rank!".to_string());
                }
            } else {
                winner = Some(CustomWinner::B);
                win_reason = Some("Black King reached the finish rank!".to_string());
            }
        }
    }

    if winner.is_none() && rules.win_conditions.three_check {
        if white_checks >= 3 {
            winner = Some(CustomWinner::W);
            win_reason = Some("White delivered 3 checks!".to_string());
        } else if black_checks >= 3 {
            winner = Some(CustomWinner::B);
            win_reason = Some("Black delivered 3 checks!".to_string());
        }
    }

    if winner.is_none() && rules.win_conditions.bare_king {
        let mut opp_non_king = 0usize;
        for row in &next_grid {
            for p in row.iter().flatten() {
                if p.color == next_turn
                    && p.piece_type != PieceType::K
                    && p.piece_type != PieceType::D
                {
                    opp_non_king += 1;
                }
            }
        }
        if opp_non_king == 0 {
            winner = Some(CustomWinner::from_color(state.turn));
            win_reason = Some(format!("{mover_name} bared the opponent King!"));
        }
    }

    if winner.is_none() && rules.horde.unwrap_or(false) {
        let white_count = next_grid
            .iter()
            .flatten()
            .flatten()
            .filter(|p| p.color == PieceColor::W && p.piece_type != PieceType::D)
            .count();
        if white_count == 0 {
            winner = Some(CustomWinner::B);
            win_reason = Some("Black captured every White piece in the Horde!".to_string());
        }
    }

    let initial_types = state
        .initial_piece_types
        .clone()
        .unwrap_or_else(|| compute_initial_piece_types(&state.config.grid));

    if winner.is_none() && rules.win_conditions.extinction.unwrap_or(false) {
        let mut opp_remaining = HashSet::new();
        for row in &next_grid {
            for p in row.iter().flatten() {
                if p.color == next_turn && p.piece_type != PieceType::D {
                    opp_remaining.insert(p.piece_type);
                }
            }
        }
        let target_list = if next_turn == PieceColor::W {
            &initial_types.w
        } else {
            &initial_types.b
        };
        if let Some(&extinct_type) = target_list.iter().find(|t| !opp_remaining.contains(t)) {
            winner = Some(CustomWinner::from_color(state.turn));
            win_reason = Some(format!(
                "Extinction! {mover_name} eliminated all enemy {}!",
                extinct_type.display_plural()
            ));
        }
    }

    if winner.is_none()
        && !rules.mandatory_captures
        && !rules.win_conditions.extinction.unwrap_or(false)
    {
        let white_king = find_king_position(&next_grid, PieceColor::W).is_some();
        let black_king = find_king_position(&next_grid, PieceColor::B).is_some();
        if !white_king && black_king && !rules.horde.unwrap_or(false) {
            winner = Some(CustomWinner::B);
            win_reason = Some("White King was eliminated!".to_string());
        } else if !black_king && white_king {
            winner = Some(CustomWinner::W);
            win_reason = Some("Black King was eliminated!".to_string());
        }
    }

    if winner.is_none() && rules.mandatory_captures {
        let mover_pieces = next_grid
            .iter()
            .flatten()
            .flatten()
            .filter(|p| p.color == state.turn && p.piece_type != PieceType::D)
            .count();
        if mover_pieces == 0 {
            winner = Some(CustomWinner::from_color(state.turn));
            win_reason = Some(format!(
                "{mover_name} cleared all pieces (Antichess victory)!"
            ));
        }
    }

    let mut next_state = CustomGameState {
        config: state.config.clone(),
        grid: next_grid,
        turn: next_turn,
        move_number: if state.turn == PieceColor::B {
            state.move_number + 1
        } else {
            state.move_number
        },
        history: next_history,
        duck_pos: state.duck_pos,
        white_checks,
        black_checks,
        winner,
        win_reason,
        en_passant_target: next_ep,
        castling_rights: Some(next_castling),
        shielded_pos: next_shielded,
        gladiator_used: Some(next_gladiator_used),
        initial_piece_types: Some(initial_types),
        pending_racing_kings_white_goal: Some(pending_rk),
    };

    if winner.is_none() {
        let next_legal = get_all_legal_moves(&next_state);
        if next_legal.is_empty() {
            let next_name = if next_turn == PieceColor::W {
                "White"
            } else {
                "Black"
            };
            if rules.mandatory_captures {
                next_state.winner = Some(CustomWinner::from_color(next_turn));
                next_state.win_reason = Some(format!(
                    "{next_name} has no legal moves left and wins!"
                ));
            } else if rules.win_conditions.checkmate {
                let has_opp_king = find_king_position(&next_state.grid, next_turn).is_some();
                if has_opp_king && opponent_in_check {
                    next_state.winner = Some(CustomWinner::from_color(state.turn));
                    next_state.win_reason = Some(format!("Checkmate! {mover_name} wins."));
                } else if rules.stalemate_wins.unwrap_or(false) {
                    next_state.winner = Some(CustomWinner::from_color(state.turn));
                    next_state.win_reason = Some(format!(
                        "Stalemate Victory! {mover_name} wins by stalemating the opponent."
                    ));
                } else {
                    next_state.winner = Some(CustomWinner::Draw);
                    next_state.win_reason = Some("Stalemate — no legal moves available.".to_string());
                }
            }
        }
    }

    next_state
}

pub fn evaluate_custom_board(
    grid: &[Vec<Option<CustomBoardSquare>>],
    rules: Option<&CustomVariantRules>,
) -> i32 {
    let mandatory = rules.is_some_and(|r| r.mandatory_captures);
    let racing = rules.is_some_and(|r| r.win_conditions.racing_kings);
    let h = grid.len();
    let mut score = 0i32;

    for (r, row) in grid.iter().enumerate() {
        for cell in row {
            let Some(piece) = cell else {
                continue;
            };
            let mut val = if piece.piece_type == PieceType::K && mandatory {
                150
            } else {
                piece.piece_type.standard_value()
            };
            if let Some(ab) = &piece.absorbed {
                val += (ab.len() as i32) * 140;
            }
            if racing && piece.piece_type == PieceType::K {
                val += ((h.saturating_sub(1).saturating_sub(r)) as i32) * 90;
            }
            if piece.color == PieceColor::W {
                score += val;
            } else {
                score -= val;
            }
        }
    }

    if mandatory {
        -score
    } else {
        score
    }
}

pub fn choose_smart_duck_pos(state: &CustomGameState, rng: &mut FastRng) -> Option<GridPos> {
    let height = state.grid.len();
    if height == 0 {
        return None;
    }
    let width = state.grid[0].len();
    let enemy_color = state.turn;
    let enemy_king = find_king_position(&state.grid, enemy_color);
    let mut candidates: Vec<(usize, usize, f64)> = Vec::new();

    for r in 0..height {
        for c in 0..width {
            if state.grid[r][c].is_some() {
                continue;
            }
            if state.duck_pos.is_some_and(|d| d.row == r && d.col == c) {
                continue;
            }
            let mut s = 0.0f64;
            let center_dist =
                (r as f64 - (height as f64 - 1.0) / 2.0).abs()
                    + (c as f64 - (width as f64 - 1.0) / 2.0).abs();
            s += (6.0 - center_dist).max(0.0);

            if let Some(ek) = enemy_king {
                let kd = (r as isize - ek.row as isize)
                    .abs()
                    .max((c as isize - ek.col as isize).abs());
                if kd == 1 {
                    s += 14.0;
                } else if kd == 2 {
                    s += 6.0;
                }
            }

            for (rr, row) in state.grid.iter().enumerate() {
                for (cc, cell) in row.iter().enumerate() {
                    if let Some(p) = cell {
                        if p.color == enemy_color
                            && matches!(p.piece_type, PieceType::Q | PieceType::R | PieceType::B)
                            && (rr as isize - r as isize).abs() <= 1
                            && (cc as isize - c as isize).abs() <= 1
                        {
                            s += 5.0;
                        }
                    }
                }
            }

            candidates.push((r, c, s + rng.next_f64() * 1.5));
        }
    }

    if candidates.is_empty() {
        return None;
    }
    candidates.sort_by(|a, b| b.2.total_cmp(&a.2));
    Some(GridPos {
        row: candidates[0].0,
        col: candidates[0].1,
    })
}

pub fn get_custom_ai_move(
    state: &CustomGameState,
    blunder_rate: f64,
    rng: &mut FastRng,
) -> Option<CustomMove> {
    let mut legal_moves = get_all_legal_moves(state);
    if legal_moves.is_empty() {
        return None;
    }

    if blunder_rate > 0.0 && rng.next_f64() < blunder_rate && legal_moves.len() > 1 {
        let idx = rng.gen_usize(legal_moves.len());
        return Some(legal_moves[idx].clone());
    }

    let is_white = state.turn == PieceColor::W;
    let rules = &state.config.rules;
    let mut best_score = if is_white { i32::MIN } else { i32::MAX };
    let mut best_move = legal_moves[0].clone();

    legal_moves.sort_by(|a, b| {
        let sa = if a.captured.is_some() { 100 } else { 0 }
            + if a.promotion.is_some() { 80 } else { 0 }
            + if a.is_castle.is_some() { 40 } else { 0 };
        let sb = if b.captured.is_some() { 100 } else { 0 }
            + if b.promotion.is_some() { 80 } else { 0 }
            + if b.is_castle.is_some() { 40 } else { 0 };
        sb.cmp(&sa)
    });

    for mv in legal_moves.iter().take(48) {
        let next_state = execute_custom_move(state, mv);
        if next_state.winner == Some(CustomWinner::from_color(state.turn)) {
            return Some(mv.clone());
        }

        let replies = get_all_legal_moves(&next_state);
        let mut reply_score = if is_white { i32::MAX } else { i32::MIN };

        if replies.is_empty() {
            reply_score = evaluate_custom_board(&next_state.grid, Some(rules));
        } else {
            for r in replies.iter().take(32) {
                let after = execute_custom_move(&next_state, r);
                if after.winner == Some(CustomWinner::from_color(next_state.turn)) {
                    reply_score = if is_white { -19000 } else { 19000 };
                    break;
                }
                let eval_score = evaluate_custom_board(&after.grid, Some(rules));
                if is_white {
                    reply_score = reply_score.min(eval_score);
                } else {
                    reply_score = reply_score.max(eval_score);
                }
            }
        }

        if is_white {
            if reply_score > best_score {
                best_score = reply_score;
                best_move = mv.clone();
            }
        } else if reply_score < best_score {
            best_score = reply_score;
            best_move = mv.clone();
        }
    }

    Some(best_move)
}

pub fn collect_pieces_used(grid: &[Vec<Option<CustomBoardSquare>>]) -> Vec<PieceType> {
    let mut used = Vec::new();
    for row in grid {
        for cell in row.iter().flatten() {
            if !used.contains(&cell.piece_type) {
                used.push(cell.piece_type);
            }
        }
    }
    used
}

fn sq(piece_type: PieceType, color: PieceColor) -> Option<CustomBoardSquare> {
    Some(CustomBoardSquare {
        piece_type,
        color,
        absorbed: None,
    })
}

pub fn default_custom_presets() -> Vec<CustomVariantConfig> {
    let p = |pt: PieceType, c: PieceColor| sq(pt, c);
    vec![
        CustomVariantConfig {
            id: "preset_chaturanga".to_string(),
            name: "Ancient Chaturanga".to_string(),
            tagline: "8x8 Ashtapada with Gaja (Elephant) & Mantri (Counselor)".to_string(),
            description: "The ancient 6th-century Indian ancestor of chess. Padati advance 1 step and promote to Mantri; Gaja leaps 2 squares diagonally; victory by checkmate or baring the enemy Raja.".to_string(),
            board_width: 8,
            board_height: 8,
            rules: CustomVariantRules {
                pawn_double_step: false,
                en_passant: false,
                castling: false,
                mandatory_captures: false,
                atomic_explosions: false,
                allow_duck_placement: false,
                reverse_pawns: None,
                horde: None,
                checkless: None,
                anti_queen: None,
                gladiator: None,
                absorption: None,
                knightmare: None,
                stalemate_wins: None,
                promotion_piece: Some(PieceType::F),
                win_conditions: WinConditions {
                    checkmate: true,
                    center_hill: false,
                    racing_kings: false,
                    bare_king: true,
                    three_check: false,
                    extinction: None,
                },
            },
            custom_pieces_used: vec![
                PieceType::R,
                PieceType::N,
                PieceType::E,
                PieceType::K,
                PieceType::F,
                PieceType::P,
            ],
            created_at: "2026-11-11".to_string(),
            grid: vec![
                vec![
                    p(PieceType::R, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::E, PieceColor::B),
                    p(PieceType::K, PieceColor::B),
                    p(PieceType::F, PieceColor::B),
                    p(PieceType::E, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::R, PieceColor::B),
                ],
                vec![p(PieceType::P, PieceColor::B); 8],
                vec![None; 8],
                vec![None; 8],
                vec![None; 8],
                vec![None; 8],
                vec![p(PieceType::P, PieceColor::W); 8],
                vec![
                    p(PieceType::R, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::E, PieceColor::W),
                    p(PieceType::K, PieceColor::W),
                    p(PieceType::F, PieceColor::W),
                    p(PieceType::E, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::R, PieceColor::W),
                ],
            ],
        },
        CustomVariantConfig {
            id: "preset_grand_fairy".to_string(),
            name: "Grand Fairy Arena (10x8)".to_string(),
            tagline: "Empress Chancellor & Princess Archbishop".to_string(),
            description: "Expanded 10x8 battlefield with Chancellor (Rook+Knight) and Archbishop (Bishop+Knight).".to_string(),
            board_width: 10,
            board_height: 8,
            rules: CustomVariantRules {
                pawn_double_step: true,
                en_passant: true,
                castling: false,
                mandatory_captures: false,
                atomic_explosions: false,
                allow_duck_placement: false,
                reverse_pawns: None,
                horde: None,
                checkless: None,
                anti_queen: None,
                gladiator: None,
                absorption: None,
                knightmare: None,
                stalemate_wins: None,
                promotion_piece: Some(PieceType::Q),
                win_conditions: WinConditions {
                    checkmate: true,
                    center_hill: false,
                    racing_kings: false,
                    bare_king: false,
                    three_check: false,
                    extinction: None,
                },
            },
            custom_pieces_used: vec![
                PieceType::R,
                PieceType::N,
                PieceType::B,
                PieceType::C,
                PieceType::Q,
                PieceType::K,
                PieceType::A,
                PieceType::P,
            ],
            created_at: "2026-11-11".to_string(),
            grid: vec![
                vec![
                    p(PieceType::R, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::B, PieceColor::B),
                    p(PieceType::C, PieceColor::B),
                    p(PieceType::Q, PieceColor::B),
                    p(PieceType::K, PieceColor::B),
                    p(PieceType::A, PieceColor::B),
                    p(PieceType::B, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::R, PieceColor::B),
                ],
                vec![p(PieceType::P, PieceColor::B); 10],
                vec![None; 10],
                vec![None; 10],
                vec![None; 10],
                vec![None; 10],
                vec![p(PieceType::P, PieceColor::W); 10],
                vec![
                    p(PieceType::R, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::B, PieceColor::W),
                    p(PieceType::C, PieceColor::W),
                    p(PieceType::Q, PieceColor::W),
                    p(PieceType::K, PieceColor::W),
                    p(PieceType::A, PieceColor::W),
                    p(PieceType::B, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::R, PieceColor::W),
                ],
            ],
        },
        CustomVariantConfig {
            id: "preset_mini_6x6".to_string(),
            name: "Los Alamos Mini (6x6)".to_string(),
            tagline: "Fast tactical skirmish on 6x6".to_string(),
            description: "Famous 6x6 miniature variant without bishops. Intense close-quarters battle that forces rapid endgame mastery.".to_string(),
            board_width: 6,
            board_height: 6,
            rules: CustomVariantRules {
                pawn_double_step: false,
                en_passant: false,
                castling: false,
                mandatory_captures: false,
                atomic_explosions: false,
                allow_duck_placement: false,
                reverse_pawns: None,
                horde: None,
                checkless: None,
                anti_queen: None,
                gladiator: None,
                absorption: None,
                knightmare: None,
                stalemate_wins: None,
                promotion_piece: Some(PieceType::Q),
                win_conditions: WinConditions {
                    checkmate: true,
                    center_hill: true,
                    racing_kings: false,
                    bare_king: false,
                    three_check: false,
                    extinction: None,
                },
            },
            custom_pieces_used: vec![PieceType::R, PieceType::N, PieceType::Q, PieceType::K, PieceType::P],
            created_at: "2026-11-11".to_string(),
            grid: vec![
                vec![
                    p(PieceType::R, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::Q, PieceColor::B),
                    p(PieceType::K, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::R, PieceColor::B),
                ],
                vec![p(PieceType::P, PieceColor::B); 6],
                vec![None; 6],
                vec![None; 6],
                vec![p(PieceType::P, PieceColor::W); 6],
                vec![
                    p(PieceType::R, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::Q, PieceColor::W),
                    p(PieceType::K, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::R, PieceColor::W),
                ],
            ],
        },
        CustomVariantConfig {
            id: "preset_cannon_siege".to_string(),
            name: "Cannon & Guard Siege (8x8)".to_string(),
            tagline: "Xiangqi Cannons & Imperial Guards".to_string(),
            description: "Classic 8x8 battlefield upgraded with Cannons (hop over pieces to strike) and Armored Guards.".to_string(),
            board_width: 8,
            board_height: 8,
            rules: CustomVariantRules {
                pawn_double_step: true,
                en_passant: true,
                castling: false,
                mandatory_captures: false,
                atomic_explosions: false,
                allow_duck_placement: false,
                reverse_pawns: None,
                horde: None,
                checkless: None,
                anti_queen: None,
                gladiator: None,
                absorption: None,
                knightmare: None,
                stalemate_wins: None,
                promotion_piece: Some(PieceType::Q),
                win_conditions: WinConditions {
                    checkmate: true,
                    center_hill: false,
                    racing_kings: false,
                    bare_king: false,
                    three_check: false,
                    extinction: None,
                },
            },
            custom_pieces_used: vec![
                PieceType::R,
                PieceType::N,
                PieceType::M,
                PieceType::Q,
                PieceType::K,
                PieceType::P,
                PieceType::O,
            ],
            created_at: "2026-11-11".to_string(),
            grid: vec![
                vec![
                    p(PieceType::R, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::M, PieceColor::B),
                    p(PieceType::Q, PieceColor::B),
                    p(PieceType::K, PieceColor::B),
                    p(PieceType::M, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::R, PieceColor::B),
                ],
                vec![p(PieceType::P, PieceColor::B); 8],
                vec![
                    None,
                    p(PieceType::O, PieceColor::B),
                    None,
                    None,
                    None,
                    None,
                    p(PieceType::O, PieceColor::B),
                    None,
                ],
                vec![None; 8],
                vec![None; 8],
                vec![
                    None,
                    p(PieceType::O, PieceColor::W),
                    None,
                    None,
                    None,
                    None,
                    p(PieceType::O, PieceColor::W),
                    None,
                ],
                vec![p(PieceType::P, PieceColor::W); 8],
                vec![
                    p(PieceType::R, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::M, PieceColor::W),
                    p(PieceType::Q, PieceColor::W),
                    p(PieceType::K, PieceColor::W),
                    p(PieceType::M, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::R, PieceColor::W),
                ],
            ],
        },
        CustomVariantConfig {
            id: "preset_gardner_5x5".to_string(),
            name: "Gardner's Minichess (5×5)".to_string(),
            tagline: "Compact 5×5 tactical sprint".to_string(),
            description: "Martin Gardner’s famous 5×5 chess board with all standard piece classes facing off within inches.".to_string(),
            board_width: 5,
            board_height: 5,
            rules: CustomVariantRules {
                pawn_double_step: false,
                en_passant: false,
                castling: false,
                mandatory_captures: false,
                atomic_explosions: false,
                allow_duck_placement: false,
                reverse_pawns: None,
                horde: None,
                checkless: None,
                anti_queen: None,
                gladiator: None,
                absorption: None,
                knightmare: None,
                stalemate_wins: None,
                promotion_piece: Some(PieceType::Q),
                win_conditions: WinConditions {
                    checkmate: true,
                    center_hill: false,
                    racing_kings: false,
                    bare_king: false,
                    three_check: false,
                    extinction: None,
                },
            },
            custom_pieces_used: vec![
                PieceType::R,
                PieceType::N,
                PieceType::B,
                PieceType::Q,
                PieceType::K,
                PieceType::P,
            ],
            created_at: "2026-11-13".to_string(),
            grid: vec![
                vec![
                    p(PieceType::R, PieceColor::B),
                    p(PieceType::N, PieceColor::B),
                    p(PieceType::B, PieceColor::B),
                    p(PieceType::Q, PieceColor::B),
                    p(PieceType::K, PieceColor::B),
                ],
                vec![p(PieceType::P, PieceColor::B); 5],
                vec![None; 5],
                vec![p(PieceType::P, PieceColor::W); 5],
                vec![
                    p(PieceType::R, PieceColor::W),
                    p(PieceType::N, PieceColor::W),
                    p(PieceType::B, PieceColor::W),
                    p(PieceType::Q, PieceColor::W),
                    p(PieceType::K, PieceColor::W),
                ],
            ],
        },
    ]
}

pub fn variant_to_custom_config(variant_id: VariantId, rng: &mut FastRng) -> CustomVariantConfig {
    let presets = default_custom_presets();
    if variant_id == VariantId::Chaturanga {
        return presets[0].clone();
    }

    let variants = chess_variants();
    let def = variants
        .iter()
        .find(|v| v.id == variant_id)
        .unwrap_or(&variants[0]);

    let mut start_fen = def
        .start_fen
        .clone()
        .unwrap_or_else(|| "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1".to_string());

    if variant_id == VariantId::Chess960 {
        start_fen = generate_chess960_fen(rng);
    } else if variant_id == VariantId::Transcendental {
        start_fen = generate_transcendental_fen(rng);
    } else if matches!(
        variant_id,
        VariantId::GrandChess | VariantId::Capablanca10x8
    ) {
        let mut cfg = presets[1].clone();
        cfg.id = format!("variant_{}", variant_id.as_str());
        cfg.name = def.name.clone();
        cfg.tagline = def.tagline.clone();
        cfg.description = def.description.clone();
        if variant_id == VariantId::Capablanca10x8 {
            cfg.grid = vec![
                vec![
                    sq(PieceType::R, PieceColor::B),
                    sq(PieceType::N, PieceColor::B),
                    sq(PieceType::A, PieceColor::B),
                    sq(PieceType::B, PieceColor::B),
                    sq(PieceType::Q, PieceColor::B),
                    sq(PieceType::K, PieceColor::B),
                    sq(PieceType::B, PieceColor::B),
                    sq(PieceType::C, PieceColor::B),
                    sq(PieceType::N, PieceColor::B),
                    sq(PieceType::R, PieceColor::B),
                ],
                vec![sq(PieceType::P, PieceColor::B); 10],
                vec![None; 10],
                vec![None; 10],
                vec![None; 10],
                vec![None; 10],
                vec![sq(PieceType::P, PieceColor::W); 10],
                vec![
                    sq(PieceType::R, PieceColor::W),
                    sq(PieceType::N, PieceColor::W),
                    sq(PieceType::A, PieceColor::W),
                    sq(PieceType::B, PieceColor::W),
                    sq(PieceType::Q, PieceColor::W),
                    sq(PieceType::K, PieceColor::W),
                    sq(PieceType::B, PieceColor::W),
                    sq(PieceType::C, PieceColor::W),
                    sq(PieceType::N, PieceColor::W),
                    sq(PieceType::R, PieceColor::W),
                ],
            ];
            cfg.custom_pieces_used = collect_pieces_used(&cfg.grid);
        }
        return cfg;
    } else if variant_id == VariantId::LosAlamos {
        let mut cfg = presets[2].clone();
        cfg.id = format!("variant_{}", variant_id.as_str());
        cfg.name = def.name.clone();
        cfg.tagline = def.tagline.clone();
        cfg.description = def.description.clone();
        return cfg;
    } else if variant_id == VariantId::Minichess5x5 {
        let mut cfg = presets[4].clone();
        cfg.id = format!("variant_{}", variant_id.as_str());
        cfg.name = def.name.clone();
        cfg.tagline = def.tagline.clone();
        cfg.description = def.description.clone();
        return cfg;
    } else if variant_id == VariantId::CannonSiege {
        let mut cfg = presets[3].clone();
        cfg.id = format!("variant_{}", variant_id.as_str());
        cfg.name = def.name.clone();
        cfg.tagline = def.tagline.clone();
        cfg.description = def.description.clone();
        return cfg;
    } else if variant_id == VariantId::Shatranj {
        let grid = fen_to_grid("rnefkner/pppppppp/8/8/8/8/PPPPPPPP/RNEFKNER w - - 0 1");
        return CustomVariantConfig {
            id: format!("variant_{}", variant_id.as_str()),
            name: def.name.clone(),
            tagline: def.tagline.clone(),
            description: def.description.clone(),
            board_width: 8,
            board_height: 8,
            custom_pieces_used: collect_pieces_used(&grid),
            grid,
            rules: CustomVariantRules {
                pawn_double_step: false,
                en_passant: false,
                castling: false,
                mandatory_captures: false,
                atomic_explosions: false,
                allow_duck_placement: false,
                reverse_pawns: None,
                horde: None,
                checkless: None,
                anti_queen: None,
                gladiator: None,
                absorption: None,
                knightmare: None,
                stalemate_wins: Some(true),
                promotion_piece: Some(PieceType::F),
                win_conditions: WinConditions {
                    checkmate: true,
                    center_hill: false,
                    racing_kings: false,
                    bare_king: true,
                    three_check: false,
                    extinction: None,
                },
            },
            created_at: "2026-11-11".to_string(),
        };
    } else if variant_id == VariantId::AmazonChess {
        start_fen = "rnbzkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBZKBNR w KQkq - 0 1".to_string();
    }

    let grid = fen_to_grid(&start_fen);
    let board_height = grid.len();
    let board_width = grid.first().map(|r| r.len()).unwrap_or(8);
    let is_antichess = matches!(variant_id, VariantId::Antichess | VariantId::Giveaway);
    let is_horde = variant_id == VariantId::Horde;
    let is_upside_down = variant_id == VariantId::UpsideDown;
    let is_extinction = variant_id == VariantId::Extinction;
    let is_racing_kings = variant_id == VariantId::RacingKings;

    CustomVariantConfig {
        id: format!("variant_{}", variant_id.as_str()),
        name: def.name.clone(),
        tagline: def.tagline.clone(),
        description: def.description.clone(),
        board_width,
        board_height,
        custom_pieces_used: collect_pieces_used(&grid),
        grid,
        rules: CustomVariantRules {
            pawn_double_step: true,
            en_passant: !is_upside_down,
            castling: !is_racing_kings
                && !is_horde
                && !is_upside_down
                && !is_antichess
                && !is_extinction,
            mandatory_captures: is_antichess,
            atomic_explosions: variant_id == VariantId::Atomic,
            allow_duck_placement: variant_id == VariantId::DuckChess,
            reverse_pawns: Some(is_upside_down),
            horde: Some(is_horde),
            checkless: Some(variant_id == VariantId::Checkless),
            anti_queen: Some(variant_id == VariantId::AntiQueen),
            gladiator: Some(variant_id == VariantId::Gladiator),
            absorption: Some(variant_id == VariantId::Absorption),
            knightmare: Some(variant_id == VariantId::Knightmare),
            stalemate_wins: None,
            promotion_piece: Some(if variant_id == VariantId::AmazonChess {
                PieceType::Z
            } else {
                PieceType::Q
            }),
            win_conditions: WinConditions {
                checkmate: !is_antichess && !is_extinction && !is_racing_kings,
                center_hill: variant_id == VariantId::KingOfTheHill,
                racing_kings: is_racing_kings,
                bare_king: false,
                three_check: variant_id == VariantId::ThreeCheck,
                extinction: Some(is_extinction),
            },
        },
        created_at: "2026-11-11".to_string(),
    }
}

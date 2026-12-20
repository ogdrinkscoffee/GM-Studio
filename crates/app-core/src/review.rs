use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::chess::{square_to_index, ChessBoard};
use crate::error::{AppError, AppResult};
use crate::types::{GameHistoryItem, MoveAnalysis, MoveClassification, PieceColor, PieceType};

// ---- PGN Import ----

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedPgn {
    pub headers: HashMap<String, String>,
    pub white: String,
    pub black: String,
    pub white_elo: i32,
    pub black_elo: i32,
    pub result: String,
    pub reason: String,
    pub date: String,
    pub time_control: String,
    pub pgn: String,
    pub moves: Vec<MoveAnalysis>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ParsePgnResult {
    Ok { ok: bool, game: Box<ParsedPgn> },
    Err { ok: bool, error: String },
}

fn first_game_text(text: &str) -> String {
    let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
    let trimmed = normalized.trim();
    let mut event_offsets = Vec::new();
    let mut offset = 0usize;
    for line in trimmed.split('\n') {
        if line.starts_with("[Event ") || line.starts_with("[Event\t") {
            event_offsets.push(offset);
        }
        offset += line.len() + 1;
    }
    if event_offsets.len() > 1 {
        trimmed[event_offsets[0]..event_offsets[1]]
            .trim()
            .to_string()
    } else {
        trimmed.to_string()
    }
}

fn format_pgn_date_field(raw: Option<&str>) -> String {
    if let Some(s) = raw {
        let parts: Vec<&str> = s.trim().split(['.', '-', '/']).collect();
        if parts.len() == 3
            && parts[0].len() == 4
            && parts[1].len() == 2
            && parts[2].len() == 2
            && parts.iter().all(|p| p.chars().all(|c| c.is_ascii_digit()))
        {
            return format!("{}-{}-{}", parts[0], parts[1], parts[2]);
        }
    }
    "2026-01-01".to_string()
}

pub fn format_time_control(raw: Option<&str>) -> String {
    let Some(text) = raw.map(str::trim) else {
        return "Imported".to_string();
    };
    if text.is_empty() || text == "-" {
        return "Imported".to_string();
    }
    let mut parts = text.split('+');
    let Some(base_str) = parts.next() else {
        return "Imported".to_string();
    };
    let Ok(base_sec) = base_str.parse::<u64>() else {
        return "Imported".to_string();
    };
    let inc_sec = match parts.next() {
        Some(inc_str) => match inc_str.parse::<u64>() {
            Ok(v) if parts.next().is_none() => v,
            _ => return "Imported".to_string(),
        },
        None => 0,
    };

    let expected = base_sec + 40 * inc_sec;
    let label = if expected < 180 {
        "Bullet"
    } else if expected < 480 {
        "Blitz"
    } else if expected < 1500 {
        "Rapid"
    } else {
        "Classical"
    };
    let minutes = if base_sec % 60 == 0 {
        (base_sec / 60).to_string()
    } else {
        let raw_min = format!("{:.1}", base_sec as f64 / 60.0);
        raw_min.strip_suffix(".0").unwrap_or(&raw_min).to_string()
    };
    format!("{label} {minutes}+{inc_sec}")
}

fn infer_pgn_reason(termination: Option<&str>, board: &mut ChessBoard, result: &str) -> String {
    let t = termination.unwrap_or("").to_ascii_lowercase();
    if board.is_checkmate() || t.contains("checkmate") {
        return "checkmate".to_string();
    }
    if t.contains("time") {
        return "timeout".to_string();
    }
    if t.contains("resign") {
        return "resignation".to_string();
    }
    if t.contains("abandon") {
        return "abandoned".to_string();
    }
    if t.contains("repetition") || board.is_threefold_repetition() {
        return "repetition".to_string();
    }
    if t.contains("stalemate") || board.is_stalemate() {
        return "stalemate".to_string();
    }
    if result == "1/2-1/2" {
        return if board.is_draw() {
            "stalemate".to_string()
        } else {
            "repetition".to_string()
        };
    }
    if result == "*" {
        return "abandoned".to_string();
    }
    "resignation".to_string()
}

pub fn parse_pgn(text: &str) -> Result<ParsedPgn, String> {
    let source = first_game_text(text);
    if source.is_empty() {
        return Err("Paste a PGN first.".to_string());
    }

    let (mut board, headers_vec) = ChessBoard::from_pgn(&source).map_err(|e| {
        format!(
            "That PGN couldn't be read ({e}). Check for illegal or mistyped moves."
        )
    })?;

    let mut headers: HashMap<String, String> = HashMap::new();
    for (k, v) in headers_vec {
        headers.insert(k, v);
    }

    if headers.get("SetUp").map(String::as_str) == Some("1") || headers.contains_key("FEN") {
        return Err(
            "Games from a custom start position (e.g. Chess960) can’t be imported yet — standard chess only."
                .to_string(),
        );
    }

    if let Some(variant) = headers.get("Variant") {
        let low = variant.to_ascii_lowercase();
        if !low.is_empty() && low != "standard" && low != "chess" {
            return Err(format!(
                "“{variant}” games can’t be imported yet — standard chess only."
            ));
        }
    }

    let history = board.history();
    if history.is_empty() {
        return Err("That PGN has no moves.".to_string());
    }

    let raw_result = headers.get("Result").map(String::as_str).unwrap_or("*");
    let mut result = if matches!(raw_result, "1-0" | "0-1" | "1/2-1/2" | "*") {
        raw_result.to_string()
    } else {
        "*".to_string()
    };
    if result == "*" && board.is_checkmate() {
        result = if board.turn() == PieceColor::W {
            "0-1".to_string()
        } else {
            "1-0".to_string()
        };
    }
    if result == "*" && board.is_draw() {
        result = "1/2-1/2".to_string();
    }

    let moves: Vec<MoveAnalysis> = history
        .iter()
        .map(|m| MoveAnalysis {
            san: m.san.clone(),
            from: m.from_name(),
            to: m.to_name(),
            promotion: None,
            classification: MoveClassification::Good,
            eval_before: 0,
            eval_after: 0,
            move_accuracy: None,
            pv_san: None,
            best_move_san: None,
            best_move_from: None,
            best_move_to: None,
            commentary: None,
            coach_explanation: None,
            pending: None,
        })
        .collect();

    let white = headers
        .get("White")
        .filter(|s| !s.is_empty() && s.as_str() != "?")
        .cloned()
        .unwrap_or_else(|| "White".to_string());
    let black = headers
        .get("Black")
        .filter(|s| !s.is_empty() && s.as_str() != "?")
        .cloned()
        .unwrap_or_else(|| "Black".to_string());
    let white_elo = headers
        .get("WhiteElo")
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(0);
    let black_elo = headers
        .get("BlackElo")
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(0);
    let reason = infer_pgn_reason(
        headers.get("Termination").map(String::as_str),
        &mut board,
        &result,
    );
    let date = format_pgn_date_field(
        headers
            .get("UTCDate")
            .or_else(|| headers.get("Date"))
            .map(String::as_str),
    );
    let time_control = format_time_control(headers.get("TimeControl").map(String::as_str));

    Ok(ParsedPgn {
        headers,
        white,
        black,
        white_elo,
        black_elo,
        result,
        reason,
        date,
        time_control,
        pgn: board.pgn(),
        moves,
    })
}

pub fn guess_player_color(game: &ParsedPgn, username: &str) -> PieceColor {
    let me = username.trim().to_ascii_lowercase();
    if !me.is_empty() && game.black.to_ascii_lowercase() == me {
        PieceColor::B
    } else {
        PieceColor::W
    }
}

pub fn build_imported_game(
    game: &ParsedPgn,
    player_color: PieceColor,
    analyzed_moves: Vec<MoveAnalysis>,
    white_accuracy: f64,
    black_accuracy: f64,
    timestamp_ms: u64,
) -> GameHistoryItem {
    let is_white = player_color == PieceColor::W;
    let blunders_count = analyzed_moves
        .iter()
        .filter(|m| m.classification == MoveClassification::Blunder)
        .count();
    GameHistoryItem {
        id: format!("import-{timestamp_ms}"),
        date: game.date.clone(),
        variant: "standard".to_string(),
        player_color,
        opponent_name: if is_white {
            game.black.clone()
        } else {
            game.white.clone()
        },
        opponent_elo: if is_white {
            game.black_elo
        } else {
            game.white_elo
        },
        time_control: game.time_control.clone(),
        result: game.result.clone(),
        reason: game.reason.clone(),
        moves_count: analyzed_moves.len(),
        pgn: game.pgn.clone(),
        start_fen: None,
        accuracy_white: Some(white_accuracy),
        accuracy_black: Some(black_accuracy),
        player_accuracy: Some(if is_white {
            white_accuracy
        } else {
            black_accuracy
        }),
        blunders_count: Some(blunders_count),
        analyzed_moves: Some(analyzed_moves),
    }
}

// ---- Annotated PGN & Average CPL ----

const MATE_THRESHOLD: i32 = 15_000;

fn nag_for_classification(c: MoveClassification) -> Option<&'static str> {
    match c {
        MoveClassification::Brilliant => Some("$3"),
        MoveClassification::Great => Some("$1"),
        MoveClassification::Inaccuracy => Some("$6"),
        MoveClassification::Mistake => Some("$2"),
        MoveClassification::Blunder => Some("$4"),
        MoveClassification::MissedWin => Some("$6"),
        _ => None,
    }
}

pub fn format_pgn_eval(cp: i32) -> String {
    if cp.abs() >= MATE_THRESHOLD {
        let plies_to_mate = (((20_000 - cp.abs()) as f64) / 2.0).round().max(1.0) as i32;
        return format!("{}#{plies_to_mate}", if cp > 0 { "" } else { "-" });
    }
    format!("{:.2}", cp as f64 / 100.0)
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnotatedPgnOptions {
    pub opening_eco: Option<String>,
    pub opening_name: Option<String>,
    pub white_name: Option<String>,
    pub black_name: Option<String>,
}

pub fn build_annotated_pgn(game: &GameHistoryItem, opts: &AnnotatedPgnOptions) -> String {
    let moves = game.analyzed_moves.as_deref().unwrap_or(&[]);
    let white = opts.white_name.clone().unwrap_or_else(|| {
        if game.player_color == PieceColor::W {
            "You".to_string()
        } else {
            game.opponent_name.clone()
        }
    });
    let black = opts.black_name.clone().unwrap_or_else(|| {
        if game.player_color == PieceColor::B {
            "You".to_string()
        } else {
            game.opponent_name.clone()
        }
    });
    let white_elo = if game.player_color == PieceColor::W || game.opponent_elo <= 0 {
        "?".to_string()
    } else {
        game.opponent_elo.to_string()
    };
    let black_elo = if game.player_color == PieceColor::B || game.opponent_elo <= 0 {
        "?".to_string()
    } else {
        game.opponent_elo.to_string()
    };

    let pgn_date = {
        let parts: Vec<&str> = game.date.split('-').collect();
        if parts.len() == 3 {
            parts.join(".")
        } else {
            "2026.01.01".to_string()
        }
    };

    let mut headers: Vec<(&str, String)> = vec![
        ("Event", "Grandmaster Studio Review".to_string()),
        ("Site", "Grandmaster Studio".to_string()),
        ("Date", pgn_date),
        ("Round", "-".to_string()),
        ("White", white),
        ("Black", black),
        ("Result", game.result.clone()),
        ("WhiteElo", white_elo),
        ("BlackElo", black_elo),
        ("TimeControl", game.time_control.clone()),
        (
            "Variant",
            if game.variant == "standard" {
                "Standard".to_string()
            } else {
                game.variant.clone()
            },
        ),
        ("Annotator", "Grandmaster Studio".to_string()),
    ];

    if let Some(fen) = &game.start_fen {
        headers.push(("SetUp", "1".to_string()));
        headers.push(("FEN", fen.clone()));
    }
    if let (Some(eco), Some(name)) = (&opts.opening_eco, &opts.opening_name) {
        headers.push(("ECO", eco.clone()));
        headers.push(("Opening", name.clone()));
    }

    let start_turn = game
        .start_fen
        .as_deref()
        .and_then(|f| f.split(' ').nth(1))
        .map(|s| if s == "b" { PieceColor::B } else { PieceColor::W })
        .unwrap_or(PieceColor::W);
    let mut move_number = game
        .start_fen
        .as_deref()
        .and_then(|f| f.split(' ').nth(5))
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(1)
        .max(1);
    let mut turn = start_turn;
    let mut body: Vec<String> = Vec::new();

    for m in moves {
        if turn == PieceColor::W {
            body.push(format!("{move_number}."));
        } else if body.is_empty() {
            body.push(format!("{move_number}..."));
        }

        let mut token = m.san.clone();
        if let Some(nag) = nag_for_classification(m.classification) {
            token.push(' ');
            token.push_str(nag);
        }

        let mut annotations = vec![format!("[%%eval {}]", format_pgn_eval(m.eval_after))];
        if matches!(
            m.classification,
            MoveClassification::Mistake
                | MoveClassification::Blunder
                | MoveClassification::MissedWin
        ) {
            if let Some(best) = &m.best_move_san {
                if best != &m.san {
                    annotations.push(format!("Best was {best}."));
                }
            }
        }
        body.push(format!("{token} {{ {} }}", annotations.join(" ")));

        if turn == PieceColor::B {
            move_number += 1;
        }
        turn = turn.opposite();
    }

    body.push(game.result.clone());

    let header_text = headers
        .into_iter()
        .map(|(k, v)| format!("[{k} \"{v}\"]"))
        .collect::<Vec<_>>()
        .join("\n");

    let mut lines = Vec::new();
    let mut current = String::new();
    for tok in body {
        if current.len() + tok.len() + 1 > 80 {
            if !current.is_empty() {
                lines.push(current);
            }
            current = tok;
        } else if current.is_empty() {
            current = tok;
        } else {
            current.push(' ');
            current.push_str(&tok);
        }
    }
    if !current.is_empty() {
        lines.push(current);
    }

    format!("{header_text}\n\n{}\n", lines.join("\n"))
}

pub fn compute_average_cpl(moves: &[MoveAnalysis], color: PieceColor) -> Option<f64> {
    let mut total = 0i64;
    let mut count = 0usize;
    for (idx, m) in moves.iter().enumerate() {
        let is_white = idx % 2 == 0;
        if (color == PieceColor::W) != is_white {
            continue;
        }
        if m.eval_before.abs() >= MATE_THRESHOLD || m.eval_after.abs() >= MATE_THRESHOLD {
            continue;
        }
        let loss = if color == PieceColor::W {
            m.eval_before - m.eval_after
        } else {
            m.eval_after - m.eval_before
        };
        total += loss.max(0) as i64;
        count += 1;
    }
    if count == 0 {
        None
    } else {
        Some(((total as f64 / count as f64) * 10.0).round() / 10.0)
    }
}

// ---- Position Search ----

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionSearchHit {
    pub game: GameHistoryItem,
    pub ply: usize,
    pub fen: String,
}

pub fn position_key(fen: &str) -> String {
    fen.split_whitespace().take(4).collect::<Vec<_>>().join(" ")
}

pub fn normalize_position_query(raw: &str) -> Option<String> {
    let text = raw.trim();
    if text.is_empty() {
        return None;
    }
    let candidate = if text.split_whitespace().count() == 1 {
        format!("{text} w - -")
    } else {
        text.to_string()
    };
    ChessBoard::from_fen_unchecked(&candidate)
        .ok()
        .map(|b| b.fen())
}

pub fn find_games_with_position(
    games: &[GameHistoryItem],
    raw_query: &str,
) -> Vec<PositionSearchHit> {
    let Some(normalized) = normalize_position_query(raw_query) else {
        return Vec::new();
    };
    let target = position_key(&normalized);
    let mut hits = Vec::new();

    for game in games {
        let mut board = match &game.start_fen {
            Some(f) => match ChessBoard::from_fen_unchecked(f) {
                Ok(b) => b,
                Err(_) => continue,
            },
            None => ChessBoard::new(),
        };

        struct ReplayMove {
            from: String,
            to: String,
            promotion: Option<String>,
            san: String,
        }

        let moves: Vec<ReplayMove> = match &game.analyzed_moves {
            Some(list) if !list.is_empty() => list
                .iter()
                .map(|m| ReplayMove {
                    from: m.from.clone(),
                    to: m.to.clone(),
                    promotion: m.promotion.clone(),
                    san: m.san.clone(),
                })
                .collect(),
            _ if !game.pgn.trim().is_empty() => {
                let Ok((parsed, _)) = ChessBoard::from_pgn(&game.pgn) else {
                    continue;
                };
                parsed
                    .history()
                    .into_iter()
                    .map(|m| ReplayMove {
                        from: m.from_name(),
                        to: m.to_name(),
                        promotion: m.promotion.map(|p| p.as_char().to_string()),
                        san: m.san,
                    })
                    .collect()
            }
            _ => Vec::new(),
        };

        if position_key(&board.fen()) == target {
            hits.push(PositionSearchHit {
                game: game.clone(),
                ply: 0,
                fen: board.fen(),
            });
            continue;
        }

        for (i, m) in moves.iter().enumerate() {
            let moved = board
                .make_move_coords(&m.from, &m.to, m.promotion.as_deref())
                .or_else(|_| board.make_san_move(&m.san));
            if moved.is_err() {
                break;
            }
            if position_key(&board.fen()) == target {
                hits.push(PositionSearchHit {
                    game: game.clone(),
                    ply: i + 1,
                    fen: board.fen(),
                });
                break;
            }
        }
    }

    hits
}

// ---- FEN Editor & Odds ----

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditablePiece {
    #[serde(rename = "type")]
    pub piece_type: PieceType,
    pub color: PieceColor,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CastlingRightsState {
    #[serde(rename = "K")]
    pub wk: bool,
    #[serde(rename = "Q")]
    pub wq: bool,
    #[serde(rename = "k")]
    pub bk: bool,
    #[serde(rename = "q")]
    pub bq: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EditablePositionState {
    pub grid: Vec<Vec<Option<EditablePiece>>>,
    pub turn: PieceColor,
    pub castling: CastlingRightsState,
    pub halfmove: u32,
    pub fullmove: u32,
}

pub fn sanitize_castling_for_grid(
    grid: &[Vec<Option<EditablePiece>>],
    castling: CastlingRightsState,
) -> CastlingRightsState {
    let has_piece = |r: usize, c: usize, pt: PieceType, color: PieceColor| -> bool {
        grid.get(r)
            .and_then(|row| row.get(c))
            .and_then(|sq| sq.as_ref())
            .is_some_and(|p| p.piece_type == pt && p.color == color)
    };
    let w_king = has_piece(7, 4, PieceType::K, PieceColor::W);
    let b_king = has_piece(0, 4, PieceType::K, PieceColor::B);
    CastlingRightsState {
        wk: castling.wk && w_king && has_piece(7, 7, PieceType::R, PieceColor::W),
        wq: castling.wq && w_king && has_piece(7, 0, PieceType::R, PieceColor::W),
        bk: castling.bk && b_king && has_piece(0, 7, PieceType::R, PieceColor::B),
        bq: castling.bq && b_king && has_piece(0, 0, PieceType::R, PieceColor::B),
    }
}

pub fn fen_to_grid_state(fen: &str) -> EditablePositionState {
    let parts: Vec<&str> = fen.split_whitespace().collect();
    let placement = parts.first().copied().unwrap_or("8/8/8/8/8/8/8/8");
    let turn = if parts.get(1).copied() == Some("b") {
        PieceColor::B
    } else {
        PieceColor::W
    };
    let castling_str = parts.get(2).copied().unwrap_or("-");
    let halfmove = parts
        .get(4)
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(0);
    let fullmove = parts
        .get(5)
        .and_then(|s| s.parse::<u32>().ok())
        .unwrap_or(1)
        .max(1);

    let mut grid = vec![vec![None; 8]; 8];
    for (r, row_str) in placement.split('/').take(8).enumerate() {
        let mut c = 0usize;
        for ch in row_str.chars() {
            if c >= 8 {
                break;
            }
            if ('1'..='8').contains(&ch) {
                c += (ch as u8 - b'0') as usize;
            } else if let Some(pt) = PieceType::from_char(ch) {
                if matches!(
                    pt,
                    PieceType::K | PieceType::Q | PieceType::R | PieceType::B | PieceType::N | PieceType::P
                ) {
                    grid[r][c] = Some(EditablePiece {
                        piece_type: pt,
                        color: if ch.is_ascii_uppercase() {
                            PieceColor::W
                        } else {
                            PieceColor::B
                        },
                    });
                    c += 1;
                }
            }
        }
    }

    let raw_castling = CastlingRightsState {
        wk: castling_str.contains('K'),
        wq: castling_str.contains('Q'),
        bk: castling_str.contains('k'),
        bq: castling_str.contains('q'),
    };
    let castling = sanitize_castling_for_grid(&grid, raw_castling);

    EditablePositionState {
        grid,
        turn,
        castling,
        halfmove,
        fullmove,
    }
}

pub fn set_square_piece_in_grid(
    grid: &[Vec<Option<EditablePiece>>],
    row: usize,
    col: usize,
    piece: Option<EditablePiece>,
) -> Vec<Vec<Option<EditablePiece>>> {
    let mut next = grid.to_vec();
    if row < 8 && col < 8 {
        if let Some(target_row) = next.get_mut(row) {
            if col < target_row.len() {
                target_row[col] = piece;
            }
        }
    }
    next
}

pub fn grid_state_to_fen(state: &EditablePositionState) -> String {
    let mut rows = Vec::with_capacity(8);
    for r in 0..8 {
        let mut empty = 0u8;
        let mut row_str = String::new();
        for c in 0..8 {
            match state.grid.get(r).and_then(|row| row.get(c)).and_then(|x| *x) {
                None => empty += 1,
                Some(p) => {
                    if empty > 0 {
                        row_str.push((b'0' + empty) as char);
                        empty = 0;
                    }
                    let ch = p.piece_type.as_char();
                    row_str.push(if p.color == PieceColor::W {
                        ch.to_ascii_uppercase()
                    } else {
                        ch
                    });
                }
            }
        }
        if empty > 0 {
            row_str.push((b'0' + empty) as char);
        }
        rows.push(if row_str.is_empty() {
            "8".to_string()
        } else {
            row_str
        });
    }

    let sanitized = sanitize_castling_for_grid(&state.grid, state.castling);
    let mut c_str = String::new();
    if sanitized.wk {
        c_str.push('K');
    }
    if sanitized.wq {
        c_str.push('Q');
    }
    if sanitized.bk {
        c_str.push('k');
    }
    if sanitized.bq {
        c_str.push('q');
    }
    if c_str.is_empty() {
        c_str.push('-');
    }

    format!(
        "{} {} {} - {} {}",
        rows.join("/"),
        state.turn.as_str(),
        c_str,
        state.halfmove,
        state.fullmove
    )
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PositionValidation {
    pub valid: bool,
    pub errors: Vec<String>,
}

pub fn validate_edited_position(fen: &str) -> PositionValidation {
    let mut errors = Vec::new();
    let state = fen_to_grid_state(fen);

    let mut white_kings = 0usize;
    let mut black_kings = 0usize;
    let mut invalid_pawns = 0usize;

    for (r, row) in state.grid.iter().enumerate().take(8) {
        for p in row.iter().take(8).flatten() {
            if p.piece_type == PieceType::K {
                if p.color == PieceColor::W {
                    white_kings += 1;
                } else {
                    black_kings += 1;
                }
            }
            if p.piece_type == PieceType::P && (r == 0 || r == 7) {
                invalid_pawns += 1;
            }
        }
    }

    if white_kings != 1 {
        errors.push(format!(
            "White must have exactly 1 King (currently {white_kings})."
        ));
    }
    if black_kings != 1 {
        errors.push(format!(
            "Black must have exactly 1 King (currently {black_kings})."
        ));
    }
    if invalid_pawns > 0 {
        errors.push("Pawns cannot be placed on the 1st or 8th rank.".to_string());
    }

    if errors.is_empty() {
        match ChessBoard::from_fen(fen) {
            Ok(mut probe) => {
                let inactive = probe.turn().opposite();
                let mut parts: Vec<&str> = fen.split_whitespace().collect();
                if parts.len() >= 2 {
                    parts[1] = inactive.as_str();
                    if let Ok(flipped) = ChessBoard::from_fen_unchecked(&parts.join(" ")) {
                        if flipped.in_check() {
                            let side_name = if inactive == PieceColor::W {
                                "White"
                            } else {
                                "Black"
                            };
                            errors.push(format!(
                                "The {side_name} King is already in check on the opponent’s turn."
                            ));
                        }
                    }
                }
                if probe.legal_moves().is_empty() && !probe.is_checkmate() && !probe.is_stalemate()
                {
                    errors.push("Position has no legal continuation.".to_string());
                }
            }
            Err(AppError::InvalidFen(msg)) if msg.contains("Inactive side king") => {
                let inactive = if fen.split_whitespace().nth(1) == Some("b") {
                    "White"
                } else {
                    "Black"
                };
                errors.push(format!(
                    "The {inactive} King is already in check on the opponent’s turn."
                ));
            }
            Err(_) => {
                errors.push("Position FEN is not legally playable.".to_string());
            }
        }
    }

    PositionValidation {
        valid: errors.is_empty(),
        errors,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OddsType {
    None,
    Pawn,
    Knight,
    Rook,
    Queen,
}

pub fn apply_odds_to_standard_fen(odds: OddsType, giver_color: PieceColor) -> AppResult<String> {
    let mut board = ChessBoard::new();
    if odds == OddsType::None {
        return Ok(board.fen());
    }
    let sq = match (odds, giver_color) {
        (OddsType::Pawn, PieceColor::W) => "f2",
        (OddsType::Pawn, PieceColor::B) => "f7",
        (OddsType::Knight, PieceColor::W) => "b1",
        (OddsType::Knight, PieceColor::B) => "b8",
        (OddsType::Rook, PieceColor::W) => "a1",
        (OddsType::Rook, PieceColor::B) => "a8",
        (OddsType::Queen, PieceColor::W) => "d1",
        (OddsType::Queen, PieceColor::B) => "d8",
        (OddsType::None, _) => return Ok(board.fen()),
    };
    let _ = square_to_index(sq);
    board.remove_sq(sq)?;
    let fen = board.fen();
    if odds == OddsType::Rook {
        let mut parts: Vec<String> = fen.split(' ').map(|s| s.to_string()).collect();
        if parts.len() >= 3 {
            let remove_ch = if giver_color == PieceColor::W {
                'Q'
            } else {
                'q'
            };
            let next_c: String = parts[2].chars().filter(|&c| c != remove_ch).collect();
            parts[2] = if next_c.is_empty() {
                "-".to_string()
            } else {
                next_c
            };
            return Ok(parts.join(" "));
        }
    }
    Ok(fen)
}

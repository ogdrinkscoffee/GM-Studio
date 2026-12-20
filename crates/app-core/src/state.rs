use std::sync::{Arc, RwLock};

use serde::{Deserialize, Serialize};

use crate::chess::ChessBoard;
use crate::custom_variant::{
    execute_custom_move, get_all_legal_moves, get_custom_ai_move, variant_to_custom_config,
    CustomGameState,
};
use crate::error::{AppError, AppResult};
use crate::eval::{
    analyze_completed_game, analyze_move_in_position, analyze_top_lines, build_move_quality,
    decode_move_reasons, evaluate_board, get_ai_move, iterative_deepening_search,
};
use crate::rng::FastRng;
use crate::types::{
    BoardBinarySnapshot, BotProfile, MoveAnalysis, MoveInput, MoveQualityAnalysis,
    MoveQualityInputs, PlainMove, VariantId,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PositionSnapshot {
    pub fen: String,
    #[serde(default)]
    pub start_fen: Option<String>,
    #[serde(default)]
    pub moves: Option<Vec<MoveInput>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReasonsItem {
    pub fen: String,
    #[serde(rename = "move")]
    pub mv: MoveInput,
    pub score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomBotBrief {
    pub elo: i32,
    pub blunder_rate: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op")]
pub enum EngineRequest {
    #[serde(rename = "aiMove")]
    AiMove {
        position: PositionSnapshot,
        bot: BotProfile,
    },
    #[serde(rename = "analyzeMove")]
    #[serde(rename_all = "camelCase")]
    AnalyzeMove {
        fen_before: String,
        #[serde(rename = "move")]
        mv: MoveInput,
        budget_ms: u64,
        ply_index: usize,
    },
    #[serde(rename = "search")]
    #[serde(rename_all = "camelCase")]
    Search {
        position: PositionSnapshot,
        max_depth: u8,
        time_limit_ms: u64,
        #[serde(default)]
        quiescence_depth: Option<u8>,
        #[serde(default)]
        with_reasons: Option<bool>,
    },
    #[serde(rename = "topLines")]
    #[serde(rename_all = "camelCase")]
    TopLines {
        fen: String,
        depth: u8,
        count: usize,
        time_limit_ms: u64,
    },
    #[serde(rename = "completedGame")]
    #[serde(rename_all = "camelCase")]
    CompletedGame {
        moves: Vec<MoveAnalysis>,
        #[serde(default)]
        start_fen: Option<String>,
    },
    #[serde(rename = "customAIMove")]
    CustomAiMove {
        state: CustomGameState,
        #[serde(default)]
        bot: Option<CustomBotBrief>,
    },
    #[serde(rename = "gradeFromScores")]
    #[serde(rename_all = "camelCase")]
    GradeFromScores {
        fen_before: String,
        #[serde(rename = "move")]
        mv: MoveInput,
        best: MoveInput,
        best_score: i32,
        second_best_score: i32,
        eval_after: i32,
        pv_san: Vec<String>,
        legal_move_count: usize,
        ply_index: usize,
    },
    #[serde(rename = "reasons")]
    Reasons { items: Vec<ReasonsItem> },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResultPayload {
    pub score: i32,
    pub best_move: Option<PlainMove>,
    pub reasons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeMoveResultPayload {
    #[serde(flatten)]
    pub quality: MoveQualityAnalysis,
    pub reasons: Vec<String>,
}

fn load_fen_lenient(fen: &str) -> AppResult<ChessBoard> {
    ChessBoard::from_fen(fen).or_else(|_| ChessBoard::from_fen_unchecked(fen))
}

pub fn restore_position(snapshot: &PositionSnapshot) -> AppResult<ChessBoard> {
    if let (Some(start_fen), Some(moves)) = (&snapshot.start_fen, &snapshot.moves) {
        if let Ok(mut replay) = load_fen_lenient(start_fen) {
            let mut all_ok = true;
            for m in moves {
                if replay
                    .make_move_coords(&m.from, &m.to, m.promotion.as_deref())
                    .is_err()
                {
                    all_ok = false;
                    break;
                }
            }
            if all_ok && replay.fen() == snapshot.fen {
                return Ok(replay);
            }
        }
    }
    load_fen_lenient(&snapshot.fen)
}

pub fn run_engine_request_value(
    req: EngineRequest,
    rng: &mut FastRng,
) -> AppResult<serde_json::Value> {
    match req {
        EngineRequest::AiMove { position, bot } => {
            let mut board = restore_position(&position)?;
            let best = get_ai_move(&mut board, &bot, rng).map(|m| m.to_plain());
            serde_json::to_value(best).map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::AnalyzeMove {
            fen_before,
            mv,
            budget_ms,
            ply_index,
        } => {
            let mut before = load_fen_lenient(&fen_before)?;
            let mut probe = load_fen_lenient(&fen_before)?;
            let executed = probe.make_move_coords(&mv.from, &mv.to, mv.promotion.as_deref())?;
            let quality = analyze_move_in_position(&mut before, &executed, budget_ms, ply_index);
            let reasons =
                decode_move_reasons(&load_fen_lenient(&fen_before)?, &executed, Some(quality.eval_after));
            serde_json::to_value(AnalyzeMoveResultPayload { quality, reasons })
                .map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::Search {
            position,
            max_depth,
            time_limit_ms,
            quiescence_depth,
            with_reasons,
        } => {
            let mut board = restore_position(&position)?;
            let res = iterative_deepening_search(
                &mut board,
                max_depth,
                time_limit_ms,
                quiescence_depth.unwrap_or(3),
            );
            let reasons = if with_reasons.unwrap_or(false) {
                if let Some(bm) = &res.best_move {
                    decode_move_reasons(&board, bm, Some(res.score))
                } else {
                    Vec::new()
                }
            } else {
                Vec::new()
            };
            let payload = SearchResultPayload {
                score: res.score,
                best_move: res.best_move.map(|m| m.to_plain()),
                reasons,
            };
            serde_json::to_value(payload).map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::TopLines {
            fen,
            depth,
            count,
            time_limit_ms,
        } => {
            let mut board = load_fen_lenient(&fen)?;
            let lines = analyze_top_lines(&mut board, depth, count, time_limit_ms);
            serde_json::to_value(lines).map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::CompletedGame { moves, start_fen } => {
            let out = analyze_completed_game(&moves, start_fen.as_deref());
            serde_json::to_value(out).map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::CustomAiMove { state, bot } => {
            let br = bot.map(|b| b.blunder_rate).unwrap_or(0.0);
            let mv = get_custom_ai_move(&state, br, rng);
            serde_json::to_value(mv).map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::GradeFromScores {
            fen_before,
            mv,
            best,
            best_score,
            second_best_score,
            eval_after,
            pv_san,
            legal_move_count,
            ply_index,
        } => {
            let before = load_fen_lenient(&fen_before)?;
            let mut p1 = load_fen_lenient(&fen_before)?;
            let executed = p1.make_move_coords(&mv.from, &mv.to, mv.promotion.as_deref())?;
            let mut p2 = load_fen_lenient(&fen_before)?;
            let _best_check = p2.make_move_coords(&best.from, &best.to, best.promotion.as_deref())?;
            let inputs = MoveQualityInputs {
                best_move: best,
                best_score,
                second_best_score,
                eval_after,
                legal_move_count,
                pv_san,
            };
            let quality = build_move_quality(&before, &executed, &inputs, ply_index)?;
            let reasons = decode_move_reasons(&before, &executed, Some(quality.eval_after));
            serde_json::to_value(AnalyzeMoveResultPayload { quality, reasons })
                .map_err(|e| AppError::Serialization(e.to_string()))
        }
        EngineRequest::Reasons { items } => {
            let mut list = Vec::with_capacity(items.len());
            for item in items {
                let r = match load_fen_lenient(&item.fen) {
                    Ok(before) => {
                        let mut probe = before.clone();
                        match probe.make_move_coords(
                            &item.mv.from,
                            &item.mv.to,
                            item.mv.promotion.as_deref(),
                        ) {
                            Ok(moved) => decode_move_reasons(&before, &moved, Some(item.score)),
                            Err(_) => Vec::new(),
                        }
                    }
                    Err(_) => Vec::new(),
                };
                list.push(r);
            }
            serde_json::to_value(list).map_err(|e| AppError::Serialization(e.to_string()))
        }
    }
}

pub fn run_engine_request_json(req_json: &str, rng: &mut FastRng) -> AppResult<String> {
    let req: EngineRequest = serde_json::from_str(req_json)
        .map_err(|e| AppError::Serialization(format!("Invalid EngineRequest JSON: {e}")))?;
    let val = run_engine_request_value(req, rng)?;
    serde_json::to_string(&val).map_err(|e| AppError::Serialization(e.to_string()))
}

/// Thread-safe session state held behind Arc<RwLock<...>> across FFI / Tauri / WASM shells.
#[derive(Debug)]
pub struct EngineHub {
    pub standard_board: ChessBoard,
    pub custom_state: Option<CustomGameState>,
    pub rng: FastRng,
}

impl Default for EngineHub {
    fn default() -> Self {
        Self {
            standard_board: ChessBoard::new(),
            custom_state: None,
            rng: FastRng::from_system(),
        }
    }
}

impl EngineHub {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn load_standard_fen(&mut self, fen: &str, skip_validation: bool) -> AppResult<String> {
        let board = if skip_validation {
            ChessBoard::from_fen_unchecked(fen)?
        } else {
            ChessBoard::from_fen(fen)?
        };
        self.standard_board = board;
        self.custom_state = None;
        Ok(self.standard_board.fen())
    }

    pub fn reset_standard(&mut self) -> String {
        self.standard_board = ChessBoard::new();
        self.custom_state = None;
        self.standard_board.fen()
    }

    pub fn start_variant(&mut self, variant_id: VariantId) -> CustomGameState {
        let cfg = variant_to_custom_config(variant_id, &mut self.rng);
        let state = crate::custom_variant::create_custom_game_state(cfg, crate::types::PieceColor::W);
        self.custom_state = Some(state.clone());
        state
    }

    pub fn make_standard_move(
        &mut self,
        from: &str,
        to: &str,
        promotion: Option<&str>,
    ) -> AppResult<PlainMove> {
        let mv = self.standard_board.make_move_coords(from, to, promotion)?;
        Ok(mv.to_plain())
    }

    pub fn make_san_move(&mut self, san: &str) -> AppResult<PlainMove> {
        let mv = self.standard_board.make_san_move(san)?;
        Ok(mv.to_plain())
    }

    pub fn undo_standard_move(&mut self) -> bool {
        self.standard_board.undo_unchecked().is_some()
    }

    pub fn legal_moves_for_square(&mut self, sq: &str) -> Vec<PlainMove> {
        self.standard_board
            .legal_moves()
            .into_iter()
            .filter(|m| m.from_name() == sq)
            .map(|m| m.to_plain())
            .collect()
    }

    pub fn all_legal_moves(&mut self) -> Vec<PlainMove> {
        self.standard_board
            .legal_moves()
            .into_iter()
            .map(|m| m.to_plain())
            .collect()
    }

    pub fn play_best_standard_ai(&mut self, bot: &BotProfile) -> Option<PlainMove> {
        let mv = get_ai_move(&mut self.standard_board, bot, &mut self.rng)?;
        let _ = self.standard_board.make_move_coords(
            &mv.from_name(),
            &mv.to_name(),
            mv.promotion.map(|p| p.as_char().to_string()).as_deref(),
        );
        Some(mv.to_plain())
    }

    pub fn binary_snapshot(&mut self) -> BoardBinarySnapshot {
        let eval_cp = evaluate_board(&mut self.standard_board);
        self.standard_board.to_binary_snapshot(eval_cp)
    }

    pub fn custom_legal_moves(&self) -> Vec<crate::custom_variant::CustomMove> {
        self.custom_state
            .as_ref()
            .map(get_all_legal_moves)
            .unwrap_or_default()
    }

    pub fn step_custom_move(&mut self, mv: &crate::custom_variant::CustomMove) -> Option<CustomGameState> {
        let cur = self.custom_state.as_ref()?;
        let next = execute_custom_move(cur, mv);
        self.custom_state = Some(next.clone());
        Some(next)
    }
}

pub type SharedEngineHub = Arc<RwLock<EngineHub>>;

pub fn new_shared_hub() -> SharedEngineHub {
    Arc::new(RwLock::new(EngineHub::new()))
}

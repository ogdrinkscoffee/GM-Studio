use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use app_core::bots::{ai_bot_profiles, create_custom_bot_profile};
use app_core::eval::{evaluate_board, format_evaluation, get_ai_move, win_chance_from_cp};
use app_core::puzzles::{get_filtered_puzzle, get_local_daily_puzzle, puzzle_database};
use app_core::{
    new_shared_hub, run_engine_request_json, BotProfile, FastRng, PieceColor, PlainMove, Puzzle,
    SharedEngineHub,
};

uniffi::setup_scaffolding!();

#[derive(Debug, thiserror::Error, uniffi::Error)]
pub enum FfiError {
    #[error("Invalid input: {message}")]
    InvalidInput { message: String },
    #[error("Illegal move: {message}")]
    IllegalMove { message: String },
    #[error("Engine state lock poisoned")]
    StatePoisoned,
    #[error("Serialization failure: {message}")]
    Serialization { message: String },
}

impl From<app_core::AppError> for FfiError {
    fn from(value: app_core::AppError) -> Self {
        match value {
            app_core::AppError::IllegalMove(message) => FfiError::IllegalMove { message },
            other => FfiError::InvalidInput {
                message: other.to_string(),
            },
        }
    }
}

#[derive(Debug, Clone, uniffi::Record)]
pub struct FfiMove {
    pub from: String,
    pub to: String,
    pub san: String,
    pub promotion: Option<String>,
    pub is_capture: bool,
    pub gives_check: bool,
}

impl From<PlainMove> for FfiMove {
    fn from(m: PlainMove) -> Self {
        let gives_check = m.san.ends_with('+') || m.san.ends_with('#');
        Self {
            from: m.from,
            to: m.to,
            san: m.san,
            promotion: m.promotion,
            is_capture: m.captured.is_some(),
            gives_check,
        }
    }
}

#[derive(Debug, Clone, uniffi::Record)]
pub struct FfiEvalSnapshot {
    pub score_cp: i32,
    pub formatted_eval: String,
    pub win_chance_white: i32,
    pub is_check: bool,
    pub is_checkmate: bool,
    pub is_game_over: bool,
}

#[derive(Debug, Clone, uniffi::Record)]
pub struct FfiPuzzle {
    pub id: String,
    pub fen: String,
    pub moves: Vec<String>,
    pub rating: i32,
    pub theme: String,
    pub category: String,
    pub player_color: String,
    pub explanation: String,
}

#[derive(Debug, Clone, uniffi::Record)]
pub struct FfiBotProfile {
    pub id: String,
    pub name: String,
    pub elo: i32,
    pub depth: u8,
    pub blunder_rate: f64,
    pub tagline: String,
    pub category: String,
}

fn puzzle_to_ffi(p: &Puzzle) -> FfiPuzzle {
    FfiPuzzle {
        id: p.id.clone(),
        fen: p.fen.clone(),
        moves: p.moves.clone(),
        rating: p.rating,
        theme: p.theme.clone(),
        category: p.category.clone().unwrap_or_else(|| p.theme.clone()),
        player_color: match p.player_color {
            PieceColor::W => "w".to_string(),
            PieceColor::B => "b".to_string(),
        },
        explanation: p.description.clone(),
    }
}

#[derive(uniffi::Object)]
pub struct EngineSession {
    hub: SharedEngineHub,
    rng_counter: AtomicU64,
}

impl EngineSession {
    fn next_rng(&self) -> FastRng {
        let seed = self.rng_counter.fetch_add(1, Ordering::Relaxed) ^ 0xA24B_AED4_963E_E407;
        FastRng::seed(seed)
    }
}

#[uniffi::export]
impl EngineSession {
    #[uniffi::constructor]
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            hub: new_shared_hub(),
            rng_counter: AtomicU64::new(1),
        })
    }

    pub fn reset(&self) -> Result<(), FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        guard.reset_standard();
        Ok(())
    }

    pub fn load_fen(&self, fen: String) -> Result<(), FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        guard.load_standard_fen(&fen, false)?;
        Ok(())
    }

    pub fn get_fen(&self) -> Result<String, FfiError> {
        let guard = self.hub.read().map_err(|_| FfiError::StatePoisoned)?;
        Ok(guard.standard_board.fen())
    }

    pub fn turn(&self) -> Result<String, FfiError> {
        let guard = self.hub.read().map_err(|_| FfiError::StatePoisoned)?;
        Ok(match guard.standard_board.turn() {
            PieceColor::W => "w".to_string(),
            PieceColor::B => "b".to_string(),
        })
    }

    pub fn board_snapshot(&self) -> Result<Vec<u8>, FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        Ok(guard.binary_snapshot().bytes.to_vec())
    }

    pub fn eval_snapshot(&self) -> Result<FfiEvalSnapshot, FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        let cp = evaluate_board(&mut guard.standard_board);
        Ok(FfiEvalSnapshot {
            score_cp: cp,
            formatted_eval: format_evaluation(cp),
            win_chance_white: win_chance_from_cp(cp),
            is_check: guard.standard_board.in_check(),
            is_checkmate: guard.standard_board.is_checkmate(),
            is_game_over: guard.standard_board.is_game_over(),
        })
    }

    pub fn get_legal_moves(&self) -> Result<Vec<FfiMove>, FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        Ok(guard
            .all_legal_moves()
            .into_iter()
            .map(Into::into)
            .collect())
    }

    pub fn make_move(
        &self,
        from: String,
        to: String,
        promotion: Option<String>,
    ) -> Result<FfiMove, FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        let mv = guard.make_standard_move(&from, &to, promotion.as_deref())?;
        Ok(mv.into())
    }

    pub fn undo(&self) -> Result<bool, FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        Ok(guard.undo_standard_move())
    }

    pub fn compute_ai_move(
        &self,
        elo: i32,
        depth: u8,
        blunder_rate: f64,
    ) -> Result<Option<FfiMove>, FfiError> {
        let mut guard = self.hub.write().map_err(|_| FfiError::StatePoisoned)?;
        let mut rng = self.next_rng();
        let mut bot: BotProfile = create_custom_bot_profile(elo);
        bot.depth = depth.clamp(1, 6);
        bot.blunder_rate = blunder_rate.clamp(0.0, 1.0);
        Ok(get_ai_move(&mut guard.standard_board, &bot, &mut rng).map(|m| m.to_plain().into()))
    }

    pub fn run_request_json(&self, req_json: String) -> Result<String, FfiError> {
        let mut rng = self.next_rng();
        run_engine_request_json(&req_json, &mut rng).map_err(FfiError::from)
    }
}

#[uniffi::export]
pub fn get_all_bot_profiles() -> Vec<FfiBotProfile> {
    ai_bot_profiles()
        .into_iter()
        .map(|b| FfiBotProfile {
            id: b.id,
            name: b.name,
            elo: b.elo,
            depth: b.depth,
            blunder_rate: b.blunder_rate,
            tagline: b.style_label.unwrap_or(b.description),
            category: b
                .category
                .and_then(|c| serde_json::to_value(c).ok())
                .and_then(|v| v.as_str().map(str::to_string))
                .unwrap_or_else(|| "intermediate".to_string()),
        })
        .collect()
}

#[uniffi::export]
pub fn get_filtered_puzzle_ffi(
    user_rating: i32,
    category: String,
    difficulty: String,
    solved_ids: Vec<String>,
    search_query: String,
) -> Option<FfiPuzzle> {
    let mut rng = FastRng::seed((solved_ids.len() as u64).wrapping_add(0x9E37_79B9));
    get_filtered_puzzle(
        user_rating,
        &category,
        &difficulty,
        &solved_ids,
        None,
        &search_query,
        &mut rng,
    )
    .as_ref()
    .map(puzzle_to_ffi)
}

#[uniffi::export]
pub fn get_daily_puzzle_ffi(date_key: String) -> Option<FfiPuzzle> {
    get_local_daily_puzzle(&date_key)
        .as_ref()
        .map(puzzle_to_ffi)
}

#[uniffi::export]
pub fn get_puzzles_total() -> u32 {
    puzzle_database().len() as u32
}

#[uniffi::export]
pub fn run_stateless_request_json(req_json: String) -> Result<String, FfiError> {
    let mut rng = FastRng::seed(0x474D_5354_5544_494F);
    run_engine_request_json(&req_json, &mut rng).map_err(FfiError::from)
}

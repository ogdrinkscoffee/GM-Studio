use app_core::bots::{
    ai_bot_profiles, create_custom_bot_profile, resolve_adaptive_bot, AdaptiveBotContext,
};
use app_core::chess::ChessBoard;
use app_core::eval::{evaluate_board, get_ai_move, win_chance_from_cp};
use app_core::puzzles::{
    get_adaptive_puzzle, get_filtered_puzzle, get_local_daily_puzzle, puzzle_database,
};
use app_core::review::parse_pgn;
use app_core::training::detect_opening;
use app_core::variants::chess_variants;
use app_core::{
    run_engine_request_json, BotPlayStyle, BotProfile, EngineHub, FastRng, PieceColor,
};
use wasm_bindgen::prelude::*;

fn js_err(err: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&err.to_string())
}

fn serialize_json<T: serde::Serialize>(value: &T) -> Result<String, JsValue> {
    serde_json::to_string(value).map_err(js_err)
}

fn parse_play_style(style: Option<String>) -> Option<BotPlayStyle> {
    let raw = style?;
    serde_json::from_str::<BotPlayStyle>(&format!("\"{}\"", raw)).ok()
}

#[wasm_bindgen]
pub struct WasmEngineSession {
    hub: EngineHub,
}

#[wasm_bindgen]
impl WasmEngineSession {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: Option<u64>) -> Self {
        let mut hub = EngineHub::new();
        if let Some(s) = seed {
            hub.rng = FastRng::seed(s);
        }
        Self { hub }
    }

    pub fn reset(&mut self) {
        self.hub.reset_standard();
    }

    pub fn load_fen(&mut self, fen: &str) -> Result<(), JsValue> {
        self.hub.load_standard_fen(fen, false).map(|_| ()).map_err(js_err)
    }

    pub fn get_fen(&self) -> String {
        self.hub.standard_board.fen()
    }

    pub fn turn(&self) -> String {
        match self.hub.standard_board.turn() {
            PieceColor::W => "w".to_string(),
            PieceColor::B => "b".to_string(),
        }
    }

    pub fn in_check(&self) -> bool {
        self.hub.standard_board.in_check()
    }

    pub fn is_checkmate(&mut self) -> bool {
        self.hub.standard_board.is_checkmate()
    }

    pub fn is_game_over(&mut self) -> bool {
        self.hub.standard_board.is_game_over()
    }

    pub fn make_move(
        &mut self,
        from: &str,
        to: &str,
        promotion: Option<String>,
    ) -> Result<String, JsValue> {
        let mv = self
            .hub
            .make_standard_move(from, to, promotion.as_deref())
            .map_err(js_err)?;
        serialize_json(&mv)
    }

    pub fn undo(&mut self) -> bool {
        self.hub.undo_standard_move()
    }

    pub fn get_legal_moves_json(&mut self) -> Result<String, JsValue> {
        serialize_json(&self.hub.all_legal_moves())
    }

    /// 72-byte compact board snapshot (64 squares + turn, castling, ep, halfmove, game flags + eval).
    pub fn board_snapshot_bytes(&mut self) -> js_sys::Uint8Array {
        let snap = self.hub.binary_snapshot();
        js_sys::Uint8Array::from(snap.bytes.as_slice())
    }

    /// 4-element Int32Array `[score_cp, win_chance_white, legal_moves_count, is_game_over]`.
    pub fn eval_snapshot(&mut self) -> js_sys::Int32Array {
        let cp = evaluate_board(&mut self.hub.standard_board);
        let win = win_chance_from_cp(cp);
        let legal_len = self.hub.standard_board.legal_moves_fast().len() as i32;
        let over = if self.hub.standard_board.is_game_over() { 1 } else { 0 };
        let data = [cp, win, legal_len, over];
        js_sys::Int32Array::from(data.as_slice())
    }

    pub fn static_eval_cp(&mut self) -> i32 {
        evaluate_board(&mut self.hub.standard_board)
    }

    pub fn get_ai_move_json(
        &mut self,
        elo: u16,
        depth: u8,
        blunder_rate: f64,
        play_style: Option<String>,
    ) -> Result<String, JsValue> {
        let mut bot: BotProfile = create_custom_bot_profile(elo as i32);
        bot.depth = depth.clamp(1, 6);
        bot.blunder_rate = blunder_rate.clamp(0.0, 1.0);
        if let Some(style) = parse_play_style(play_style) {
            bot.play_style = Some(style);
        }
        let mv = get_ai_move(&mut self.hub.standard_board, &bot, &mut self.hub.rng)
            .map(|m| m.to_plain());
        serialize_json(&mv)
    }
}

#[wasm_bindgen]
pub fn run_engine_request_wasm(req_json: &str, seed: Option<u64>) -> Result<String, JsValue> {
    let mut rng = FastRng::seed(seed.unwrap_or(0x9E37_79B9_7F4A_7C15));
    run_engine_request_json(req_json, &mut rng).map_err(js_err)
}

#[wasm_bindgen]
pub fn board_binary_snapshot_from_fen(fen: &str) -> Result<js_sys::Uint8Array, JsValue> {
    let mut board = ChessBoard::from_fen(fen).map_err(js_err)?;
    let cp = evaluate_board(&mut board);
    let snap = board.to_binary_snapshot(cp);
    Ok(js_sys::Uint8Array::from(snap.bytes.as_slice()))
}

#[wasm_bindgen]
pub fn validate_fen_wasm(fen: &str) -> Result<String, JsValue> {
    match ChessBoard::from_fen(fen) {
        Ok(b) => serialize_json(&serde_json::json!({
            "valid": true,
            "fen": b.fen(),
            "turn": match b.turn() { PieceColor::W => "w", PieceColor::B => "b" }
        })),
        Err(e) => serialize_json(&serde_json::json!({
            "valid": false,
            "error": e.to_string()
        })),
    }
}

#[wasm_bindgen]
pub fn get_puzzles_count() -> usize {
    puzzle_database().len()
}

#[wasm_bindgen]
pub fn get_adaptive_puzzle_wasm(
    user_rating: i32,
    solved_ids_json: &str,
    seed: Option<u64>,
) -> Result<String, JsValue> {
    let solved: Vec<String> = serde_json::from_str(solved_ids_json).map_err(js_err)?;
    let mut rng = FastRng::seed(seed.unwrap_or(0x517C_C1B7_2722_0A95));
    let puzzle = get_adaptive_puzzle(user_rating, &solved, &mut rng);
    serialize_json(&puzzle)
}

#[wasm_bindgen]
pub fn get_filtered_puzzle_wasm(
    user_rating: i32,
    category: &str,
    difficulty: &str,
    solved_ids_json: &str,
    search_query: &str,
    seed: Option<u64>,
) -> Result<String, JsValue> {
    let solved: Vec<String> = serde_json::from_str(solved_ids_json).map_err(js_err)?;
    let mut rng = FastRng::seed(seed.unwrap_or(0x2545_F491_4F6C_DD1D));
    let puzzle = get_filtered_puzzle(
        user_rating,
        category,
        difficulty,
        &solved,
        None,
        search_query,
        &mut rng,
    );
    serialize_json(&puzzle)
}

#[wasm_bindgen]
pub fn get_local_daily_puzzle_wasm(date_key: &str) -> Result<String, JsValue> {
    let puzzle = get_local_daily_puzzle(date_key);
    serialize_json(&puzzle)
}

#[wasm_bindgen]
pub fn get_bot_profiles_wasm() -> Result<String, JsValue> {
    serialize_json(&ai_bot_profiles())
}

#[wasm_bindgen]
pub fn resolve_adaptive_bot_wasm(ctx_json: &str) -> Result<String, JsValue> {
    let ctx: AdaptiveBotContext = serde_json::from_str(ctx_json).map_err(js_err)?;
    serialize_json(&resolve_adaptive_bot(&ctx))
}

#[wasm_bindgen]
pub fn parse_pgn_wasm(pgn: &str) -> Result<String, JsValue> {
    let parsed = parse_pgn(pgn).map_err(js_err)?;
    serialize_json(&parsed)
}

#[wasm_bindgen]
pub fn detect_opening_wasm(moves_san_json: &str) -> Result<String, JsValue> {
    let moves: Vec<String> = serde_json::from_str(moves_san_json).map_err(js_err)?;
    serialize_json(&detect_opening(&moves))
}

#[wasm_bindgen]
pub fn get_variants_wasm() -> Result<String, JsValue> {
    serialize_json(&chess_variants())
}

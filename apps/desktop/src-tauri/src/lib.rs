use app_core::bots::ai_bot_profiles;
use app_core::puzzles::{get_local_daily_puzzle, puzzle_database};
use app_core::{new_shared_hub, run_engine_request_json, FastRng, PlainMove, SharedEngineHub};
use serde::Serialize;

mod dlc;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopSessionSnapshot {
    pub fen: String,
    pub turn: String,
    pub in_check: bool,
    pub binary_snapshot: Vec<u8>,
    pub legal_moves: Vec<PlainMove>,
}

fn read_snapshot(hub: &SharedEngineHub) -> Result<DesktopSessionSnapshot, String> {
    let mut guard = hub.write().map_err(|_| "Engine state lock poisoned".to_string())?;
    let snap = guard.binary_snapshot().bytes.to_vec();
    let legal = guard.all_legal_moves();
    let fen = guard.standard_board.fen();
    let turn = guard.standard_board.turn().as_str().to_string();
    let in_check = guard.standard_board.in_check();
    Ok(DesktopSessionSnapshot {
        fen,
        turn,
        in_check,
        binary_snapshot: snap,
        legal_moves: legal,
    })
}

#[tauri::command]
async fn engine_snapshot(
    state: tauri::State<'_, SharedEngineHub>,
) -> Result<DesktopSessionSnapshot, String> {
    read_snapshot(&state)
}

#[tauri::command]
async fn engine_reset(
    state: tauri::State<'_, SharedEngineHub>,
) -> Result<DesktopSessionSnapshot, String> {
    {
        let mut guard = state
            .write()
            .map_err(|_| "Engine state lock poisoned".to_string())?;
        guard.reset_standard();
    }
    read_snapshot(&state)
}

#[tauri::command]
async fn engine_load_fen(
    fen: String,
    state: tauri::State<'_, SharedEngineHub>,
) -> Result<DesktopSessionSnapshot, String> {
    {
        let mut guard = state
            .write()
            .map_err(|_| "Engine state lock poisoned".to_string())?;
        guard
            .load_standard_fen(&fen, false)
            .map_err(|e| e.to_string())?;
    }
    read_snapshot(&state)
}

#[tauri::command]
async fn engine_make_move(
    from: String,
    to: String,
    promotion: Option<String>,
    state: tauri::State<'_, SharedEngineHub>,
) -> Result<PlainMove, String> {
    let mut guard = state
        .write()
        .map_err(|_| "Engine state lock poisoned".to_string())?;
    guard
        .make_standard_move(&from, &to, promotion.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn engine_run_request(req_json: String) -> Result<String, String> {
    let mut rng = FastRng::from_system();
    run_engine_request_json(&req_json, &mut rng).map_err(|e| e.to_string())
}

#[tauri::command]
async fn engine_catalog_meta() -> Result<serde_json::Value, String> {
    Ok(serde_json::json!({
        "puzzlesCount": puzzle_database().len(),
        "botsCount": ai_bot_profiles().len(),
        "dailySample": get_local_daily_puzzle("2026-11-18")
    }))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let hub = new_shared_hub();
    let dlc_state = dlc::DlcState::default();
    if let Err(err) = tauri::Builder::default()
        .manage(hub)
        .manage(dlc_state)
        .invoke_handler(tauri::generate_handler![
            engine_snapshot,
            engine_reset,
            engine_load_fen,
            engine_make_move,
            engine_run_request,
            engine_catalog_meta,
            dlc::dlc_get_available_disk_bytes,
            dlc::dlc_get_temp_file_size,
            dlc::dlc_download_to_temp,
            dlc::dlc_abort_download,
            dlc::dlc_hash_file,
            dlc::dlc_finalize_atomically,
            dlc::dlc_delete_temp_file,
            dlc::dlc_delete_installed_pack,
            dlc::dlc_exists_installed
        ])
        .run(tauri::generate_context!())
    {
        eprintln!("Failed to launch Tauri desktop shell: {err}");
    }
}

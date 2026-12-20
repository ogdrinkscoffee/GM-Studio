pub mod bots;
pub mod chess;
pub mod custom_variant;
pub mod error;
pub mod eval;
pub mod puzzles;
pub mod review;
pub mod rng;
pub mod state;
pub mod training;
pub mod types;
pub mod variants;

pub use error::{AppError, AppResult};
pub use rng::FastRng;
pub use state::{
    new_shared_hub, run_engine_request_json, run_engine_request_value, EngineHub, EngineRequest,
    SharedEngineHub,
};
pub use types::*;

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use crate::bots::{
        ai_bot_profiles, create_custom_bot_profile, resolve_adaptive_bot, AdaptiveBotContext,
        MAX_AI_ELO, MIN_AI_ELO,
    };
    use crate::chess::{ChessBoard, START_FEN};
    use crate::custom_variant::{
        choose_smart_duck_pos, create_custom_game_state, default_custom_presets,
        execute_custom_move, get_all_legal_moves, get_piece_moves, variant_to_custom_config,
        CustomMove, CustomWinner, PieceMoveOptions,
    };
    use crate::eval::{
        analyze_completed_game, analyze_move_in_position, analyze_top_lines,
        calculate_accuracy_from_moves, calculate_single_move_accuracy, classify_move,
        compute_game_phase_accuracy, compute_human_think_delay_ms, decode_move_reasons,
        estimate_performance_elo, evaluate_board, format_evaluation, get_ai_move,
        get_threatened_squares, minimax, score_move_style_bias, win_chance_from_cp, INF,
    };
    use crate::puzzles::{
        calculate_puzzle_rating_change, compute_daily_puzzle_streak, get_adaptive_puzzle,
        get_filtered_puzzle, get_local_daily_puzzle, get_puzzle_rush_sequence,
        normalize_puzzle_category, puzzle_database, shift_date_key, DailyPuzzleStreakState,
    };
    use crate::review::{
        apply_odds_to_standard_fen, build_annotated_pgn, compute_average_cpl, fen_to_grid_state,
        find_games_with_position, format_pgn_eval, format_time_control, grid_state_to_fen,
        normalize_position_query, parse_pgn, position_key, sanitize_castling_for_grid,
        set_square_piece_in_grid, validate_edited_position, AnnotatedPgnOptions, EditablePiece,
        OddsType,
    };
    use crate::rng::FastRng;
    use crate::state::{new_shared_hub, run_engine_request_json};
    use crate::training::{
        build_any_online_time_control, compute_classic_online_move, compute_live_clock_ms,
        compute_online_elo_delta, detect_opening, format_online_clock,
        get_elo_bucket_for_time_control, get_opening_continuations, opening_traps,
        sanitize_online_username, search_global_catalog, OnlineMatchSnapshot,
        OnlineTimeControlType,
    };
    use crate::types::{
        AdaptivePosture, BotPlayStyle, CustomBoardSquare, CustomVariantConfig, CustomVariantRules,
        GameHistoryItem, MoveAnalysis, MoveClassification, PieceColor, PieceType, VariantId,
        WinConditions,
    };
    use crate::variants::{
        check_king_of_the_hill_win, check_racing_kings_win, chess_variants, generate_chess960_fen,
        generate_transcendental_fen, is_stockfish_variant,
    };

    #[test]
    fn initial_board_eval_near_zero() {
        let mut board = ChessBoard::new();
        let score = evaluate_board(&mut board);
        assert!(score.abs() < 50, "Expected near 0, got {score}");
    }

    #[test]
    fn minimax_detects_mate_in_one() {
        let mut board =
            ChessBoard::from_fen("r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1")
                .expect("valid mate fen");
        let mut nodes = 0u64;
        let res = minimax(&mut board, 2, -INF, INF, true, &mut nodes, None, 3, None);
        let mv = res.best_move.expect("best move found");
        assert_eq!(mv.from_name(), "f3");
        assert_eq!(mv.to_name(), "f7");
    }

    #[test]
    fn win_chance_and_eval_formatting() {
        assert_eq!(win_chance_from_cp(0), 50);
        assert!(win_chance_from_cp(500) > 85);
        assert!(win_chance_from_cp(-500) < 15);
        assert_eq!(win_chance_from_cp(20000), 100);
        assert_eq!(win_chance_from_cp(-20000), 0);

        assert_eq!(format_evaluation(150), "+1.5");
        assert_eq!(format_evaluation(-80), "-0.8");
        assert_eq!(format_evaluation(20000), "+M1");
        assert_eq!(format_evaluation(-20000), "-M1");

        assert_eq!(
            classify_move(200, -300, PieceColor::W, false, false),
            MoveClassification::Blunder
        );
        assert_eq!(
            classify_move(100, 150, PieceColor::W, true, false),
            MoveClassification::Best
        );
    }

    #[test]
    fn chess960_and_transcendental_valid() {
        let mut rng = FastRng::seed(42);
        let f960 = generate_chess960_fen(&mut rng);
        let board960 = ChessBoard::from_fen(&f960).expect("valid 960 fen");
        assert_eq!(board960.turn(), PieceColor::W);
        let rank1 = f960.split(' ').next().unwrap().split('/').nth(7).unwrap();
        assert_eq!(rank1.len(), 8);
        assert!(rank1.contains('K') && rank1.contains('Q') && rank1.contains('R'));

        let ftrans = generate_transcendental_fen(&mut rng);
        let mut btrans = ChessBoard::from_fen(&ftrans).expect("valid transcendental fen");
        assert!(btrans.legal_moves().len() >= 16);
    }

    #[test]
    fn variant_win_conditions_koth_and_racing_kings() {
        let start = ChessBoard::new();
        assert_eq!(check_king_of_the_hill_win(&start), None);
        let koth = ChessBoard::from_fen(
            "rnbqkbnr/pppppppp/8/8/4K3/8/PPPP1PPP/RNBQ1BNR w - - 0 1",
        )
        .expect("koth fen");
        assert_eq!(check_king_of_the_hill_win(&koth), Some(PieceColor::W));

        let rk_fen = chess_variants()
            .into_iter()
            .find(|v| v.id == VariantId::RacingKings)
            .and_then(|v| v.start_fen)
            .unwrap();
        let rk = ChessBoard::from_fen(&rk_fen).expect("rk fen");
        assert_eq!(check_racing_kings_win(&rk), None);

        let rk_win = ChessBoard::from_fen("4K3/8/8/8/8/8/8/4k3 w - - 0 1").unwrap();
        assert_eq!(check_racing_kings_win(&rk_win), Some(PieceColor::W));
    }

    #[test]
    fn all_1030_puzzles_have_valid_fens_and_legal_uci_moves() {
        let db = puzzle_database();
        assert!(db.len() >= 1000, "Expected >=1000 puzzles, got {}", db.len());
        let mut seen = HashSet::new();
        for p in db {
            assert!(seen.insert(p.id.as_str()), "Duplicate puzzle id {}", p.id);
            let mut board = ChessBoard::from_fen(&p.fen)
                .or_else(|_| ChessBoard::from_fen_unchecked(&p.fen))
                .unwrap_or_else(|e| panic!("Bad FEN {}: {e}", p.id));
            assert_eq!(
                board.turn(),
                p.player_color,
                "Turn mismatch on puzzle {}",
                p.id
            );
            assert!(!p.moves.is_empty(), "Empty moves on puzzle {}", p.id);
            for (idx, uci) in p.moves.iter().enumerate() {
                board.make_uci_move(uci).unwrap_or_else(|e| {
                    panic!(
                        "Illegal UCI {} at step {} of puzzle {} ({}): {}",
                        uci, idx, p.id, p.fen, e
                    )
                });
            }
        }
    }

    #[test]
    fn puzzle_filtering_daily_and_rush() {
        let mut rng = FastRng::seed(123);
        assert_eq!(normalize_puzzle_category(Some("Pin & Skewer")), "Pins & Skewers");
        assert_eq!(
            normalize_puzzle_category(Some("Greek Gift")),
            "Sacrifices & Attack"
        );

        let fork = get_filtered_puzzle(1000, "Forks & Outposts", "all", &[], None, "", &mut rng)
            .unwrap();
        assert_eq!(fork.category.as_deref(), Some("Forks & Outposts"));

        let master = get_filtered_puzzle(2400, "All Themes", "master", &[], None, "", &mut rng)
            .unwrap();
        assert!(master.rating >= 2200);

        let search =
            get_filtered_puzzle(1500, "All Themes", "all", &[], None, "smothered", &mut rng)
                .unwrap();
        assert!(search.theme.to_ascii_lowercase().contains("smothered"));

        let adaptive_low = get_adaptive_puzzle(500, &[], &mut rng).unwrap();
        assert!(adaptive_low.rating <= 1000);
        let adaptive_high = get_adaptive_puzzle(2600, &[], &mut rng).unwrap();
        assert!(adaptive_high.rating >= 1900);

        assert_eq!(calculate_puzzle_rating_change(1200, 1200, true), 16);
        assert_eq!(calculate_puzzle_rating_change(1200, 1200, false), -16);

        let d1 = get_local_daily_puzzle("2026-11-18").unwrap();
        let d2 = get_local_daily_puzzle("2026-11-18").unwrap();
        let d3 = get_local_daily_puzzle("2026-11-19").unwrap();
        assert_eq!(d1.id, d2.id);
        assert!(d1.theme.starts_with("Daily Challenge · "));
        assert_ne!(d1.id, d3.id);

        let rush = get_puzzle_rush_sequence();
        assert_eq!(rush.len(), puzzle_database().len());
        for w in rush.windows(2) {
            assert!(w[1].rating >= w[0].rating);
        }
    }

    #[test]
    fn daily_streak_tracking() {
        assert_eq!(shift_date_key("2026-11-18", -1), "2026-11-17");
        assert_eq!(shift_date_key("2026-03-01", -1), "2026-02-28");

        let empty = compute_daily_puzzle_streak(&DailyPuzzleStreakState::default(), "2026-11-18");
        assert_eq!(empty.current_streak, 0);
        assert_eq!(empty.last_7_days.len(), 7);
        assert_eq!(empty.last_7_days[6].date_key, "2026-11-18");

        let grace = compute_daily_puzzle_streak(
            &DailyPuzzleStreakState {
                solved_dates: vec![
                    "2026-11-15".into(),
                    "2026-11-16".into(),
                    "2026-11-17".into(),
                ],
                daily_challenge_solved_dates: vec![],
                best_streak: 2,
            },
            "2026-11-18",
        );
        assert_eq!(grace.current_streak, 3);
        assert_eq!(grace.best_streak, 3);
        assert!(grace.at_risk);
    }

    #[test]
    fn custom_variants_fairy_pieces_and_special_rules() {
        let mut rng = FastRng::seed(7);
        assert_eq!(chess_variants().len(), 36);
        assert!(is_stockfish_variant("standard"));
        assert!(is_stockfish_variant("chess960"));
        assert!(!is_stockfish_variant("crazyhouse"));
        assert!(!is_stockfish_variant("atomic"));

        let presets = default_custom_presets();
        assert_eq!(presets.len(), 5);

        let mut grid = vec![vec![None; 8]; 8];
        grid[4][4] = Some(CustomBoardSquare {
            piece_type: PieceType::E,
            color: PieceColor::W,
            absorbed: None,
        });
        grid[3][3] = Some(CustomBoardSquare {
            piece_type: PieceType::P,
            color: PieceColor::W,
            absorbed: None,
        });
        let gaja_rules = presets[0].rules.clone();
        let ele_moves = get_piece_moves(&grid, 4, 4, &gaja_rules, None, &PieceMoveOptions::default());
        assert_eq!(ele_moves.len(), 4);

        let chat_cfg = variant_to_custom_config(VariantId::Chaturanga, &mut rng);
        assert!(!chat_cfg.rules.pawn_double_step);
        assert_eq!(chat_cfg.rules.promotion_piece, Some(PieceType::F));
        let chat_state = create_custom_game_state(chat_cfg, PieceColor::W);
        assert_eq!(get_all_legal_moves(&chat_state).len(), 16);

        let capa = variant_to_custom_config(VariantId::Capablanca10x8, &mut rng);
        assert_eq!(capa.board_width, 10);
        let capa_state = create_custom_game_state(capa, PieceColor::W);
        assert_eq!(get_all_legal_moves(&capa_state).len(), 28);

        // Antichess mandatory capture
        let anti_cfg = variant_to_custom_config(VariantId::Antichess, &mut rng);
        let mut anti_state = create_custom_game_state(anti_cfg, PieceColor::W);
        anti_state.grid = vec![vec![None; 8]; 8];
        anti_state.grid[4][4] = Some(CustomBoardSquare {
            piece_type: PieceType::R,
            color: PieceColor::W,
            absorbed: None,
        });
        anti_state.grid[4][6] = Some(CustomBoardSquare {
            piece_type: PieceType::P,
            color: PieceColor::B,
            absorbed: None,
        });
        let anti_moves = get_all_legal_moves(&anti_state);
        assert_eq!(anti_moves.len(), 1);
        assert_eq!((anti_moves[0].to_row, anti_moves[0].to_col), (4, 6));

        // Duck chess placement
        let duck_cfg = variant_to_custom_config(VariantId::DuckChess, &mut rng);
        let duck_state = create_custom_game_state(duck_cfg, PieceColor::W);
        let dpos = choose_smart_duck_pos(&duck_state, &mut rng).unwrap();
        assert!(duck_state.grid[dpos.row][dpos.col].is_none());

        // Gladiator shield blocks immediate recapture
        let glad_cfg = variant_to_custom_config(VariantId::Gladiator, &mut rng);
        let mut glad_state = create_custom_game_state(glad_cfg, PieceColor::W);
        glad_state.grid = vec![vec![None; 8]; 8];
        glad_state.grid[7][4] = Some(CustomBoardSquare {
            piece_type: PieceType::K,
            color: PieceColor::W,
            absorbed: None,
        });
        glad_state.grid[0][4] = Some(CustomBoardSquare {
            piece_type: PieceType::K,
            color: PieceColor::B,
            absorbed: None,
        });
        glad_state.grid[4][4] = Some(CustomBoardSquare {
            piece_type: PieceType::R,
            color: PieceColor::W,
            absorbed: None,
        });
        glad_state.grid[3][4] = Some(CustomBoardSquare {
            piece_type: PieceType::N,
            color: PieceColor::B,
            absorbed: None,
        });
        glad_state.grid[2][3] = Some(CustomBoardSquare {
            piece_type: PieceType::P,
            color: PieceColor::B,
            absorbed: None,
        });
        let glad_cap = get_all_legal_moves(&glad_state)
            .into_iter()
            .find(|m| (m.from_row, m.from_col, m.to_row, m.to_col) == (4, 4, 3, 4))
            .unwrap();
        let after_glad = execute_custom_move(&glad_state, &glad_cap);
        assert!(after_glad.shielded_pos.is_some());
        let black_replies = get_all_legal_moves(&after_glad);
        assert!(!black_replies.iter().any(|m| m.to_row == 3 && m.to_col == 4));

        // Extinction victory
        let ext_cfg = variant_to_custom_config(VariantId::Extinction, &mut rng);
        let mut ext_state = create_custom_game_state(ext_cfg, PieceColor::W);
        ext_state.grid = vec![vec![None; 8]; 8];
        ext_state.grid[7][4] = Some(CustomBoardSquare {
            piece_type: PieceType::K,
            color: PieceColor::W,
            absorbed: None,
        });
        ext_state.grid[0][4] = Some(CustomBoardSquare {
            piece_type: PieceType::K,
            color: PieceColor::B,
            absorbed: None,
        });
        ext_state.grid[4][0] = Some(CustomBoardSquare {
            piece_type: PieceType::R,
            color: PieceColor::W,
            absorbed: None,
        });
        ext_state.grid[2][0] = Some(CustomBoardSquare {
            piece_type: PieceType::P,
            color: PieceColor::B,
            absorbed: None,
        });
        ext_state.grid[0][7] = Some(CustomBoardSquare {
            piece_type: PieceType::R,
            color: PieceColor::B,
            absorbed: None,
        });
        ext_state.initial_piece_types = Some(crate::custom_variant::compute_initial_piece_types(&ext_state.grid));
        let ext_cap = CustomMove {
            from_row: 4,
            from_col: 0,
            to_row: 2,
            to_col: 0,
            piece: ext_state.grid[4][0].clone().unwrap(),
            captured: ext_state.grid[2][0].clone(),
            promotion: None,
            san: "Rxa6".into(),
            is_castle: None,
            is_en_passant: None,
            ep_capture_row: None,
            ep_capture_col: None,
        };
        let after_ext = execute_custom_move(&ext_state, &ext_cap);
        assert_eq!(after_ext.winner, Some(CustomWinner::W));
    }

    #[test]
    fn bots_adaptive_and_style_bias() {
        let profiles = ai_bot_profiles();
        assert!(profiles.len() >= 20);
        assert_eq!(create_custom_bot_profile(25).elo, MIN_AI_ELO);
        assert_eq!(create_custom_bot_profile(5000).elo, MAX_AI_ELO);

        let mut board =
            ChessBoard::from_fen("r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1")
                .unwrap();
        let mut rng = FastRng::seed(9);
        let top_bot = create_custom_bot_profile(3600);
        let best_mv = get_ai_move(&mut board, &top_bot, &mut rng).unwrap();
        assert_eq!((best_mv.from_name().as_str(), best_mv.to_name().as_str()), ("f3", "f7"));

        let mut trade_board = ChessBoard::from_fen("3qk3/8/8/8/8/8/3Q4/4K3 w - - 0 1").unwrap();
        let mut tb_clone = trade_board.clone();
        let qxd8 = tb_clone.make_san_move("Qxd8+").unwrap();
        tb_clone.undo_unchecked();
        let kd1 = tb_clone.make_san_move("Kd1").unwrap();
        assert!(
            score_move_style_bias(&mut trade_board, &qxd8, BotPlayStyle::Endgame)
                > score_move_style_bias(&mut trade_board, &kd1, BotPlayStyle::Endgame)
        );

        for coach_id in [
            "coach_mateo",
            "coach_helena",
            "coach_kenji",
            "coach_soraya",
            "coach_clara",
        ] {
            let found = profiles.iter().find(|b| b.id == coach_id);
            assert!(found.is_some(), "Expected coach profile {coach_id}");
            assert!(!found.unwrap().name.to_lowercase().contains("mikhail"));
        }

        let eased = resolve_adaptive_bot(&AdaptiveBotContext {
            player_rapid_elo: 1450,
            recent_games: vec![GameHistoryItem {
                id: "l1".into(),
                date: "2026-11-18".into(),
                variant: "standard".into(),
                player_color: PieceColor::W,
                opponent_name: "Bot".into(),
                opponent_elo: 1400,
                time_control: "Rapid 10+0".into(),
                result: "0-1".into(),
                reason: "checkmate".into(),
                moves_count: 28,
                pgn: String::new(),
                start_fen: None,
                accuracy_white: None,
                accuracy_black: None,
                player_accuracy: Some(62.0),
                blunders_count: Some(3),
                analyzed_moves: None,
            }],
            posture: Some(AdaptivePosture::Auto),
            coach_id: Some("coach_soraya".into()),
            in_game_eval_cp: Some(-320),
            player_color: Some(PieceColor::W),
            recent_player_move_accuracies: Some(vec![55.0, 60.0]),
            player_blunders_in_game: Some(2),
            moves_played: Some(16),
        });
        assert!(eased.effective_elo < 1450);
        assert_eq!(eased.bot.id, "coach_soraya");
    }

    #[test]
    fn analysis_review_tools_and_traps() {
        let mut board =
            ChessBoard::from_fen("r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1")
                .unwrap();
        let lines = analyze_top_lines(&mut board, 3, 3, 400);
        assert!(lines.len() >= 2);
        assert_eq!(lines[0].san, "Qxf7#");

        let mut start = ChessBoard::new();
        let e4 = start.make_san_move("e4").unwrap();
        start.undo_unchecked();
        let reasons = decode_move_reasons(&start, &e4, None);
        assert!(reasons.iter().any(|r| r.contains("e4")));

        let threats_board =
            ChessBoard::from_fen("rnbqkbnr/ppp2ppp/3p4/4N3/3Q4/8/PPPPPPPP/RNB1KB1R w KQkq - 0 4")
                .unwrap();
        let threats = get_threatened_squares(&threats_board, PieceColor::W);
        assert!(threats.contains(&"e5".to_string()));

        // Blunder detection on Qxe5
        let mut drop_board =
            ChessBoard::from_fen("r1bqkbnr/pppp1ppp/2n5/4p3/4Q3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3")
                .unwrap();
        let qxe5 = drop_board.make_san_move("Qxe5").unwrap();
        drop_board.undo_unchecked();
        let quality = analyze_move_in_position(&mut drop_board, &qxe5, 80, 10);
        assert_eq!(quality.classification, MoveClassification::Blunder);
        assert!(quality.move_accuracy < 45.0);

        // Completed game review
        let mut g = ChessBoard::new();
        let mut raw = Vec::new();
        for san in ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"] {
            let m = g.make_san_move(san).unwrap();
            raw.push(MoveAnalysis {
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
            });
        }
        let enriched = analyze_completed_game(&raw, None);
        assert_eq!(enriched.len(), 6);
        assert!(compute_game_phase_accuracy(&enriched, PieceColor::W).opening.is_some());
        assert_eq!(
            calculate_single_move_accuracy(50, 50, PieceColor::W, true, MoveClassification::Best),
            98.5
        );
        assert!(calculate_accuracy_from_moves(&enriched, PieceColor::W) > 50.0);
        assert!(estimate_performance_elo(92.0, 1400, 1.0) > 1600);
        assert!(
            compute_human_think_delay_ms(
                &mut ChessBoard::new(),
                &ai_bot_profiles()[3],
                600.0,
                580.0,
                0.5
            ) > 0
        );

        // reviewTools parity
        assert_eq!(format_pgn_eval(35), "0.35");
        assert_eq!(format_pgn_eval(19998), "#1");
        assert_eq!(format_pgn_eval(-19994), "-#3");

        let cpl_moves = vec![
            MoveAnalysis {
                san: "e4".into(),
                from: "e2".into(),
                to: "e4".into(),
                promotion: None,
                classification: MoveClassification::Best,
                eval_before: 20,
                eval_after: 20,
                move_accuracy: None,
                pv_san: None,
                best_move_san: None,
                best_move_from: None,
                best_move_to: None,
                commentary: None,
                coach_explanation: None,
                pending: None,
            },
            MoveAnalysis {
                san: "e5".into(),
                from: "e7".into(),
                to: "e5".into(),
                promotion: None,
                classification: MoveClassification::Inaccuracy,
                eval_before: 20,
                eval_after: 80,
                move_accuracy: None,
                pv_san: None,
                best_move_san: None,
                best_move_from: None,
                best_move_to: None,
                commentary: None,
                coach_explanation: None,
                pending: None,
            },
            MoveAnalysis {
                san: "Nf3".into(),
                from: "g1".into(),
                to: "f3".into(),
                promotion: None,
                classification: MoveClassification::Blunder,
                eval_before: 20,
                eval_after: -280,
                move_accuracy: None,
                pv_san: None,
                best_move_san: Some("d4".into()),
                best_move_from: None,
                best_move_to: None,
                commentary: None,
                coach_explanation: None,
                pending: None,
            },
            MoveAnalysis {
                san: "Nc6".into(),
                from: "b8".into(),
                to: "c6".into(),
                promotion: None,
                classification: MoveClassification::Good,
                eval_before: -280,
                eval_after: -270,
                move_accuracy: None,
                pv_san: None,
                best_move_san: None,
                best_move_from: None,
                best_move_to: None,
                commentary: None,
                coach_explanation: None,
                pending: None,
            },
        ];
        assert_eq!(compute_average_cpl(&cpl_moves, PieceColor::W), Some(150.0));
        assert_eq!(compute_average_cpl(&cpl_moves, PieceColor::B), Some(35.0));

        let game_item = GameHistoryItem {
            id: "test-game".into(),
            date: "2026-11-30".into(),
            variant: "standard".into(),
            player_color: PieceColor::W,
            opponent_name: "Rival".into(),
            opponent_elo: 1520,
            time_control: "Blitz 5+0".into(),
            result: "1-0".into(),
            reason: "checkmate".into(),
            moves_count: 4,
            pgn: "1. e4 e5 2. Nf3 Nc6".into(),
            start_fen: None,
            accuracy_white: None,
            accuracy_black: None,
            player_accuracy: None,
            blunders_count: None,
            analyzed_moves: Some(cpl_moves),
        };
        let annotated = build_annotated_pgn(&game_item, &AnnotatedPgnOptions::default());
        assert!(annotated.contains("$4") && annotated.contains("Best was d4."));

        // Opening traps must all replay cleanly
        for trap in opening_traps() {
            let mut tb = ChessBoard::new();
            for (i, san) in trap.line.iter().enumerate() {
                if i == trap.trap_ply {
                    assert_eq!(tb.turn(), trap.side);
                }
                tb.make_san_move(san)
                    .unwrap_or_else(|e| panic!("Trap {} failed on {san}: {e}", trap.name));
            }
        }
    }

    #[test]
    fn fen_editor_pgn_import_openings_online_and_search() {
        assert_eq!(format_time_control(Some("600+5")), "Rapid 10+5");
        assert_eq!(format_time_control(Some("-")), "Imported");
        let parsed = parse_pgn(
            "[White \"Alice\"]\n[Black \"Bob\"]\n[Result \"1-0\"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0",
        )
        .expect("valid pgn");
        assert_eq!(parsed.moves.len(), 7);
        assert_eq!(parsed.reason, "checkmate");

        let parsed_state = fen_to_grid_state(START_FEN);
        assert_eq!(grid_state_to_fen(&parsed_state), START_FEN);
        assert!(validate_edited_position(START_FEN).valid);
        let no_h1 = set_square_piece_in_grid(&parsed_state.grid, 7, 7, None);
        let mut s2 = parsed_state.clone();
        s2.castling = sanitize_castling_for_grid(&no_h1, s2.castling);
        assert!(!s2.castling.wk);
        let pawn_on_8 = set_square_piece_in_grid(
            &fen_to_grid_state("4k3/8/8/8/8/8/8/4K3 w - - 0 1").grid,
            0,
            0,
            Some(EditablePiece {
                piece_type: PieceType::P,
                color: PieceColor::W,
            }),
        );
        let mut s3 = fen_to_grid_state("4k3/8/8/8/8/8/8/4K3 w - - 0 1");
        s3.grid = pawn_on_8;
        assert!(!validate_edited_position(&grid_state_to_fen(&s3)).valid);

        let rook_odds = apply_odds_to_standard_fen(OddsType::Rook, PieceColor::W).unwrap();
        assert!(rook_odds.contains(" Kkq "));

        let italian = detect_opening(&["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"].map(String::from));
        assert_eq!(italian.unwrap().eco, "C50");
        assert!(!get_opening_continuations(&[]).is_empty());

        assert_eq!(
            normalize_position_query("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"),
            Some("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1".into())
        );
        assert_eq!(
            position_key(START_FEN),
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -"
        );

        let search_games = vec![GameHistoryItem {
            id: "g1".into(),
            date: "2026-11-30".into(),
            variant: "standard".into(),
            player_color: PieceColor::W,
            opponent_name: "Rival".into(),
            opponent_elo: 1500,
            time_control: "Blitz 5+0".into(),
            result: "1-0".into(),
            reason: "checkmate".into(),
            moves_count: 2,
            pgn: "1. e4 e5".into(),
            start_fen: None,
            accuracy_white: None,
            accuracy_black: None,
            player_accuracy: None,
            blunders_count: None,
            analyzed_moves: None,
        }];
        let hits = find_games_with_position(&search_games, START_FEN);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].ply, 0);

        let cat_hits = search_global_catalog(
            "chaturanga",
            &search_games,
            &[CustomVariantConfig {
                id: "cv1".into(),
                name: "Test 9x9".into(),
                tagline: "T".into(),
                description: "D".into(),
                board_width: 9,
                board_height: 9,
                grid: vec![],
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
                    promotion_piece: None,
                    win_conditions: WinConditions {
                        checkmate: true,
                        center_hill: false,
                        racing_kings: false,
                        bare_king: false,
                        three_check: false,
                        extinction: None,
                    },
                },
                custom_pieces_used: vec![PieceType::K],
                created_at: "2026-11-17".into(),
            }],
            "variant",
            10,
        );
        assert!(!cat_hits.is_empty());

        // Online Classic
        let tc = build_any_online_time_control(3.0, 2.0, false);
        assert_eq!(tc.tc_type, OnlineTimeControlType::Blitz);
        assert_eq!(get_elo_bucket_for_time_control(tc.tc_type), "blitzElo");
        assert_eq!(format_online_clock(0, true), "∞");
        assert_eq!(format_online_clock(9500, false), "0:09.5");
        assert_eq!(compute_online_elo_delta(1200, 1200, 1.0), 12);
        assert_eq!(
            sanitize_online_username("<script>alert(1)</script> GM", "GMPlayer"),
            "scriptalert1script GM"
        );

        let snap = OnlineMatchSnapshot {
            variant: "standard".into(),
            status: "active".into(),
            fen: START_FEN.into(),
            pgn: String::new(),
            moves_count: 0,
            turn: PieceColor::W,
            white_time_ms: 180_000,
            black_time_ms: 180_000,
            increment_seconds: 2,
            is_unlimited: false,
            last_move_at_ms: 1_000_000,
        };
        let tr = compute_classic_online_move(&snap, PieceColor::W, "e2", "e4", Some("q"), 1_001_000)
            .expect("legal e4 online move");
        assert_eq!(tr.last_move_san, "e4");
        assert_eq!(tr.white_time_ms, 182_000);
        let flagged = compute_live_clock_ms(
            &OnlineMatchSnapshot {
                moves_count: 1,
                turn: PieceColor::B,
                black_time_ms: 5000,
                last_move_at_ms: 2_000_000,
                ..snap
            },
            2_006_000,
        );
        assert_eq!(flagged.active_flagged, Some(PieceColor::B));

        // JSON EngineRequest hub + concurrency smoke test
        let req_json = r#"{"op":"search","position":{"fen":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"},"maxDepth":2,"timeLimitMs":100}"#;
        let out_json = run_engine_request_json(req_json, &mut FastRng::seed(1)).unwrap();
        assert!(out_json.contains("bestMove"));

        let hub = new_shared_hub();
        let handles: Vec<_> = (0..4)
            .map(|_| {
                let h = hub.clone();
                std::thread::spawn(move || {
                    let mut guard = h.write().unwrap();
                    let snap = guard.binary_snapshot();
                    assert_eq!(snap.bytes.len(), 72);
                })
            })
            .collect();
        for h in handles {
            h.join().unwrap();
        }
    }
}

use std::collections::HashSet;
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::rng::FastRng;
use crate::types::{PieceColor, Puzzle};

static LICHESS_PUZZLES_CACHE: OnceLock<Vec<Puzzle>> = OnceLock::new();
static FULL_PUZZLE_DB_CACHE: OnceLock<Vec<Puzzle>> = OnceLock::new();

fn curated_puzzles() -> Vec<Puzzle> {
    vec![
        Puzzle {
            id: "puz-01".into(),
            fen: "r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1".into(),
            moves: vec!["f3f7".into()],
            rating: 500,
            theme: "Scholar Mate · Mate in 1".into(),
            category: Some("Mate & Back Rank".into()),
            description: "Find the instant checkmate delivering the blow to the weak f7 square.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-16".into(),
            fen: "4r1k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1".into(),
            moves: vec!["e1e8".into()],
            rating: 550,
            theme: "Back Rank Capture Mate".into(),
            category: Some("Mate & Back Rank".into()),
            description: "Capture the defending rook on the back rank for immediate checkmate.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-02".into(),
            fen: "6k1/5ppp/8/8/8/8/4QPPP/6K1 w - - 0 1".into(),
            moves: vec!["e2e8".into()],
            rating: 600,
            theme: "Back Rank Mate in 1".into(),
            category: Some("Mate & Back Rank".into()),
            description: "The enemy king is trapped behind a wall of pawns.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-17".into(),
            fen: "1r4k1/5ppp/8/8/8/8/1q3PPP/6K1 b - - 0 1".into(),
            moves: vec!["b2b1".into()],
            rating: 660,
            theme: "Supported Back Rank Mate".into(),
            category: Some("Mate & Back Rank".into()),
            description: "Black to move — deliver checkmate along the exposed first rank.".into(),
            player_color: PieceColor::B,
        },
        Puzzle {
            id: "puz-03".into(),
            fen: "r1b1k2r/ppppqppp/2n5/4P3/1bP2Bn1/5N2/PP1NPPPP/R2QKB1R w KQkq - 4 7".into(),
            moves: vec!["a2a3".into()],
            rating: 750,
            theme: "Pawn Kick & Defense".into(),
            category: Some("Endgame & Defense".into()),
            description: "Put the question to the intrusive bishop and free your queenside.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-18".into(),
            fen: "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1".into(),
            moves: vec!["d5c7".into(), "e8d7".into(), "c7a8".into()],
            rating: 780,
            theme: "Royal Fork (King + Rook)".into(),
            category: Some("Forks & Outposts".into()),
            description: "Leap into c7 to check the enemy king and win the corner rook.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-04".into(),
            fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5".into(),
            moves: vec!["c2c3".into()],
            rating: 850,
            theme: "Center Control Prep".into(),
            category: Some("Endgame & Defense".into()),
            description: "Prepare the central break with d4 and secure an escape square.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-05".into(),
            fen: "r1b2rk1/ppp2ppp/2n5/3qp3/8/3P1N2/PPP1BPPP/R2QK2R w KQ - 0 10".into(),
            moves: vec!["e1g1".into()],
            rating: 900,
            theme: "King Safety · Castle".into(),
            category: Some("Endgame & Defense".into()),
            description: "Safeguard your king and connect your rooks.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-19".into(),
            fen: "5k2/8/8/8/4n3/8/Q3RPPP/6K1 b - - 0 1".into(),
            moves: vec!["e4c3".into(), "a2b1".into(), "c3e2".into()],
            rating: 940,
            theme: "Queen & Rook Knight Fork".into(),
            category: Some("Forks & Outposts".into()),
            description: "Find the knight jump attacking both major White pieces at once.".into(),
            player_color: PieceColor::B,
        },
        Puzzle {
            id: "puz-20".into(),
            fen: "4k3/8/4q3/8/8/8/R7/4K3 w - - 0 1".into(),
            moves: vec!["a2e2".into(), "e6e2".into(), "e1e2".into()],
            rating: 1020,
            theme: "Absolute File Pin".into(),
            category: Some("Pins & Skewers".into()),
            description: "Pin the exposed queen directly to her own king on the e-file.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-24".into(),
            fen: "3k4/8/2P5/3K4/8/8/8/8 w - - 0 1".into(),
            moves: vec!["d5d6".into(), "d8c8".into(), "c6c7".into(), "c8b7".into(), "d6d7".into()],
            rating: 1100,
            theme: "King & Pawn Technique".into(),
            category: Some("Endgame & Defense".into()),
            description: "Lead with your king to escort the passed c-pawn to promotion.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-06".into(),
            fen: "r1b1kb1r/pppp1ppp/5q2/4n3/3QP3/2N5/PPP2PPP/R1B1KB1R w KQkq - 1 7".into(),
            moves: vec!["c3d5".into(), "f6d6".into(), "c1f4".into()],
            rating: 1150,
            theme: "Knight Outpost Fork".into(),
            category: Some("Forks & Outposts".into()),
            description: "Centralize your knight with tempo against the exposed queen.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-21".into(),
            fen: "4r1k1/5ppp/8/b7/8/8/3Q1PPP/4K3 b - - 0 1".into(),
            moves: vec!["a5b4".into(), "e1d1".into(), "b4d2".into()],
            rating: 1200,
            theme: "Diagonal Absolute Pin".into(),
            category: Some("Pins & Skewers".into()),
            description: "Pin White's queen to her king along the a5-e1 diagonal.".into(),
            player_color: PieceColor::B,
        },
        Puzzle {
            id: "puz-07".into(),
            fen: "r2qk2r/ppp1bppp/2np1n2/4p3/2B1P1b1/2NP1N2/PPP2PPP/R1BQR1K1 w kq - 3 8".into(),
            moves: vec!["h2h3".into(), "g4h5".into(), "g2g4".into()],
            rating: 1250,
            theme: "Pin Breaking".into(),
            category: Some("Pins & Skewers".into()),
            description: "Break the pin on your f3 knight and seize the kingside initiative.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-25".into(),
            fen: "6k1/p4pp1/7p/3q4/1B6/8/5PPP/R5K1 b - - 0 1".into(),
            moves: vec!["d5d4".into(), "a1e1".into(), "d4b4".into()],
            rating: 1300,
            theme: "Queen Double Attack".into(),
            category: Some("Forks & Outposts".into()),
            description: "Centralize your queen to simultaneously threaten both the rook and bishop.".into(),
            player_color: PieceColor::B,
        },
        Puzzle {
            id: "puz-08".into(),
            fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPP3PP/2KR1B1R w - - 0 10".into(),
            moves: vec!["g2g4".into()],
            rating: 1350,
            theme: "Yugoslav Attack Storm".into(),
            category: Some("Sacrifices & Attack".into()),
            description: "Launch the kingside pawn storm in this Sicilian Dragon structure.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-26".into(),
            fen: "6k1/5pp1/4q2p/8/8/8/B1P5/6K1 w - - 0 1".into(),
            moves: vec!["a2b3".into(), "e6b3".into(), "c2b3".into()],
            rating: 1400,
            theme: "Supported Diagonal Pin".into(),
            category: Some("Pins & Skewers".into()),
            description: "Use your pawn-protected bishop to lock the enemy queen in place.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-22".into(),
            fen: "3r2k1/5ppp/8/8/8/2Q5/5PPP/3R2K1 w - - 0 1".into(),
            moves: vec!["c3c8".into(), "d8c8".into(), "d1d8".into()],
            rating: 1440,
            theme: "Back Rank Deflection".into(),
            category: Some("Sacrifices & Attack".into()),
            description: "Sacrifice the queen to deflect the sole defender of the back rank.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-09".into(),
            fen: "r1b2rk1/pp3ppp/2n1pn2/q1b5/2B5/P1N1PN2/1PQ2PPP/R1B1K2R w KQ - 1 11".into(),
            moves: vec!["a1b1".into()],
            rating: 1480,
            theme: "Tactical Trap Preparation".into(),
            category: Some("Pins & Skewers".into()),
            description: "Prepare b4 to trap or displace the black queen and bishop.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-28".into(),
            fen: "3r3k/1P4pp/8/8/8/8/5PPP/2R3K1 w - - 0 1".into(),
            moves: vec!["c1c8".into(), "d8c8".into(), "b7c8q".into()],
            rating: 1640,
            theme: "Passed Pawn Promotion Pin".into(),
            category: Some("Endgame & Defense".into()),
            description: "Use the rook pin to force a decisive capture-promotion.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-10".into(),
            fen: "r1b2rk1/2q1bppp/p2ppn2/1p2P3/3B1P2/2NB1Q2/PPP3PP/4RRK1 w - - 0 15".into(),
            moves: vec!["e5f6".into(), "e7f6".into(), "d4f6".into()],
            rating: 1680,
            theme: "Kingside Breakthrough".into(),
            category: Some("Sacrifices & Attack".into()),
            description: "Shatter the black king shield by removing the key defensive minor pieces.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-23".into(),
            fen: "6k1/5ppp/bq6/8/6n1/8/6PP/R6K b - - 0 1".into(),
            moves: vec![
                "g4f2".into(),
                "h1g1".into(),
                "f2h3".into(),
                "g1h1".into(),
                "b6g1".into(),
                "a1g1".into(),
                "h3f2".into(),
            ],
            rating: 1760,
            theme: "Philidor Smothered Mate".into(),
            category: Some("Mate & Back Rank".into()),
            description: "Execute the timeless smothered mate combination with queen sacrifice.".into(),
            player_color: PieceColor::B,
        },
        Puzzle {
            id: "puz-11".into(),
            fen: "r4rk1/1pp2ppp/p1np1q2/4p3/1b2P1b1/2NP1NP1/PPP1BP1P/R2Q1RK1 w - - 0 11".into(),
            moves: vec!["c3d5".into(), "f6d8".into(), "f3h4".into()],
            rating: 1820,
            theme: "Knight Relocation & Swap".into(),
            category: Some("Forks & Outposts".into()),
            description: "Occupy the dream outpost and neutralize black's active light-squared bishop.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-27".into(),
            fen: "6k1/5ppp/4r3/8/3n3q/8/5PPP/5RK1 b - - 0 1".into(),
            moves: vec!["d4e2".into(), "g1h1".into(), "h4h2".into(), "h1h2".into(), "e6h6".into()],
            rating: 1920,
            theme: "Anastasia's Mate".into(),
            category: Some("Sacrifices & Attack".into()),
            description: "Trap the king on the h-file with knight control and a queen sacrifice.".into(),
            player_color: PieceColor::B,
        },
        Puzzle {
            id: "puz-12".into(),
            fen: "2r2rk1/1b2qppp/pp2p3/n2pP3/P2P4/3B1N2/1P1Q1PPP/2R2RK1 w - - 4 19".into(),
            moves: vec!["d3h7".into(), "g8h7".into(), "f3g5".into()],
            rating: 1980,
            theme: "Greek Gift Sacrifice (Bxh7+)".into(),
            category: Some("Sacrifices & Attack".into()),
            description: "Unleash the classic bishop sacrifice against the castled king.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-29".into(),
            fen: "r2q1rk1/pp2bppp/2n1bn2/3p4/3P4/2NB1N2/PP1B1PPP/R2Q1RK1 w - - 0 12".into(),
            moves: vec!["f1e1".into(), "f8e8".into(), "a1c1".into()],
            rating: 2060,
            theme: "Central File Domination".into(),
            category: Some("Endgame & Defense".into()),
            description: "Seize the open e-file and reinforce your queenside before expanding.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-30".into(),
            fen: "5rk1/4Nppp/8/8/8/8/5PPP/4R1K1 w - - 0 1".into(),
            moves: vec!["e7f5".into(), "g7g6".into(), "f5h6".into()],
            rating: 2240,
            theme: "Knight Restriction".into(),
            category: Some("Forks & Outposts".into()),
            description: "Re-route the knight to bind the enemy kingside dark squares.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-13".into(),
            fen: "r1b2rk1/pp3ppp/8/3pb3/3Nn2q/1P2P3/PB2BPPP/2RQ1RK1 w - - 7 17".into(),
            moves: vec!["g2g3".into(), "e4g3".into(), "f2g3".into(), "e5g3".into()],
            rating: 2350,
            theme: "Defensive Fortification".into(),
            category: Some("Endgame & Defense".into()),
            description: "Navigate extreme tactical fireworks where opponent threatens mate.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-14".into(),
            fen: "r1bq1rk1/pp3ppp/2n1pn2/2pp4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 8".into(),
            moves: vec!["c4d5".into(), "e6d5".into(), "d4c5".into()],
            rating: 2480,
            theme: "Isolated Pawn Creation".into(),
            category: Some("Endgame & Defense".into()),
            description: "Surgically saddle the opponent with an isolated queen pawn.".into(),
            player_color: PieceColor::W,
        },
        Puzzle {
            id: "puz-15".into(),
            fen: "6k1/5p2/6p1/7p/3q4/1P4P1/2r2P1P/1Q2R1K1 w - - 0 35".into(),
            moves: vec!["e1e8".into(), "g8g7".into(), "b1c2".into()],
            rating: 2750,
            theme: "Back Rank Deflection Capture".into(),
            category: Some("Pins & Skewers".into()),
            description: "Deflect the king away to win the hanging rook.".into(),
            player_color: PieceColor::W,
        },
    ]
}

pub fn lichess_puzzle_bank() -> &'static [Puzzle] {
    LICHESS_PUZZLES_CACHE.get_or_init(|| {
        serde_json::from_str::<Vec<Puzzle>>(include_str!("puzzle_bank.json")).unwrap_or_default()
    })
}

pub fn puzzle_database() -> &'static [Puzzle] {
    FULL_PUZZLE_DB_CACHE.get_or_init(|| {
        let mut all = curated_puzzles();
        all.extend_from_slice(lichess_puzzle_bank());
        all
    })
}

pub fn normalize_puzzle_category(theme_hint: Option<&str>) -> &'static str {
    let Some(hint) = theme_hint else {
        return "All Themes";
    };
    let lower = hint.to_ascii_lowercase();
    if lower.contains("mate") || lower.contains("back rank") {
        return "Mate & Back Rank";
    }
    if lower.contains("fork") || lower.contains("outpost") || lower.contains("knight") {
        return "Forks & Outposts";
    }
    if lower.contains("pin") || lower.contains("skewer") {
        return "Pins & Skewers";
    }
    if lower.contains("sac") || lower.contains("attack") || lower.contains("greek") {
        return "Sacrifices & Attack";
    }
    if lower.contains("endgame")
        || lower.contains("defense")
        || lower.contains("pawn")
        || lower.contains("rook")
    {
        return "Endgame & Defense";
    }
    "All Themes"
}

pub fn matches_difficulty_band(rating: i32, band: &str) -> bool {
    match band {
        "beginner" => rating < 1000,
        "intermediate" => (1000..1600).contains(&rating),
        "advanced" => (1600..2200).contains(&rating),
        "master" => rating >= 2200,
        _ => true,
    }
}

pub fn get_puzzle_category_count(category: &str) -> usize {
    let db = puzzle_database();
    if category == "All Themes" {
        db.len()
    } else {
        db.iter()
            .filter(|p| p.category.as_deref() == Some(category))
            .count()
    }
}

pub fn get_filtered_puzzle(
    current_rating: i32,
    category: &str,
    difficulty_band: &str,
    solved_ids: &[String],
    exclude_id: Option<&str>,
    search_query: &str,
    rng: &mut FastRng,
) -> Option<Puzzle> {
    let db = puzzle_database();
    if db.is_empty() {
        return None;
    }
    let q = search_query.trim().to_ascii_lowercase();
    let solved_set: HashSet<&str> = solved_ids.iter().map(|s| s.as_str()).collect();

    let mut pool: Vec<&Puzzle> = db
        .iter()
        .filter(|p| {
            let cat_match =
                category == "All Themes" || p.category.as_deref() == Some(category);
            let diff_match = matches_difficulty_band(p.rating, difficulty_band);
            let query_match = q.is_empty()
                || p.theme.to_ascii_lowercase().contains(&q)
                || p.description.to_ascii_lowercase().contains(&q)
                || p.category
                    .as_deref()
                    .unwrap_or("")
                    .to_ascii_lowercase()
                    .contains(&q);
            cat_match && diff_match && query_match
        })
        .collect();

    if pool.is_empty() {
        pool = db.iter().collect();
    }

    let unsolved: Vec<&Puzzle> = pool
        .iter()
        .copied()
        .filter(|p| !solved_set.contains(p.id.as_str()) && exclude_id != Some(p.id.as_str()))
        .collect();
    let mut final_pool: Vec<&Puzzle> = if !unsolved.is_empty() {
        unsolved
    } else {
        let non_excluded: Vec<&Puzzle> = pool
            .iter()
            .copied()
            .filter(|p| exclude_id != Some(p.id.as_str()))
            .collect();
        if !non_excluded.is_empty() {
            non_excluded
        } else {
            pool
        }
    };

    final_pool.sort_by_key(|p| (p.rating - current_rating).abs());
    let top_len = final_pool.len().min(8);
    let pick = rng.gen_usize(top_len);
    Some(final_pool[pick].clone())
}

pub fn get_adaptive_puzzle(
    current_rating: i32,
    solved_ids: &[String],
    rng: &mut FastRng,
) -> Option<Puzzle> {
    get_filtered_puzzle(current_rating, "All Themes", "all", solved_ids, None, "", rng)
}

fn hash_date_key(date_key: &str) -> u32 {
    let mut h: u32 = 0;
    for b in date_key.bytes() {
        h = h.wrapping_mul(31).wrapping_add(b as u32);
    }
    h
}

pub fn get_local_daily_puzzle(date_key: &str) -> Option<Puzzle> {
    let db = puzzle_database();
    if db.is_empty() {
        return None;
    }
    let day_hash = hash_date_key(date_key) as usize;
    let target_pool: Vec<&Puzzle> = db
        .iter()
        .filter(|p| (1100..=2100).contains(&p.rating))
        .collect();
    let picked = if target_pool.is_empty() {
        &db[day_hash % db.len()]
    } else {
        target_pool[day_hash % target_pool.len()]
    };
    let mut out = picked.clone();
    out.theme = format!("Daily Challenge · {}", picked.theme);
    Some(out)
}

pub fn format_puzzle_theme_label(raw_theme: &str) -> String {
    let cleaned = raw_theme
        .strip_prefix("Daily Challenge · ")
        .unwrap_or(raw_theme)
        .trim();
    if cleaned.is_empty() {
        return "Daily Tactic".to_string();
    }
    match cleaned {
        "veryLong" => return "Deep Calculation Line".into(),
        "long" => return "Multi-Move Tactic".into(),
        "short" => return "Sharp Tactical Shot".into(),
        "oneMove" => return "Mate in One".into(),
        "backRankMate" => return "Back Rank Mate".into(),
        "smotheredMate" => return "Smothered Mate".into(),
        "arabianMate" => return "Arabian Mate".into(),
        "anastasiaMate" => return "Anastasia's Mate".into(),
        "discoveredAttack" => return "Discovered Attack".into(),
        "doubleCheck" => return "Double Check".into(),
        "deflection" => return "Deflection Tactic".into(),
        "attraction" => return "Decoy & Attraction".into(),
        "clearance" => return "Clearance Sacrifice".into(),
        "interference" => return "Interference Tactic".into(),
        "intermezzo" => return "In-Between Move".into(),
        "quietMove" => return "Quiet Winning Move".into(),
        "xRayAttack" => return "X-Ray Attack".into(),
        "zugzwang" => return "Zugzwang Endgame".into(),
        "hangingPiece" => return "Hanging Piece".into(),
        "trappedPiece" => return "Trapped Piece".into(),
        "exposedKing" => return "Exposed King Attack".into(),
        "kingsideAttack" => return "Kingside Attack".into(),
        "queensideAttack" => return "Queenside Attack".into(),
        "endgame" => return "Endgame Technique".into(),
        "middlegame" => return "Middlegame Tactic".into(),
        "crushing" => return "Crushing Advantage".into(),
        "advantage" => return "Winning Advantage".into(),
        "mateIn1" => return "Mate in 1".into(),
        "mateIn2" => return "Mate in 2".into(),
        "mateIn3" => return "Mate in 3".into(),
        "mateIn4" => return "Mate in 4".into(),
        "fork" => return "Knight / Double Fork".into(),
        "pin" => return "Tactical Pin".into(),
        "skewer" => return "Skewer Tactic".into(),
        "sacrifice" => return "Tactical Sacrifice".into(),
        "promotion" => return "Pawn Promotion".into(),
        _ => {}
    }
    if cleaned.contains(' ') {
        return cleaned.to_string();
    }
    let mut out = String::new();
    let chars: Vec<char> = cleaned.chars().collect();
    for (i, &c) in chars.iter().enumerate() {
        if i == 0 {
            out.push(c.to_ascii_uppercase());
            continue;
        }
        let prev = chars[i - 1];
        if (prev.is_ascii_lowercase() && c.is_ascii_uppercase())
            || (prev.is_ascii_alphabetic() && c.is_ascii_digit())
        {
            out.push(' ');
        }
        out.push(c);
    }
    out
}

pub fn get_puzzle_rush_sequence() -> Vec<Puzzle> {
    let mut list = puzzle_database().to_vec();
    list.sort_by_key(|p| p.rating);
    list
}

pub fn calculate_puzzle_rating_change(user_rating: i32, puzzle_rating: i32, success: bool) -> i32 {
    let expected = 1.0 / (1.0 + 10.0f64.powf((puzzle_rating - user_rating) as f64 / 400.0));
    let actual = if success { 1.0 } else { 0.0 };
    (32.0 * (actual - expected)).round() as i32
}

// ---- Daily Puzzle Streak ----

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyPuzzleStreakState {
    #[serde(default)]
    pub solved_dates: Vec<String>,
    #[serde(default)]
    pub daily_challenge_solved_dates: Vec<String>,
    #[serde(default)]
    pub best_streak: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStreakDay {
    pub date_key: String,
    pub label: String,
    pub is_today: bool,
    pub solved: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStreakSummary {
    pub current_streak: usize,
    pub best_streak: usize,
    pub solved_today: bool,
    pub daily_challenge_solved_today: bool,
    pub at_risk: bool,
    pub total_active_days: usize,
    pub last_7_days: Vec<DailyStreakDay>,
}

fn is_leap_year(y: i32) -> bool {
    (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0)
}

fn days_in_month(y: i32, m: i32) -> i32 {
    match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if is_leap_year(y) {
                29
            } else {
                28
            }
        }
        _ => 30,
    }
}

fn civil_to_days(y: i32, m: i32, d: i32) -> i32 {
    let mut total = 0i32;
    if y >= 1970 {
        for yr in 1970..y {
            total += if is_leap_year(yr) { 366 } else { 365 };
        }
    } else {
        for yr in y..1970 {
            total -= if is_leap_year(yr) { 366 } else { 365 };
        }
    }
    for mo in 1..m {
        total += days_in_month(y, mo);
    }
    total + (d - 1)
}

fn days_to_civil(mut days: i32) -> (i32, i32, i32) {
    let mut y = 1970i32;
    while days < 0 {
        y -= 1;
        days += if is_leap_year(y) { 366 } else { 365 };
    }
    loop {
        let dy = if is_leap_year(y) { 366 } else { 365 };
        if days < dy {
            break;
        }
        days -= dy;
        y += 1;
    }
    let mut m = 1i32;
    loop {
        let dm = days_in_month(y, m);
        if days < dm {
            break;
        }
        days -= dm;
        m += 1;
    }
    (y, m, days + 1)
}

fn parse_date_key(date_key: &str) -> (i32, i32, i32) {
    let parts: Vec<&str> = date_key.split('-').collect();
    let y = parts
        .first()
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(2026);
    let m = parts
        .get(1)
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(1)
        .clamp(1, 12);
    let d = parts
        .get(2)
        .and_then(|s| s.parse::<i32>().ok())
        .unwrap_or(1)
        .clamp(1, 31);
    (y, m, d)
}

pub fn shift_date_key(date_key: &str, delta_days: i32) -> String {
    let (y, m, d) = parse_date_key(date_key);
    let total = civil_to_days(y, m, d) + delta_days;
    let (ny, nm, nd) = days_to_civil(total);
    format!("{ny:04}-{nm:02}-{nd:02}")
}

fn weekday_short_2(date_key: &str) -> &'static str {
    // 1970-01-01 was Thursday (index 4 in Sun=0..Sat=6)
    let (y, m, d) = parse_date_key(date_key);
    let days = civil_to_days(y, m, d);
    let dow = (days + 4).rem_euclid(7);
    match dow {
        0 => "Su",
        1 => "Mo",
        2 => "Tu",
        3 => "We",
        4 => "Th",
        5 => "Fr",
        _ => "Sa",
    }
}

fn is_valid_date_key(s: &str) -> bool {
    let bytes = s.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit())
}

fn normalize_unique_dates(dates: &[String]) -> Vec<String> {
    let mut set = HashSet::new();
    let mut out = Vec::new();
    for d in dates {
        if is_valid_date_key(d) && set.insert(d.clone()) {
            out.push(d.clone());
        }
    }
    out.sort();
    out
}

fn compute_longest_run(sorted_unique_dates: &[String]) -> usize {
    if sorted_unique_dates.is_empty() {
        return 0;
    }
    let mut longest = 1usize;
    let mut run = 1usize;
    for i in 1..sorted_unique_dates.len() {
        if shift_date_key(&sorted_unique_dates[i - 1], 1) == sorted_unique_dates[i] {
            run += 1;
            longest = longest.max(run);
        } else {
            run = 1;
        }
    }
    longest
}

pub fn compute_daily_puzzle_streak(
    state: &DailyPuzzleStreakState,
    today_key: &str,
) -> DailyStreakSummary {
    let solved = normalize_unique_dates(&state.solved_dates);
    let daily = normalize_unique_dates(&state.daily_challenge_solved_dates);
    let solved_set: HashSet<&str> = solved.iter().map(|s| s.as_str()).collect();
    let daily_set: HashSet<&str> = daily.iter().map(|s| s.as_str()).collect();

    let solved_today = solved_set.contains(today_key);
    let daily_challenge_solved_today = daily_set.contains(today_key);
    let yesterday_key = shift_date_key(today_key, -1);

    let mut current_streak = 0usize;
    let mut cursor = if solved_today {
        Some(today_key.to_string())
    } else if solved_set.contains(yesterday_key.as_str()) {
        Some(yesterday_key)
    } else {
        None
    };

    while let Some(c) = cursor {
        if solved_set.contains(c.as_str()) {
            current_streak += 1;
            cursor = Some(shift_date_key(&c, -1));
        } else {
            cursor = None;
        }
    }

    let longest_run = compute_longest_run(&solved);
    let best_streak = state.best_streak.max(current_streak).max(longest_run);

    let mut last_7_days = Vec::with_capacity(7);
    for i in 0..7i32 {
        let offset = i - 6;
        let date_key = shift_date_key(today_key, offset);
        let is_today = offset == 0;
        let label = if is_today {
            "Today".to_string()
        } else {
            weekday_short_2(&date_key).to_string()
        };
        let is_solved = solved_set.contains(date_key.as_str());
        last_7_days.push(DailyStreakDay {
            date_key,
            label,
            is_today,
            solved: is_solved,
        });
    }

    DailyStreakSummary {
        current_streak,
        best_streak,
        solved_today,
        daily_challenge_solved_today,
        at_risk: current_streak > 0 && !solved_today,
        total_active_days: solved_set.len(),
        last_7_days,
    }
}

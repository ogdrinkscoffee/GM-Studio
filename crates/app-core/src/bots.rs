use serde::{Deserialize, Serialize};

use crate::types::{
    AdaptivePosture, BotCategory, BotPlayStyle, BotProfile, GameHistoryItem, PieceColor,
};

pub const MIN_AI_ELO: i32 = 100;
pub const MAX_AI_ELO: i32 = 3600;

pub fn ai_bot_profiles() -> Vec<BotProfile> {
    vec![
        BotProfile {
            id: "coach_mateo".to_string(),
            name: "Mateo · Tactician".to_string(),
            title: Some("Coach · Tactician".to_string()),
            accent_hex: Some("#F97316".to_string()),
            avatar: "MT".to_string(),
            elo: 1450,
            depth: 3,
            blunder_rate: 0.1,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: Some(true),
            adaptive_posture: Some(AdaptivePosture::Auto),
            category: Some(BotCategory::Special),
            play_style: Some(BotPlayStyle::Tactical),
            style_label: Some("Calculation & Tactics".to_string()),
            quote: Some("Calculate one forcing check deeper than feels comfortable—that is where brilliancies live.".to_string()),
            opening_preference: Some("Open 1.e4 lines, Sicilian Najdorf & Fried Liver pressure".to_string()),
            description: "Dynamic tactical trainer who spotlights candidate checks, sacrifices, and hidden deflections before the dust settles.".to_string(),
        },
        BotProfile {
            id: "coach_helena".to_string(),
            name: "Helena · Strategist".to_string(),
            title: Some("Coach · Strategist".to_string()),
            accent_hex: Some("#38BDF8".to_string()),
            avatar: "HL".to_string(),
            elo: 1450,
            depth: 3,
            blunder_rate: 0.1,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: Some(true),
            adaptive_posture: Some(AdaptivePosture::Auto),
            category: Some(BotCategory::Special),
            play_style: Some(BotPlayStyle::Positional),
            style_label: Some("Positional & Prophylaxis".to_string()),
            quote: Some("Ask what your opponent plans next move, stop it first, and their position collapses by itself.".to_string()),
            opening_preference: Some("Queen’s Gambit, Ruy Lopez & Carlsbad structures".to_string()),
            description: "Classical positional strategist who teaches how to improve your worst piece, restrain breaks, and squeeze dry structures.".to_string(),
        },
        BotProfile {
            id: "coach_kenji".to_string(),
            name: "Kenji · Opening Lab".to_string(),
            title: Some("Coach · Opening Specialist".to_string()),
            accent_hex: Some("#A855F7".to_string()),
            avatar: "KJ".to_string(),
            elo: 1450,
            depth: 3,
            blunder_rate: 0.1,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: Some(true),
            adaptive_posture: Some(AdaptivePosture::Auto),
            category: Some(BotCategory::Special),
            play_style: Some(BotPlayStyle::Aggressive),
            style_label: Some("Repertoire & Tempo".to_string()),
            quote: Some("You do not need thirty moves of theory—you need to understand why move seven points at move seventeen.".to_string()),
            opening_preference: Some("Catalan, Vienna Gambit & Nimzo-Indian move orders".to_string()),
            description: "Repertoire architect who trims wasted opening tempi, exposes early traps, and connects theory directly to middlegame plans.".to_string(),
        },
        BotProfile {
            id: "coach_soraya".to_string(),
            name: "Soraya · Endgame".to_string(),
            title: Some("Coach · Endgame Master".to_string()),
            accent_hex: Some("#EAB308".to_string()),
            avatar: "SR".to_string(),
            elo: 1450,
            depth: 3,
            blunder_rate: 0.1,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: Some(true),
            adaptive_posture: Some(AdaptivePosture::Auto),
            category: Some(BotCategory::Special),
            play_style: Some(BotPlayStyle::Endgame),
            style_label: Some("Conversion & Technique".to_string()),
            quote: Some("Once the queens leave the board, your king ceases to be a passenger and becomes your strongest striker.".to_string()),
            opening_preference: Some("Technical Exchange lines & endgame-bound simplifications".to_string()),
            description: "Clinical endgame specialist who turns half-points into wins through lucid king marches, Lucena bridges, and passed-pawn timing.".to_string(),
        },
        BotProfile {
            id: "coach_clara".to_string(),
            name: "Clara · Mentor".to_string(),
            title: Some("Coach · Practical Mentor".to_string()),
            accent_hex: Some("#C6F432".to_string()),
            avatar: "CL".to_string(),
            elo: 1450,
            depth: 3,
            blunder_rate: 0.1,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: Some(true),
            adaptive_posture: Some(AdaptivePosture::Auto),
            category: Some(BotCategory::Special),
            play_style: Some(BotPlayStyle::Balanced),
            style_label: Some("Habits & Confidence".to_string()),
            quote: Some("Strong chess is mostly good habits repeated calmly—especially when the position gets messy.".to_string()),
            opening_preference: Some("Solid classical systems & practical anti-trap setups".to_string()),
            description: "Encouraging club mentor focused on practical habits: 3-second blunder checks, clock calm, and turning tough positions around.".to_string(),
        },
        BotProfile {
            id: "bot_milo".to_string(),
            name: "Milo".to_string(),
            title: Some("Curious Pawn".to_string()),
            accent_hex: Some("#10b981".to_string()),
            avatar: "MI".to_string(),
            elo: 250,
            depth: 1,
            blunder_rate: 0.65,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Beginner),
            play_style: Some(BotPlayStyle::Balanced),
            style_label: Some("All-Round Novice".to_string()),
            quote: Some("Wait, can knights really jump over my own pawns?".to_string()),
            opening_preference: Some("Random pawn advances".to_string()),
            description: "Cheerful beginner who loves pushing pawns and often misses hanging pieces.".to_string(),
        },
        BotProfile {
            id: "bot_sunny".to_string(),
            name: "Sunny".to_string(),
            title: Some("Wild Sprinter".to_string()),
            accent_hex: Some("#fb923c".to_string()),
            avatar: "SN".to_string(),
            elo: 400,
            depth: 1,
            blunder_rate: 0.54,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Beginner),
            play_style: Some(BotPlayStyle::Chaotic),
            style_label: Some("Early Queen & Flank Raids".to_string()),
            quote: Some("Defense is boring—let us race straight at the king!".to_string()),
            opening_preference: Some("Early Queen sorties & wing pawns".to_string()),
            description: "Fearless beginner who launches early queen attacks and wild flank pushes.".to_string(),
        },
        BotProfile {
            id: "bot_bram".to_string(),
            name: "Bram".to_string(),
            title: Some("Cautious Builder".to_string()),
            accent_hex: Some("#60a5fa".to_string()),
            avatar: "BR".to_string(),
            elo: 400,
            depth: 1,
            blunder_rate: 0.52,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Beginner),
            play_style: Some(BotPlayStyle::Defensive),
            style_label: Some("Defensive Shell".to_string()),
            quote: Some("Keep the king tucked away and nothing can go wrong.".to_string()),
            opening_preference: Some("Compact pawn chains & early castling".to_string()),
            description: "Same 400 Elo as Sunny, but plays patiently behind solid pawn shields and early castling.".to_string(),
        },
        BotProfile {
            id: "bot_pip".to_string(),
            name: "Pip".to_string(),
            title: Some("Café Tactician".to_string()),
            accent_hex: Some("#38bdf8".to_string()),
            avatar: "PI".to_string(),
            elo: 550,
            depth: 1,
            blunder_rate: 0.42,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Beginner),
            play_style: Some(BotPlayStyle::Tactical),
            style_label: Some("Fork Hunter".to_string()),
            quote: Some("Espresso first, sneaky knight forks second.".to_string()),
            opening_preference: Some("Open center & quick knight hops".to_string()),
            description: "Casual street-café player who hunts checks and forks with occasional tactical slips.".to_string(),
        },
        BotProfile {
            id: "bot_aria".to_string(),
            name: "Aria".to_string(),
            title: Some("Scholastic Ace".to_string()),
            accent_hex: Some("#f59e0b".to_string()),
            avatar: "AR".to_string(),
            elo: 850,
            depth: 2,
            blunder_rate: 0.25,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Casual),
            play_style: Some(BotPlayStyle::Tactical),
            style_label: Some("Tactical Trickster".to_string()),
            quote: Some("Did you remember to guard your back rank?".to_string()),
            opening_preference: Some("Italian Game & Fried Liver ideas".to_string()),
            description: "Sharp club junior who spots simple forks, pins, and scholar traps.".to_string(),
        },
        BotProfile {
            id: "bot_felix".to_string(),
            name: "Felix".to_string(),
            title: Some("Gambit Spark".to_string()),
            accent_hex: Some("#f97316".to_string()),
            avatar: "FX".to_string(),
            elo: 850,
            depth: 2,
            blunder_rate: 0.27,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Casual),
            play_style: Some(BotPlayStyle::Aggressive),
            style_label: Some("All-Out Aggressor".to_string()),
            quote: Some("Who cares about one pawn when all my files are open?".to_string()),
            opening_preference: Some("Danish & King’s Gambit rushes".to_string()),
            description: "Same 850 Elo as Aria, but throws pawns forward relentlessly for open attacking lines.".to_string(),
        },
        BotProfile {
            id: "bot_claire".to_string(),
            name: "Claire".to_string(),
            title: Some("Quiet Wall".to_string()),
            accent_hex: Some("#94a3b8".to_string()),
            avatar: "CL".to_string(),
            elo: 1050,
            depth: 2,
            blunder_rate: 0.19,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Casual),
            play_style: Some(BotPlayStyle::Defensive),
            style_label: Some("Solid Fortress".to_string()),
            quote: Some("Take your time—try breaking through my dark-square wall.".to_string()),
            opening_preference: Some("London System & Caro-Kann".to_string()),
            description: "Calm defensive club regular who trades off threats and shuts down cheap attacks.".to_string(),
        },
        BotProfile {
            id: "bot_viktor".to_string(),
            name: "Viktor".to_string(),
            title: Some("Club Maestro".to_string()),
            accent_hex: Some("#f43f5e".to_string()),
            avatar: "VK".to_string(),
            elo: 1250,
            depth: 3,
            blunder_rate: 0.14,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Casual),
            play_style: Some(BotPlayStyle::Positional),
            style_label: Some("Positional Classical".to_string()),
            quote: Some("Control the center, develop every piece, then strike.".to_string()),
            opening_preference: Some("Ruy Lopez & Queen’s Gambit".to_string()),
            description: "Disciplined classical regular who fights for central squares and punishes loose pieces.".to_string(),
        },
        BotProfile {
            id: "bot_rocco".to_string(),
            name: "Rocco".to_string(),
            title: Some("Kingside Brawler".to_string()),
            accent_hex: Some("#ef4444".to_string()),
            avatar: "RC".to_string(),
            elo: 1250,
            depth: 3,
            blunder_rate: 0.14,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Casual),
            play_style: Some(BotPlayStyle::Aggressive),
            style_label: Some("Aggressive Attacker".to_string()),
            quote: Some("Castle kingside—I already have my rook-lift planned.".to_string()),
            opening_preference: Some("Sicilian Dragon & opposite-side storms".to_string()),
            description: "Same 1250 Elo as Viktor, tuned for pawn storms, aggressive checks, and sharp kingside pressure.".to_string(),
        },
        BotProfile {
            id: "bot_lyra".to_string(),
            name: "Lyra".to_string(),
            title: Some("Trap Weaver".to_string()),
            accent_hex: Some("#a855f7".to_string()),
            avatar: "LY".to_string(),
            elo: 1250,
            depth: 3,
            blunder_rate: 0.14,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Casual),
            play_style: Some(BotPlayStyle::Tactical),
            style_label: Some("Pin & Double-Attack".to_string()),
            quote: Some("Look twice before taking that seemingly free pawn.".to_string()),
            opening_preference: Some("Scotch Gambit & tactical traps".to_string()),
            description: "Same 1250 Elo as Viktor & Rocco, specializing in pins, skewers, and double attacks.".to_string(),
        },
        BotProfile {
            id: "bot_nadia".to_string(),
            name: "Nadia".to_string(),
            title: Some("Quiet Strategist".to_string()),
            accent_hex: Some("#14b8a6".to_string()),
            avatar: "ND".to_string(),
            elo: 1600,
            depth: 3,
            blunder_rate: 0.07,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Intermediate),
            play_style: Some(BotPlayStyle::Positional),
            style_label: Some("Outpost Strategist".to_string()),
            quote: Some("One weak square in your camp is all I need.".to_string()),
            opening_preference: Some("Catalan & Queen’s Indian setups".to_string()),
            description: "Patient positional specialist focused on knight outposts, minor-piece harmony, and clean structures.".to_string(),
        },
        BotProfile {
            id: "bot_dante".to_string(),
            name: "Dante".to_string(),
            title: Some("Tal Disciple".to_string()),
            accent_hex: Some("#ec4899".to_string()),
            avatar: "DN".to_string(),
            elo: 1600,
            depth: 3,
            blunder_rate: 0.08,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Intermediate),
            play_style: Some(BotPlayStyle::Chaotic),
            style_label: Some("Chaotic Tactician".to_string()),
            quote: Some("Every complication favors the player who loves chaos.".to_string()),
            opening_preference: Some("King’s Indian Attack & sharp gambits".to_string()),
            description: "Same 1600 Elo as Nadia, steering games into messy tactics, piece tension, and daring checks.".to_string(),
        },
        BotProfile {
            id: "bot_hugo".to_string(),
            name: "Hugo".to_string(),
            title: Some("Endgame Grinder".to_string()),
            accent_hex: Some("#eab308".to_string()),
            avatar: "HG".to_string(),
            elo: 1600,
            depth: 3,
            blunder_rate: 0.07,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Intermediate),
            play_style: Some(BotPlayStyle::Endgame),
            style_label: Some("Simplification & Endings".to_string()),
            quote: Some("Queens off the board—now the real chess begins.".to_string()),
            opening_preference: Some("Berlin & Exchange structures".to_string()),
            description: "Same 1600 Elo as Nadia & Dante, eagerly trading queens to grind technical endgames.".to_string(),
        },
        BotProfile {
            id: "bot_kael".to_string(),
            name: "Kael".to_string(),
            title: Some("Gambit Knight".to_string()),
            accent_hex: Some("#818cf8".to_string()),
            avatar: "KL".to_string(),
            elo: 1950,
            depth: 4,
            blunder_rate: 0.03,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Advanced),
            play_style: Some(BotPlayStyle::Aggressive),
            style_label: Some("Sacrificial Attacker".to_string()),
            quote: Some("Your king will never find shelter in the middlegame.".to_string()),
            opening_preference: Some("Sicilian Najdorf & Marshall attacks".to_string()),
            description: "Aggressive attacker hunting open files, kingside storms, and tactical sacrifices.".to_string(),
        },
        BotProfile {
            id: "bot_selene".to_string(),
            name: "Selene".to_string(),
            title: Some("Iron Fortress".to_string()),
            accent_hex: Some("#64748b".to_string()),
            avatar: "SL".to_string(),
            elo: 1950,
            depth: 4,
            blunder_rate: 0.03,
            time_limit_ms: None,
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Advanced),
            play_style: Some(BotPlayStyle::Defensive),
            style_label: Some("Prophylactic Defender".to_string()),
            quote: Some("Attack all you want. Every square in my camp is covered.".to_string()),
            opening_preference: Some("Petroff & Nimzo-Indian".to_string()),
            description: "Same 1950 Elo as Kael, neutralizing initiative with iron prophylaxis and accurate counter-pins.".to_string(),
        },
        BotProfile {
            id: "bot_arthur".to_string(),
            name: "Arthur".to_string(),
            title: Some("Classical Technician".to_string()),
            accent_hex: Some("#0ea5e9".to_string()),
            avatar: "AT".to_string(),
            elo: 2150,
            depth: 4,
            blunder_rate: 0.01,
            time_limit_ms: Some(320),
            quiescence_depth: None,
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Advanced),
            play_style: Some(BotPlayStyle::Endgame),
            style_label: Some("Minor-Piece Technique".to_string()),
            quote: Some("An extra tempo on move 12 decides the rook ending on move 45.".to_string()),
            opening_preference: Some("Queen’s Gambit Declined & Ruy Lopez".to_string()),
            description: "Clinical expert converting bishop-pair edges, passed pawns, and technical endings.".to_string(),
        },
        BotProfile {
            id: "bot_magnus".to_string(),
            name: "Magnus".to_string(),
            title: Some("Grandmaster Sovereign".to_string()),
            accent_hex: Some("#eab308".to_string()),
            avatar: "MG".to_string(),
            elo: 2350,
            depth: 5,
            blunder_rate: 0.0,
            time_limit_ms: Some(420),
            quiescence_depth: Some(4),
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Master),
            play_style: Some(BotPlayStyle::Positional),
            style_label: Some("Universal Squeeze".to_string()),
            quote: Some("Tiny positional edges compound into inevitable victory.".to_string()),
            opening_preference: Some("Flexible 1.d4 / 1.c4 universal theory".to_string()),
            description: "Master-level precision across balanced middlegames and relentless endgame squeezes.".to_string(),
        },
        BotProfile {
            id: "bot_tessa".to_string(),
            name: "Tessa".to_string(),
            title: Some("Tactical Tempest".to_string()),
            accent_hex: Some("#f43f5e".to_string()),
            avatar: "TS".to_string(),
            elo: 2350,
            depth: 5,
            blunder_rate: 0.0,
            time_limit_ms: Some(420),
            quiescence_depth: Some(4),
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Master),
            play_style: Some(BotPlayStyle::Tactical),
            style_label: Some("Forcing Calculation".to_string()),
            quote: Some("Every undefended piece is a tactical target.".to_string()),
            opening_preference: Some("Sharp Sicilian & Grünfeld lines".to_string()),
            description: "Same 2350 GM Elo as Magnus, wired for razor-sharp forcing variations and double attacks.".to_string(),
        },
        BotProfile {
            id: "bot_evelyn".to_string(),
            name: "Evelyn".to_string(),
            title: Some("Endgame Empress".to_string()),
            accent_hex: Some("#c084fc".to_string()),
            avatar: "EV".to_string(),
            elo: 2750,
            depth: 5,
            blunder_rate: 0.0,
            time_limit_ms: Some(560),
            quiescence_depth: Some(4),
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Master),
            play_style: Some(BotPlayStyle::Endgame),
            style_label: Some("Clinical Conversion".to_string()),
            quote: Some("Survive the opening and you will still have to solve move 60.".to_string()),
            opening_preference: Some("Solid classical & Berlin endings".to_string()),
            description: "Super-GM calculation that simplifies cleanly and squeezes microscopic endgame edges.".to_string(),
        },
        BotProfile {
            id: "bot_aegis".to_string(),
            name: "Aegis".to_string(),
            title: Some("Apex Neural Core".to_string()),
            accent_hex: Some("#22d3ee".to_string()),
            avatar: "AG".to_string(),
            elo: 3600,
            depth: 7,
            blunder_rate: 0.0,
            time_limit_ms: Some(750),
            quiescence_depth: Some(4),
            is_custom: None,
            is_adaptive: None,
            adaptive_posture: None,
            category: Some(BotCategory::Master),
            play_style: Some(BotPlayStyle::Tactical),
            style_label: Some("Maximum Engine".to_string()),
            quote: Some("Calculation depth optimal. Searching all forcing continuations.".to_string()),
            opening_preference: Some("Full engine preparation".to_string()),
            description: "Maximum local engine strength using iterative deepening & full quiescence.".to_string(),
        },
    ]
}

pub fn create_custom_bot_profile(requested_elo: i32) -> BotProfile {
    let elo = requested_elo.clamp(MIN_AI_ELO, MAX_AI_ELO);
    let (depth, blunder_rate, tier_label, time_limit_ms, quiescence_depth) = if elo < 250 {
        (1, 0.78, "Beginner", None, 3)
    } else if elo < 500 {
        (1, 0.52, "Novice", None, 3)
    } else if elo < 850 {
        (2, 0.34, "Casual", None, 3)
    } else if elo < 1200 {
        (2, 0.20, "Club", None, 3)
    } else if elo < 1600 {
        (3, 0.10, "Intermediate", None, 3)
    } else if elo < 2000 {
        (4, 0.04, "Expert", None, 3)
    } else if elo < 2500 {
        (4, 0.0, "Master", Some(350), 3)
    } else if elo < 3100 {
        (5, 0.0, "Grandmaster", Some(520), 4)
    } else {
        (7, 0.0, "Apex Core", Some(750), 4)
    };

    let description = if elo >= 3200 {
        "Peak local engine using iterative deepening up to depth 7 and extended quiescence search.".to_string()
    } else if elo <= 300 {
        "Entry-level trainer calibrated to simulate 100–300 Elo tactical oversights.".to_string()
    } else {
        format!("Calibrated {elo} Elo opponent balancing search depth {depth} and natural precision.")
    };

    BotProfile {
        id: "custom_elo".to_string(),
        name: format!("Custom · {tier_label}"),
        title: Some("Custom Challenger".to_string()),
        accent_hex: Some("#10b981".to_string()),
        avatar: "AI".to_string(),
        elo,
        depth,
        blunder_rate,
        time_limit_ms,
        quiescence_depth: Some(quiescence_depth),
        is_custom: Some(true),
        is_adaptive: None,
        adaptive_posture: None,
        category: Some(BotCategory::Special),
        play_style: Some(BotPlayStyle::Balanced),
        style_label: Some("Calibrated Balanced".to_string()),
        quote: Some(format!("Dialed to {elo} Elo — ready whenever you are.")),
        opening_preference: None,
        description,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdaptiveBotContext {
    pub player_rapid_elo: i32,
    #[serde(default)]
    pub recent_games: Vec<GameHistoryItem>,
    #[serde(default)]
    pub posture: Option<AdaptivePosture>,
    #[serde(default)]
    pub coach_id: Option<String>,
    #[serde(default)]
    pub in_game_eval_cp: Option<i32>,
    #[serde(default)]
    pub player_color: Option<PieceColor>,
    #[serde(default)]
    pub recent_player_move_accuracies: Option<Vec<f64>>,
    #[serde(default)]
    pub player_blunders_in_game: Option<usize>,
    #[serde(default)]
    pub moves_played: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdaptiveTelemetry {
    pub recent_win_rate: Option<i32>,
    pub recent_accuracy: Option<f64>,
    pub blunders_per_game: Option<f64>,
    pub streak_label: String,
    pub in_game_edge_cp: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdaptiveBotResolution {
    pub bot: BotProfile,
    pub effective_elo: i32,
    pub blunder_rate: f64,
    pub posture: AdaptivePosture,
    pub form_score: i32,
    pub tier_label: String,
    pub accent_hex: String,
    pub reason_summary: String,
    pub telemetry: AdaptiveTelemetry,
}

pub fn resolve_adaptive_bot(ctx: &AdaptiveBotContext) -> AdaptiveBotResolution {
    let posture = ctx.posture.unwrap_or(AdaptivePosture::Auto);
    let profiles = ai_bot_profiles();
    let requested_coach = match ctx.coach_id.as_deref() {
        Some("bot_adaptive_coach") | Some("") | None => "coach_mateo",
        Some(other) => other,
    };
    let base_template = profiles
        .iter()
        .find(|b| b.id == requested_coach)
        .or_else(|| profiles.iter().find(|b| b.is_adaptive == Some(true)))
        .cloned()
        .unwrap_or_else(|| profiles[0].clone());

    let raw_rapid = if ctx.player_rapid_elo == 0 {
        1400
    } else {
        ctx.player_rapid_elo
    };
    let base_elo = raw_rapid.clamp(400, 2600);
    let sample = &ctx.recent_games[..ctx.recent_games.len().min(6)];

    let mut recent_win_rate: Option<i32> = None;
    let mut recent_accuracy: Option<f64> = None;
    let mut blunders_per_game: Option<f64> = None;
    let mut streak_delta = 0i32;
    let mut streak_label = "Even form".to_string();
    let mut elo_shift = 0i32;
    let mut form_score = 0i32;

    if !sample.is_empty() {
        let mut wins = 0usize;
        let mut losses = 0usize;
        for g in sample {
            let won = (g.player_color == PieceColor::W && g.result == "1-0")
                || (g.player_color == PieceColor::B && g.result == "0-1");
            let drew = g.result == "1/2-1/2";
            if won {
                wins += 1;
            } else if !drew {
                losses += 1;
            }
        }
        let wr = ((wins as f64 / sample.len() as f64) * 100.0).round() as i32;
        recent_win_rate = Some(wr);

        for g in sample {
            let won = (g.player_color == PieceColor::W && g.result == "1-0")
                || (g.player_color == PieceColor::B && g.result == "0-1");
            if g.result == "1/2-1/2" {
                break;
            }
            if streak_delta == 0 {
                streak_delta = if won { 1 } else { -1 };
            } else if (streak_delta > 0 && won) || (streak_delta < 0 && !won) {
                streak_delta += if won { 1 } else { -1 };
            } else {
                break;
            }
        }

        if streak_delta >= 2 {
            streak_label = format!("{streak_delta}W streak");
            elo_shift += (streak_delta * 45).min(160);
            form_score += (streak_delta * 10).min(30);
        } else if streak_delta <= -2 {
            streak_label = format!("{}L slump", streak_delta.abs());
            elo_shift -= (streak_delta.abs() * 55).min(190);
            form_score -= (streak_delta.abs() * 12).min(35);
        } else if wins > losses {
            streak_label = "Positive form".to_string();
        } else if losses > wins {
            streak_label = "Recovering form".to_string();
        }

        if wr >= 70 {
            elo_shift += 120;
            form_score += 22;
        } else if wr <= 30 {
            elo_shift -= 150;
            form_score -= 25;
        }

        let acc_vals: Vec<f64> = sample.iter().filter_map(|g| g.player_accuracy).collect();
        if !acc_vals.is_empty() {
            let mean =
                ((acc_vals.iter().sum::<f64>() / acc_vals.len() as f64) * 10.0).round() / 10.0;
            recent_accuracy = Some(mean);
            if mean >= 88.0 {
                elo_shift += 130;
                form_score += 20;
            } else if mean >= 80.0 {
                elo_shift += 45;
                form_score += 8;
            } else if mean <= 68.0 {
                elo_shift -= 160;
                form_score -= 24;
            } else if mean <= 74.0 {
                elo_shift -= 75;
                form_score -= 12;
            }
        }

        let bpg = ((sample
            .iter()
            .map(|g| g.blunders_count.unwrap_or(0) as f64)
            .sum::<f64>()
            / sample.len() as f64)
            * 10.0)
            .round()
            / 10.0;
        blunders_per_game = Some(bpg);
        if bpg >= 2.2 {
            elo_shift -= 130;
            form_score -= 18;
        } else if bpg <= 0.4 {
            elo_shift += 80;
            form_score += 12;
        }
    }

    let mut in_game_edge_cp: Option<i32> = None;
    let mut reasons: Vec<String> = Vec::new();

    if let Some(eval_cp) = ctx.in_game_eval_cp {
        if ctx.moves_played.unwrap_or(0) >= 2 {
            let color = ctx.player_color.unwrap_or(PieceColor::W);
            let edge = if color == PieceColor::W {
                eval_cp
            } else {
                -eval_cp
            };
            in_game_edge_cp = Some(edge);
            if edge <= -280 {
                elo_shift -= 210;
                form_score -= 30;
                reasons.push("easing pressure while you fight back from a deficit".to_string());
            } else if edge <= -130 {
                elo_shift -= 105;
                form_score -= 14;
                reasons.push("giving constructive breathing room after recent slips".to_string());
            } else if edge >= 220 {
                elo_shift += 220;
                form_score += 28;
                reasons.push("sharpening defenses because you hold a strong advantage".to_string());
            } else if edge >= 90 {
                elo_shift += 95;
                form_score += 12;
            }
        }
    }

    if let Some(live_accs) = &ctx.recent_player_move_accuracies {
        if live_accs.len() >= 2 {
            let live_acc = live_accs.iter().sum::<f64>() / live_accs.len() as f64;
            if live_acc >= 91.0 {
                elo_shift += 125;
                form_score += 16;
                if reasons.is_empty() {
                    reasons.push(format!("matching your crisp {}% live accuracy", live_acc.round() as i32));
                }
            } else if live_acc <= 64.0 {
                elo_shift -= 145;
                form_score -= 18;
                if reasons.is_empty() {
                    reasons.push("softening tactical traps after inaccurate moves".to_string());
                }
            }
        }
    }

    if ctx.player_blunders_in_game.unwrap_or(0) >= 2 {
        elo_shift -= 120;
        form_score -= 15;
    }

    match posture {
        AdaptivePosture::Easy => {
            elo_shift -= 280;
            form_score -= 30;
        }
        AdaptivePosture::Hard => {
            elo_shift += 300;
            form_score += 32;
        }
        AdaptivePosture::Auto => {}
    }

    let raw_effective = base_elo + elo_shift.clamp(-550, 620);
    let effective_elo = (((raw_effective as f64) / 10.0).round() as i32 * 10).clamp(350, 2950);
    let clamped_form = form_score.clamp(-100, 100);

    let (depth, mut blunder_rate, time_limit_ms, play_style): (u8, f64, Option<u64>, BotPlayStyle) =
        if effective_elo < 650 {
            (1, 0.42, None, BotPlayStyle::Balanced)
        } else if effective_elo < 1050 {
            (2, 0.24, None, BotPlayStyle::Positional)
        } else if effective_elo < 1450 {
            (3, 0.14, None, BotPlayStyle::Positional)
        } else if effective_elo < 1850 {
            (3, 0.06, None, BotPlayStyle::Tactical)
        } else if effective_elo < 2300 {
            (4, 0.02, Some(300), BotPlayStyle::Tactical)
        } else {
            (5, 0.0, Some(460), BotPlayStyle::Tactical)
        };

    match posture {
        AdaptivePosture::Easy => {
            blunder_rate = (blunder_rate + 0.14_f64).clamp(0.12_f64, 0.58_f64);
        }
        AdaptivePosture::Hard => {
            blunder_rate = (blunder_rate * 0.35_f64).clamp(0.0_f64, 0.06_f64);
        }
        AdaptivePosture::Auto => {}
    }

    let mut play_style = play_style;
    if let Some(preferred) = base_template.play_style {
        if preferred != BotPlayStyle::Adaptive && effective_elo >= 650 {
            play_style = preferred;
        }
    }

    let coach_short_name = base_template
        .name
        .split(' ')
        .next()
        .unwrap_or("Coach");

    let (tier_label, accent_hex) = if posture == AdaptivePosture::Easy || clamped_form <= -20 {
        ("Gentle · Easing Up".to_string(), "#38bdf8".to_string())
    } else if posture == AdaptivePosture::Hard || clamped_form >= 28 {
        (
            if effective_elo >= 2000 {
                "Grandmaster Pressure".to_string()
            } else {
                "Sharp · High Pressure".to_string()
            },
            "#f43f5e".to_string(),
        )
    } else {
        (
            "Matched Sparring".to_string(),
            base_template
                .accent_hex
                .clone()
                .unwrap_or_else(|| "#C6F432".to_string()),
        )
    };

    let history_clause = if let Some(acc) = recent_accuracy {
        format!("recent {acc}% accuracy")
    } else if let Some(wr) = recent_win_rate {
        format!("{wr}% recent win rate")
    } else {
        format!("your {base_elo} Rapid rating")
    };

    let reason_summary = match posture {
        AdaptivePosture::Easy => format!(
            "Supportive {coach_short_name} posture calibrated to {effective_elo} Elo — plays forgiving lines and gives tactical counterplay."
        ),
        AdaptivePosture::Hard => format!(
            "Full-pressure {coach_short_name} test calibrated to {effective_elo} Elo — punishes inaccuracies and tests endgame conversion."
        ),
        AdaptivePosture::Auto => {
            if let Some(first_reason) = reasons.first() {
                format!(
                    "Auto-tuned to {effective_elo} Elo ({}), {first_reason}.",
                    tier_label.to_ascii_lowercase()
                )
            } else {
                format!(
                    "Calibrated to {effective_elo} Elo from {history_clause} ({}).",
                    streak_label.to_ascii_lowercase()
                )
            }
        }
    };

    let mut bot = base_template;
    bot.elo = effective_elo;
    bot.depth = depth;
    bot.blunder_rate = blunder_rate;
    bot.time_limit_ms = time_limit_ms;
    bot.accent_hex = Some(accent_hex.clone());
    bot.play_style = Some(play_style);
    bot.is_adaptive = Some(true);
    bot.adaptive_posture = Some(posture);
    bot.style_label = Some(tier_label.clone());
    bot.description = reason_summary.clone();

    AdaptiveBotResolution {
        bot,
        effective_elo,
        blunder_rate,
        posture,
        form_score: clamped_form,
        tier_label,
        accent_hex,
        reason_summary,
        telemetry: AdaptiveTelemetry {
            recent_win_rate,
            recent_accuracy,
            blunders_per_game,
            streak_label,
            in_game_edge_cp,
        },
    }
}

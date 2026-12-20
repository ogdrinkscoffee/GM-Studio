use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::chess::ChessBoard;
use crate::custom_variant::default_custom_presets;
use crate::puzzles::DailyStreakSummary;
use crate::types::{
    CustomVariantConfig, GameHistoryItem, MoveAnalysis, MoveClassification, PieceColor, VariantId,
};
use crate::variants::{chess_variants, get_variant_display_name};

// ---- Openings & ECO ----

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OpeningInfo {
    pub eco: String,
    pub name: String,
}

struct OpeningEntry {
    moves: &'static [&'static str],
    eco: &'static str,
    name: &'static str,
}

const OPENING_BOOK: &[OpeningEntry] = &[
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d4"],
        eco: "C54",
        name: "Italian Game: Greco Attack",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"],
        eco: "C50",
        name: "Italian Game: Giuoco Piano",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5"],
        eco: "C57",
        name: "Italian Game: Fried Liver Attack",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"],
        eco: "C55",
        name: "Italian Game: Two Knights Defense",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bc4"],
        eco: "C50",
        name: "Italian Game",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O"],
        eco: "C78",
        name: "Ruy Lopez: Morphy Defense",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"],
        eco: "C70",
        name: "Ruy Lopez: Morphy Defense",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6"],
        eco: "C65",
        name: "Ruy Lopez: Berlin Defense",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "Bb5"],
        eco: "C60",
        name: "Ruy Lopez",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4"],
        eco: "C45",
        name: "Scotch Game",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nc6", "d4"],
        eco: "C44",
        name: "Scotch Game",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "Nf6"],
        eco: "C42",
        name: "Petrov Defense",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nf3", "d6"],
        eco: "C41",
        name: "Philidor Defense",
    },
    OpeningEntry {
        moves: &["e4", "e5", "f4", "exf4"],
        eco: "C33",
        name: "King's Gambit Accepted",
    },
    OpeningEntry {
        moves: &["e4", "e5", "f4"],
        eco: "C30",
        name: "King's Gambit",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Nc3", "Nf6"],
        eco: "C25",
        name: "Vienna Game",
    },
    OpeningEntry {
        moves: &["e4", "e5", "Bc4"],
        eco: "C23",
        name: "Bishop's Opening",
    },
    OpeningEntry {
        moves: &["e4", "e5"],
        eco: "C20",
        name: "King's Pawn Game",
    },
    OpeningEntry {
        moves: &["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6"],
        eco: "B90",
        name: "Sicilian Defense: Najdorf",
    },
    OpeningEntry {
        moves: &["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6"],
        eco: "B70",
        name: "Sicilian Defense: Dragon",
    },
    OpeningEntry {
        moves: &["e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4"],
        eco: "B32",
        name: "Sicilian Defense: Open",
    },
    OpeningEntry {
        moves: &["e4", "c5", "Nf3", "e6", "d4", "cxd4", "Nxd4"],
        eco: "B40",
        name: "Sicilian Defense: Taimanov / Kan",
    },
    OpeningEntry {
        moves: &["e4", "c5", "c3"],
        eco: "B22",
        name: "Sicilian Defense: Alapin",
    },
    OpeningEntry {
        moves: &["e4", "c5", "Nc3"],
        eco: "B23",
        name: "Sicilian Defense: Closed",
    },
    OpeningEntry {
        moves: &["e4", "c5"],
        eco: "B20",
        name: "Sicilian Defense",
    },
    OpeningEntry {
        moves: &["e4", "e6", "d4", "d5", "Nc3"],
        eco: "C11",
        name: "French Defense: Classical",
    },
    OpeningEntry {
        moves: &["e4", "e6", "d4", "d5", "e5"],
        eco: "C02",
        name: "French Defense: Advance",
    },
    OpeningEntry {
        moves: &["e4", "e6", "d4", "d5"],
        eco: "C00",
        name: "French Defense",
    },
    OpeningEntry {
        moves: &["e4", "e6"],
        eco: "C00",
        name: "French Defense",
    },
    OpeningEntry {
        moves: &["e4", "c6", "d4", "d5", "Nc3"],
        eco: "B15",
        name: "Caro-Kann Defense",
    },
    OpeningEntry {
        moves: &["e4", "c6", "d4", "d5", "e5"],
        eco: "B12",
        name: "Caro-Kann Defense: Advance",
    },
    OpeningEntry {
        moves: &["e4", "c6"],
        eco: "B10",
        name: "Caro-Kann Defense",
    },
    OpeningEntry {
        moves: &["e4", "d5", "exd5", "Qxd5"],
        eco: "B01",
        name: "Scandinavian Defense",
    },
    OpeningEntry {
        moves: &["e4", "d5"],
        eco: "B01",
        name: "Scandinavian Defense",
    },
    OpeningEntry {
        moves: &["e4", "d6", "d4", "Nf6", "Nc3", "g6"],
        eco: "B07",
        name: "Pirc Defense",
    },
    OpeningEntry {
        moves: &["e4", "Nf6"],
        eco: "B02",
        name: "Alekhine's Defense",
    },
    OpeningEntry {
        moves: &["e4", "g6"],
        eco: "B06",
        name: "Modern Defense",
    },
    OpeningEntry {
        moves: &["d4", "d5", "c4", "e6", "Nc3", "Nf6"],
        eco: "D37",
        name: "Queen's Gambit Declined",
    },
    OpeningEntry {
        moves: &["d4", "d5", "c4", "c6"],
        eco: "D10",
        name: "Slav Defense",
    },
    OpeningEntry {
        moves: &["d4", "d5", "c4", "dxc4"],
        eco: "D20",
        name: "Queen's Gambit Accepted",
    },
    OpeningEntry {
        moves: &["d4", "d5", "c4"],
        eco: "D06",
        name: "Queen's Gambit",
    },
    OpeningEntry {
        moves: &["d4", "d5", "Bf4"],
        eco: "D02",
        name: "London System",
    },
    OpeningEntry {
        moves: &["d4", "d5"],
        eco: "D00",
        name: "Queen's Pawn Game",
    },
    OpeningEntry {
        moves: &["d4", "Nf6", "c4", "g6", "Nc3", "Bg7"],
        eco: "E60",
        name: "King's Indian Defense",
    },
    OpeningEntry {
        moves: &["d4", "Nf6", "c4", "g6", "Nc3", "d5"],
        eco: "D80",
        name: "Grünfeld Defense",
    },
    OpeningEntry {
        moves: &["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"],
        eco: "E20",
        name: "Nimzo-Indian Defense",
    },
    OpeningEntry {
        moves: &["d4", "Nf6", "c4", "e6", "Nf3", "b6"],
        eco: "E12",
        name: "Queen's Indian Defense",
    },
    OpeningEntry {
        moves: &["d4", "Nf6", "c4", "c5"],
        eco: "A56",
        name: "Benoni Defense",
    },
    OpeningEntry {
        moves: &["d4", "Nf6", "Bf4"],
        eco: "A45",
        name: "London System (Indian)",
    },
    OpeningEntry {
        moves: &["d4", "Nf6"],
        eco: "A45",
        name: "Indian Defense",
    },
    OpeningEntry {
        moves: &["d4", "f5"],
        eco: "A80",
        name: "Dutch Defense",
    },
    OpeningEntry {
        moves: &["c4", "e5"],
        eco: "A20",
        name: "English Opening: Reversed Sicilian",
    },
    OpeningEntry {
        moves: &["c4", "Nf6"],
        eco: "A15",
        name: "English Opening",
    },
    OpeningEntry {
        moves: &["c4"],
        eco: "A10",
        name: "English Opening",
    },
    OpeningEntry {
        moves: &["Nf3", "d5", "c4"],
        eco: "A09",
        name: "Réti Opening",
    },
    OpeningEntry {
        moves: &["Nf3", "d5"],
        eco: "A06",
        name: "Réti / Zukertort Opening",
    },
    OpeningEntry {
        moves: &["Nf3"],
        eco: "A04",
        name: "Zukertort Opening",
    },
    OpeningEntry {
        moves: &["f4"],
        eco: "A02",
        name: "Bird's Opening",
    },
    OpeningEntry {
        moves: &["b3"],
        eco: "A01",
        name: "Nimzowitsch-Larsen Attack",
    },
];

pub fn detect_opening(san_moves: &[String]) -> Option<OpeningInfo> {
    if san_moves.is_empty() {
        return None;
    }
    let mut sorted: Vec<&OpeningEntry> = OPENING_BOOK.iter().collect();
    sorted.sort_by_key(|b| std::cmp::Reverse(b.moves.len()));
    for entry in sorted {
        if san_moves.len() < entry.moves.len() {
            continue;
        }
        if entry
            .moves
            .iter()
            .zip(san_moves.iter())
            .all(|(a, b)| a == b)
        {
            return Some(OpeningInfo {
                eco: entry.eco.to_string(),
                name: entry.name.to_string(),
            });
        }
    }
    None
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpeningContinuation {
    pub san: String,
    pub eco: String,
    pub opening_name: String,
    pub white_pct: u32,
    pub draw_pct: u32,
    pub black_pct: u32,
    pub sample_games: u64,
}

fn compute_theory_stats(san: &str, depth: usize, rank_idx: usize) -> (u32, u32, u32, u64) {
    if depth == 0 {
        match san {
            "e4" => return (38, 30, 32, 482_400),
            "d4" => return (39, 33, 28, 394_100),
            "c4" => return (37, 34, 29, 112_500),
            "Nf3" => return (38, 35, 27, 96_300),
            "f4" => return (34, 28, 38, 18_400),
            "b3" => return (36, 29, 35, 14_200),
            _ => {}
        }
    }
    let hash: usize = san
        .bytes()
        .enumerate()
        .map(|(i, b)| (b as usize) * (i + 3))
        .sum();
    let w = (31 + ((hash + depth * 5) % 12)) as u32;
    let d = (27 + ((hash + rank_idx * 3) % 11)) as u32;
    let b = 100u32.saturating_sub(w + d).max(15);
    let base_games = ((240_000.0 / 2.1f64.powf(depth as f64 + rank_idx as f64 * 0.45)).round()
        as u64)
        .max(1800);
    (w, d, b, base_games)
}

pub fn get_opening_continuations(san_moves: &[String]) -> Vec<OpeningContinuation> {
    let depth = san_moves.len();
    let mut order: Vec<String> = Vec::new();
    let mut by_next: HashMap<String, Vec<&OpeningEntry>> = HashMap::new();

    for entry in OPENING_BOOK {
        if entry.moves.len() <= depth {
            continue;
        }
        if !entry
            .moves
            .iter()
            .take(depth)
            .zip(san_moves.iter())
            .all(|(a, b)| a == b)
        {
            continue;
        }
        let next_san = entry.moves[depth].to_string();
        if !by_next.contains_key(&next_san) {
            order.push(next_san.clone());
        }
        by_next.entry(next_san).or_default().push(entry);
    }

    let mut results = Vec::new();
    for (idx, san) in order.into_iter().enumerate() {
        let Some(entries) = by_next.get(&san) else {
            continue;
        };
        let Some(primary) = entries.iter().min_by_key(|e| e.moves.len()) else {
            continue;
        };
        let (w, d, b, games) = compute_theory_stats(&san, depth, idx);
        results.push(OpeningContinuation {
            san,
            eco: primary.eco.to_string(),
            opening_name: primary.name.to_string(),
            white_pct: w,
            draw_pct: d,
            black_pct: b,
            sample_games: games + (entries.len() as u64) * 420,
        });
    }

    results.sort_by_key(|c| std::cmp::Reverse(c.sample_games));
    results
}

// ---- Opening Repertoire & Opening Traps ----

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepertoireLine {
    pub id: String,
    pub name: String,
    pub eco: String,
    pub side: PieceColor,
    pub moves: Vec<String>,
    pub summary: String,
    pub ideas: Vec<String>,
}

pub fn opening_repertoire() -> Vec<RepertoireLine> {
    let s = |list: &[&str]| -> Vec<String> { list.iter().map(|x| (*x).to_string()).collect() };
    vec![
        RepertoireLine {
            id: "italian-pianissimo".into(),
            name: "Italian Game: Giuoco Pianissimo".into(),
            eco: "C50".into(),
            side: PieceColor::W,
            moves: s(&["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "O-O", "O-O", "Re1", "a6", "Bb3", "Ba7"]),
            summary: "A slow, solid Italian: build with c3 and d3, castle, then manoeuvre before breaking with d4.".into(),
            ideas: s(&["c3 prepares a later d4 and gives the bishop a b3 retreat", "Re1 supports e4 and the Nbd2–f1–g3 manoeuvre"]),
        },
        RepertoireLine {
            id: "ruy-lopez-closed".into(),
            name: "Ruy Lopez: Closed".into(),
            eco: "C84".into(),
            side: PieceColor::W,
            moves: s(&["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O", "h3"]),
            summary: "Pressure on e5 through the c6 knight, then a slow central build-up with c3 and h3.".into(),
            ideas: s(&["Bb5 pins down the e5 defender", "h3 stops …Bg4 before White plays d4"]),
        },
        RepertoireLine {
            id: "qgd-classical".into(),
            name: "Queen's Gambit Declined".into(),
            eco: "D63".into(),
            side: PieceColor::W,
            moves: s(&["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O", "Nf3", "Nbd7", "Rc1", "c6", "Bd3"]),
            summary: "Classical queen-side pressure: pin the f6 knight and aim the rook at the c-file.".into(),
            ideas: s(&["Bg5 pins the knight that defends d5", "Rc1 prepares play on the half-open c-file after cxd5"]),
        },
        RepertoireLine {
            id: "london-system".into(),
            name: "London System".into(),
            eco: "D02".into(),
            side: PieceColor::W,
            moves: s(&["d4", "d5", "Bf4", "Nf6", "e3", "e6", "Nf3", "c5", "c3", "Nc6", "Nbd2", "Bd6", "Bg3", "O-O", "Bd3"]),
            summary: "A system setup: bishop out to f4 before e3, then the pyramid c3–d4–e3.".into(),
            ideas: s(&["Develop the dark-squared bishop before locking it in with e3", "Bg3 keeps the bishop when Black offers …Bd6"]),
        },
        RepertoireLine {
            id: "scotch-game".into(),
            name: "Scotch Game: Mieses".into(),
            eco: "C45".into(),
            side: PieceColor::W,
            moves: s(&["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4", "Nf6", "Nxc6", "bxc6", "e5", "Qe7", "Qe2", "Nd5", "c4"]),
            summary: "Open the centre at once with d4, then gain space with e5 and c4.".into(),
            ideas: s(&["Nxc6 doubles Black’s pawns", "e5 and c4 kick the knight and grab space"]),
        },
        RepertoireLine {
            id: "english-reversed-dragon".into(),
            name: "English Opening: Reversed Dragon".into(),
            eco: "A29".into(),
            side: PieceColor::W,
            moves: s(&["c4", "e5", "Nc3", "Nf6", "g3", "d5", "cxd5", "Nxd5", "Bg2", "Nb6", "Nf3", "Nc6", "O-O", "Be7"]),
            summary: "A Sicilian Dragon with an extra tempo: fianchetto and pressure down the long diagonal.".into(),
            ideas: s(&["The g2 bishop eyes b7 and the queen-side", "cxd5 trades a wing pawn for Black’s centre pawn"]),
        },
        RepertoireLine {
            id: "sicilian-najdorf".into(),
            name: "Sicilian Defense: Najdorf".into(),
            eco: "B90".into(),
            side: PieceColor::B,
            moves: s(&["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Be3", "e5", "Nb3", "Be6", "f3", "Be7"]),
            summary: "The sharpest Sicilian: …a6 keeps pieces off b5, then …e5 grabs central space.".into(),
            ideas: s(&["…a6 prepares …e5 and …b5", "…Be6 contests d5, the key square of the structure"]),
        },
        RepertoireLine {
            id: "caro-kann-classical".into(),
            name: "Caro-Kann: Classical".into(),
            eco: "B19".into(),
            side: PieceColor::B,
            moves: s(&["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6", "h4", "h6", "Nf3", "Nd7", "h5", "Bh7", "Bd3", "Bxd3", "Qxd3"]),
            summary: "Solid and sound: develop the light-squared bishop outside the pawn chain before …e6.".into(),
            ideas: s(&["…Bf5 gets the \"bad\" bishop out early", "…h6 gives the bishop a safe retreat on h7"]),
        },
        RepertoireLine {
            id: "french-advance".into(),
            name: "French Defense: Advance".into(),
            eco: "C02".into(),
            side: PieceColor::B,
            moves: s(&["e4", "e6", "d4", "d5", "e5", "c5", "c3", "Nc6", "Nf3", "Qb6", "a3", "c4", "Nbd2", "Na5"]),
            summary: "Attack White’s pawn chain at its base with …c5, …Nc6 and …Qb6.".into(),
            ideas: s(&["Pressure on d4 is the whole plan", "…c4 and …Na5 clamp the queen-side and eye b3"]),
        },
        RepertoireLine {
            id: "kings-indian-classical".into(),
            name: "King's Indian Defense: Classical".into(),
            eco: "E97".into(),
            side: PieceColor::B,
            moves: s(&["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5", "O-O", "Nc6", "d5", "Ne7"]),
            summary: "Let White take the centre, then strike with …e5 and attack on the king-side.".into(),
            ideas: s(&["…e5 challenges the big centre", "After d5, …Ne7 heads for the …f5 king-side push"]),
        },
        RepertoireLine {
            id: "slav-main".into(),
            name: "Slav Defense: Main Line".into(),
            eco: "D17".into(),
            side: PieceColor::B,
            moves: s(&["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4", "Bf5", "e3", "e6", "Bxc4", "Bb4", "O-O", "O-O"]),
            summary: "Support d5 with a pawn, take on c4, and develop the light-squared bishop before …e6.".into(),
            ideas: s(&["…c6 keeps the c8 bishop’s diagonal open", "…Bb4 pins and pressures e4"]),
        },
        RepertoireLine {
            id: "scandinavian-main".into(),
            name: "Scandinavian Defense: Main Line".into(),
            eco: "B01".into(),
            side: PieceColor::B,
            moves: s(&["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5", "d4", "Nf6", "Nf3", "c6", "Bc4", "Bf5", "Bd2", "e6"]),
            summary: "Challenge e4 immediately; the queen settles on a5 and Black builds a Caro-like setup.".into(),
            ideas: s(&["…Qa5 avoids losing time and pins along the a5–e1 diagonal", "…c6 gives the queen a retreat and supports d5"]),
        },
    ]
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpeningTrap {
    pub id: String,
    pub name: String,
    pub eco: String,
    pub side: PieceColor,
    pub line: Vec<String>,
    pub trap_ply: usize,
    pub idea: String,
    pub payoff: String,
    pub tags: Vec<String>,
}

pub fn opening_traps() -> Vec<OpeningTrap> {
    let s = |list: &[&str]| -> Vec<String> { list.iter().map(|x| (*x).to_string()).collect() };
    vec![
        OpeningTrap {
            id: "scholars_mate".into(),
            name: "Scholar's Mate".into(),
            eco: "C20".into(),
            side: PieceColor::W,
            line: s(&["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"]),
            trap_ply: 6,
            idea: "Queen and bishop both hit f7, the weakest square in Black’s camp.".into(),
            payoff: "Qxf7 is checkmate — the king has no flight square and f7 cannot be defended in time.".into(),
            tags: s(&["Mate", "Beginner", "f7"]),
        },
        OpeningTrap {
            id: "legal_mate".into(),
            name: "Légal's Mate".into(),
            eco: "C41".into(),
            side: PieceColor::W,
            line: s(&["e4", "e5", "Nf3", "d6", "Bc4", "Bg4", "Nc3", "g6", "Nxe5", "Bxd1", "Bxf7+", "Ke7", "Nd5#"]),
            trap_ply: 8,
            idea: "The pinned knight on f3 is bait: the queen “hangs”, but the mate comes first.".into(),
            payoff: "After ...Bxd1, Bxf7+ Ke7 Nd5 is a model mate with two knights and a bishop.".into(),
            tags: s(&["Mate", "Sacrifice", "Pins"]),
        },
        OpeningTrap {
            id: "fried_liver".into(),
            name: "Fried Liver Attack".into(),
            eco: "C57".into(),
            side: PieceColor::W,
            line: s(&["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Nxd5", "Nxf7"]),
            trap_ply: 10,
            idea: "Two knights converge on f7 while Black’s king is still stuck in the centre.".into(),
            payoff: "Nxf7! Kxf7 Qf3+ wins the knight back with a raging attack on the exposed king.".into(),
            tags: s(&["Sacrifice", "Attack", "f7"]),
        },
        OpeningTrap {
            id: "blackburne_shilling".into(),
            name: "Blackburne Shilling Gambit".into(),
            eco: "C50".into(),
            side: PieceColor::B,
            line: s(&["e4", "e5", "Nf3", "Nc6", "Bc4", "Nd4", "Nxe5", "Qg5"]),
            trap_ply: 7,
            idea: "The ...Nd4 fork bait invites Nxe5, when ...Qg5 hits both g2 and the knight.".into(),
            payoff: "Nxf7 Qxg2 wins a rook, and Rf1 Qxe4+ leaves Black a healthy pawn up with the attack.".into(),
            tags: s(&["Gambit", "Fork", "Trap"]),
        },
        OpeningTrap {
            id: "englund_trap".into(),
            name: "Englund Gambit Trap".into(),
            eco: "A40".into(),
            side: PieceColor::B,
            line: s(&["d4", "e5", "dxe5", "Nc6", "Nf3", "Qe7", "Bf4", "Qb4+", "Bd2", "Qxb2", "Bc3", "Bb4", "Qd2", "Bxc3", "Qxc3", "Qc1#"]),
            trap_ply: 9,
            idea: "The queen raids b2 behind a check, calmly collecting a poisoned pawn.".into(),
            payoff: "After Bc3 Bb4! the white queen is overloaded and ...Qc1 is back-rank mate.".into(),
            tags: s(&["Mate", "Gambit", "Queen raid"]),
        },
        OpeningTrap {
            id: "lasker_trap".into(),
            name: "Lasker Trap".into(),
            eco: "D08".into(),
            side: PieceColor::B,
            line: s(&["d4", "d5", "c4", "e5", "dxe5", "d4", "e3", "Bb4+", "Bd2", "dxe3", "Bxb4", "exf2+", "Ke2", "fxg1=N+"]),
            trap_ply: 9,
            idea: "In the Albin Countergambit the pawn on d4 is a time bomb, not a weakness.".into(),
            payoff: "The pawn promotes with check — and it promotes to a knight, forking king and queen.".into(),
            tags: s(&["Promotion", "Gambit", "Advanced"]),
        },
        OpeningTrap {
            id: "fishing_pole".into(),
            name: "Fishing Pole Trap".into(),
            eco: "C65".into(),
            side: PieceColor::B,
            line: s(&["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Ng4", "h3", "h5", "hxg4", "hxg4", "Ne1", "Qh4"]),
            trap_ply: 13,
            idea: "With the h-file open and the f3 knight pinned, every defender is suddenly late.".into(),
            payoff: "...Qh4 threatens mate on h2; f3 g3 Qh1# is unstoppable once the rook joins.".into(),
            tags: s(&["Mate", "h-file", "Advanced"]),
        },
        OpeningTrap {
            id: "stafford_gambit".into(),
            name: "Stafford Gambit".into(),
            eco: "C42".into(),
            side: PieceColor::B,
            line: s(&["e4", "e5", "Nf3", "Nf6", "Nxe5", "Nc6", "Nxc6", "dxc6", "d3", "Bc5", "Be2", "h5"]),
            trap_ply: 11,
            idea: "Black concedes a pawn for rapid development and a kingside pawn storm.".into(),
            payoff: "...h5 followed by ...h4 and ...Ng4 gives Black a fierce attack on the uncastled king.".into(),
            tags: s(&["Gambit", "Attack", "Petrov"]),
        },
    ]
}

// ---- Endgame Drills ----

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DrillGoal {
    Mate,
    Promote,
    Draw,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndgameDrill {
    pub id: String,
    pub name: String,
    pub difficulty: String,
    pub side: PieceColor,
    pub fen: String,
    pub goal: DrillGoal,
    pub par: Option<usize>,
    pub survive_moves: Option<usize>,
    pub summary: String,
    pub tips: Vec<String>,
}

pub fn endgame_drills() -> Vec<EndgameDrill> {
    vec![
        EndgameDrill {
            id: "kq-vs-k".into(),
            name: "Queen Mate".into(),
            difficulty: "Basic".into(),
            side: PieceColor::W,
            fen: "8/8/8/8/3k4/8/8/4K2Q w - - 0 1".into(),
            goal: DrillGoal::Mate,
            par: Some(10),
            survive_moves: None,
            summary: "Checkmate the lone king with king and queen.".into(),
            tips: vec![
                "Use the queen a knight’s move away to shrink the king’s box".into(),
                "Bring your king up before mating — and watch for stalemate".into(),
            ],
        },
        EndgameDrill {
            id: "kr-vs-k".into(),
            name: "Rook Mate".into(),
            difficulty: "Basic".into(),
            side: PieceColor::W,
            fen: "8/8/8/4k3/8/8/8/R3K3 w - - 0 1".into(),
            goal: DrillGoal::Mate,
            par: Some(16),
            survive_moves: None,
            summary: "Checkmate with king and rook using the box method.".into(),
            tips: vec![
                "Cut the king off along a rank or file with the rook".into(),
                "Use your king to take opposition, then check from the side".into(),
            ],
        },
        EndgameDrill {
            id: "two-rooks".into(),
            name: "Two-Rook Ladder".into(),
            difficulty: "Basic".into(),
            side: PieceColor::W,
            fen: "8/8/3k4/8/8/8/8/R3K2R w - - 0 1".into(),
            goal: DrillGoal::Mate,
            par: Some(7),
            survive_moves: None,
            summary: "Roll the king to the edge with the two rooks taking turns.".into(),
            tips: vec![
                "One rook cuts off a rank, the other checks on the next".into(),
                "If the king attacks a rook, swing it to the far side".into(),
            ],
        },
        EndgameDrill {
            id: "kp-key-squares".into(),
            name: "King in Front of the Pawn".into(),
            difficulty: "Basic".into(),
            side: PieceColor::W,
            fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1".into(),
            goal: DrillGoal::Promote,
            par: Some(6),
            survive_moves: None,
            summary: "Your king on the 6th in front of its pawn always wins. Escort it home.".into(),
            tips: vec![
                "Step the king aside to gain the opposition".into(),
                "Don’t push the pawn to e7 with check if it lets Black stalemate".into(),
            ],
        },
        EndgameDrill {
            id: "square-of-the-pawn".into(),
            name: "Square of the Pawn".into(),
            difficulty: "Intermediate".into(),
            side: PieceColor::W,
            fen: "7k/8/8/8/1p6/8/8/5K2 w - - 0 1".into(),
            goal: DrillGoal::Draw,
            par: None,
            survive_moves: Some(8),
            summary: "Catch the runaway pawn before it queens.".into(),
            tips: vec![
                "Draw the square from the pawn to its queening rank — your king must step inside it".into(),
                "Head diagonally: it covers distance on both files and ranks".into(),
            ],
        },
        EndgameDrill {
            id: "opposition-defence".into(),
            name: "Hold with Opposition".into(),
            difficulty: "Intermediate".into(),
            side: PieceColor::B,
            fen: "4k3/8/8/4P3/4K3/8/8/8 b - - 0 1".into(),
            goal: DrillGoal::Draw,
            par: None,
            survive_moves: Some(15),
            summary: "Defend king and pawn vs king: keep the opposition and the draw is yours.".into(),
            tips: vec![
                "Stay directly in front of the pawn".into(),
                "When the kings face off, the side NOT to move holds the opposition".into(),
            ],
        },
        EndgameDrill {
            id: "lucena".into(),
            name: "Lucena Position".into(),
            difficulty: "Advanced".into(),
            side: PieceColor::W,
            fen: "1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1".into(),
            goal: DrillGoal::Promote,
            par: Some(10),
            survive_moves: None,
            summary: "The most important winning rook endgame: build a bridge and queen the pawn.".into(),
            tips: vec![
                "Cut the black king off with Rd1+ first".into(),
                "Lift the rook to the 4th rank so it can block checks — \"building a bridge\"".into(),
            ],
        },
        EndgameDrill {
            id: "philidor".into(),
            name: "Philidor Defence".into(),
            difficulty: "Advanced".into(),
            side: PieceColor::B,
            fen: "4k3/8/r7/4PK2/8/8/8/1R6 b - - 0 1".into(),
            goal: DrillGoal::Draw,
            par: None,
            survive_moves: Some(20),
            summary: "The fundamental rook-endgame draw: guard your 3rd rank, then check from behind.".into(),
            tips: vec![
                "Keep your rook on the 6th rank so the white king can’t advance".into(),
                "Once the pawn reaches e6, drop the rook back and check from behind".into(),
            ],
        },
    ]
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DrillOutcome {
    pub status: String,
    pub reason: String,
}

fn count_queens(board: &ChessBoard, color: PieceColor) -> usize {
    board
        .board()
        .iter()
        .flatten()
        .filter(|sq| sq.piece_type == crate::types::PieceType::Q && sq.color == color)
        .count()
}

pub fn evaluate_drill(
    drill: &EndgameDrill,
    board: &mut ChessBoard,
    user_moves_made: usize,
    promoted_by: Option<PieceColor>,
) -> Option<DrillOutcome> {
    let me = drill.side;
    let them = me.opposite();

    if board.is_checkmate() {
        let loser = board.turn();
        if loser == them {
            return Some(DrillOutcome {
                status: "success".into(),
                reason: if drill.goal == DrillGoal::Draw {
                    "You even found a checkmate!".into()
                } else {
                    "Checkmate!".into()
                },
            });
        }
        return Some(DrillOutcome {
            status: "failed".into(),
            reason: "You were checkmated.".into(),
        });
    }

    if drill.goal == DrillGoal::Promote && promoted_by == Some(me) {
        return Some(DrillOutcome {
            status: "success".into(),
            reason: "Pawn promoted — winning technique complete.".into(),
        });
    }

    if drill.goal == DrillGoal::Draw {
        if board.is_draw() || board.is_stalemate() {
            return Some(DrillOutcome {
                status: "success".into(),
                reason: "Draw secured.".into(),
            });
        }
        if board.turn() == them {
            if let Ok(orig) = ChessBoard::from_fen_unchecked(&drill.fen) {
                if count_queens(board, them) > count_queens(&orig, them) {
                    return Some(DrillOutcome {
                        status: "failed".into(),
                        reason: "The pawn queened.".into(),
                    });
                }
            }
        }
        if let Some(survive) = drill.survive_moves {
            if user_moves_made >= survive {
                return Some(DrillOutcome {
                    status: "success".into(),
                    reason: format!("Held for {survive} moves — the draw is safe."),
                });
            }
        }
        return None;
    }

    if board.is_stalemate() {
        return Some(DrillOutcome {
            status: "failed".into(),
            reason: "Stalemate — the win slipped away.".into(),
        });
    }
    if board.is_insufficient_material() {
        return Some(DrillOutcome {
            status: "failed".into(),
            reason: "Not enough material left to win.".into(),
        });
    }
    if board.is_draw() {
        return Some(DrillOutcome {
            status: "failed".into(),
            reason: "The game was drawn.".into(),
        });
    }
    None
}

pub fn stars_for_drill(drill: &EndgameDrill, user_moves_made: usize, hints_used: usize) -> usize {
    let mut stars = 3usize;
    if let Some(par) = drill.par {
        if (user_moves_made as f64) > (par as f64) * 1.5 {
            stars = 1;
        } else if user_moves_made > par {
            stars = 2;
        }
    }
    stars.saturating_sub(hints_used).max(1)
}

// ---- Achievements ----

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementInput {
    pub rapid_elo: i32,
    pub puzzle_elo: i32,
    pub puzzles_solved: usize,
    pub current_streak: usize,
    pub played_games: Vec<GameHistoryItem>,
    pub imported_games_count: usize,
    pub opening_perfect_drills: HashMap<String, usize>,
    pub drill_completions: HashMap<String, usize>,
    pub drill_best_stars: HashMap<String, usize>,
    pub daily_streak: DailyStreakSummary,
    #[serde(default)]
    pub unlock_dates: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchievementResult {
    pub id: String,
    pub name: String,
    pub description: String,
    pub icon: String,
    pub category: String,
    pub current: usize,
    pub target: usize,
    pub unlocked: bool,
    pub unlocked_on: Option<String>,
}

fn game_is_win(g: &GameHistoryItem) -> bool {
    (g.result == "1-0" && g.player_color == PieceColor::W)
        || (g.result == "0-1" && g.player_color == PieceColor::B)
}

fn game_player_moves(g: &GameHistoryItem) -> Vec<&MoveAnalysis> {
    g.analyzed_moves
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .enumerate()
        .filter(|(i, _)| {
            let color = if i % 2 == 0 {
                PieceColor::W
            } else {
                PieceColor::B
            };
            color == g.player_color
        })
        .map(|(_, m)| m)
        .collect()
}

pub fn evaluate_achievements(input: &AchievementInput) -> Vec<AchievementResult> {
    let rep_mastered = opening_repertoire()
        .iter()
        .filter(|l| input.opening_perfect_drills.get(&l.id).copied().unwrap_or(0) >= 3)
        .count();
    let drills = endgame_drills();
    let drill_completed_count = drills
        .iter()
        .filter(|d| input.drill_completions.get(&d.id).copied().unwrap_or(0) > 0)
        .count();
    let drill_3star_count = drills
        .iter()
        .filter(|d| input.drill_best_stars.get(&d.id).copied().unwrap_or(0) >= 3)
        .count();
    let variant_set: HashSet<&str> = input
        .played_games
        .iter()
        .map(|g| g.variant.as_str())
        .collect();

    let defs: Vec<(&str, &str, &str, &str, &str, usize, usize)> = vec![
        (
            "first-win",
            "First Blood",
            "Win a game",
            "🏆",
            "Games",
            usize::from(input.played_games.iter().any(game_is_win)),
            1,
        ),
        (
            "checkmate-artist",
            "Checkmate Artist",
            "Win a game by checkmate",
            "♚",
            "Games",
            usize::from(
                input
                    .played_games
                    .iter()
                    .any(|g| game_is_win(g) && g.reason == "checkmate"),
            ),
            1,
        ),
        (
            "hot-streak",
            "Hot Streak",
            "Win 3 games in a row",
            "🔥",
            "Games",
            input.current_streak.min(3),
            3,
        ),
        (
            "giant-slayer",
            "Giant Slayer",
            "Beat an opponent rated 200+ above you",
            "🗡️",
            "Games",
            usize::from(
                input
                    .played_games
                    .iter()
                    .any(|g| game_is_win(g) && g.opponent_elo >= input.rapid_elo + 200),
            ),
            1,
        ),
        (
            "brilliant",
            "Brilliant!",
            "Play a brilliant move",
            "💎",
            "Games",
            usize::from(input.played_games.iter().any(|g| {
                game_player_moves(g)
                    .iter()
                    .any(|m| m.classification == MoveClassification::Brilliant)
            })),
            1,
        ),
        (
            "sharpshooter",
            "Sharpshooter",
            "Finish a game with 90%+ accuracy",
            "🎯",
            "Games",
            usize::from(
                input
                    .played_games
                    .iter()
                    .any(|g| g.player_accuracy.unwrap_or(0.0) >= 90.0),
            ),
            1,
        ),
        (
            "clean-sheet",
            "Clean Sheet",
            "Win a 20+ move game without a single blunder",
            "🧼",
            "Games",
            usize::from(input.played_games.iter().any(|g| {
                let pm = game_player_moves(g);
                game_is_win(g)
                    && g.moves_count >= 40
                    && !pm.is_empty()
                    && !pm
                        .iter()
                        .any(|m| m.classification == MoveClassification::Blunder)
            })),
            1,
        ),
        (
            "explorer",
            "Explorer",
            "Play 3 different variants",
            "🧭",
            "Games",
            variant_set.len().min(3),
            3,
        ),
        (
            "marathon",
            "Marathon",
            "Play a game lasting 40+ moves",
            "⏳",
            "Games",
            usize::from(input.played_games.iter().any(|g| g.moves_count >= 80)),
            1,
        ),
        (
            "student",
            "Student of the Game",
            "Import a game for review",
            "📥",
            "Games",
            input.imported_games_count.min(1),
            1,
        ),
        (
            "puzzle-50",
            "Puzzle Solver",
            "Solve 50 puzzles",
            "🧩",
            "Puzzles",
            input.puzzles_solved.min(50),
            50,
        ),
        (
            "puzzle-250",
            "Puzzle Master",
            "Solve 250 puzzles",
            "🧠",
            "Puzzles",
            input.puzzles_solved.min(250),
            250,
        ),
        (
            "puzzle-1800",
            "Tactician",
            "Reach an 1800 puzzle rating",
            "⚡",
            "Puzzles",
            (input.puzzle_elo.max(0) as usize).min(1800),
            1800,
        ),
        (
            "daily-streak-3",
            "Daily Habit",
            "Solve at least 1 puzzle for 3 consecutive days",
            "🔥",
            "Puzzles",
            input.daily_streak.best_streak.min(3),
            3,
        ),
        (
            "daily-streak-7",
            "Week of Tactics",
            "Maintain a 7-day Daily Puzzle Streak",
            "🗓️",
            "Puzzles",
            input.daily_streak.best_streak.min(7),
            7,
        ),
        (
            "book-worm",
            "Book Worm",
            "Drill an opening perfectly from memory",
            "📖",
            "Training",
            usize::from(input.opening_perfect_drills.values().any(|&v| v > 0)),
            1,
        ),
        (
            "repertoire",
            "Repertoire Builder",
            "Master 3 openings (3★ each)",
            "📚",
            "Training",
            rep_mastered.min(3),
            3,
        ),
        (
            "endgame-technician",
            "Endgame Technician",
            "Complete 4 different endgame drills",
            "♜",
            "Training",
            drill_completed_count.min(4),
            4,
        ),
        (
            "endgame-perfectionist",
            "Perfectionist",
            "3★ on every endgame drill",
            "👑",
            "Training",
            drill_3star_count.min(drills.len()),
            drills.len(),
        ),
    ];

    defs.into_iter()
        .map(
            |(id, name, desc, icon, cat, current, target)| AchievementResult {
                id: id.to_string(),
                name: name.to_string(),
                description: desc.to_string(),
                icon: icon.to_string(),
                category: cat.to_string(),
                current,
                target,
                unlocked: current >= target,
                unlocked_on: if current >= target {
                    input.unlock_dates.get(id).cloned()
                } else {
                    None
                },
            },
        )
        .collect()
}

// ---- Global Search ----

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSearchHit {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub meta: String,
    pub score: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub variant_id: Option<VariantId>,
}

fn score_text_match(tokens: &[String], primary: &str, secondary: &[String]) -> i32 {
    if tokens.is_empty() {
        return 1;
    }
    let p_lower = primary.to_ascii_lowercase();
    let sec_lower = secondary.join(" ").to_ascii_lowercase();
    let mut total = 0i32;
    for tok in tokens {
        if p_lower == *tok {
            total += 120;
        } else if p_lower.starts_with(tok) {
            total += 90;
        } else if p_lower.contains(tok) {
            total += 65;
        } else if sec_lower.contains(tok) {
            total += 30;
        } else {
            return 0;
        }
    }
    total
}

pub fn search_global_catalog(
    raw_query: &str,
    matches: &[GameHistoryItem],
    custom_variants: &[CustomVariantConfig],
    category: &str,
    limit: usize,
) -> Vec<GlobalSearchHit> {
    let trimmed = raw_query.trim().to_ascii_lowercase();
    let tokens: Vec<String> = if trimmed.is_empty() {
        Vec::new()
    } else {
        trimmed.split_whitespace().map(|s| s.to_string()).collect()
    };

    let mut results = Vec::new();
    let variants = chess_variants();
    let presets = default_custom_presets();

    if tokens.is_empty() {
        if category == "all" || category == "game" {
            let take_n = if category == "game" { 8 } else { 3 };
            for g in matches.iter().take(take_n) {
                let vn = get_variant_display_name(&g.variant);
                results.push(GlobalSearchHit {
                    id: format!("game:{}", g.id),
                    kind: "game".into(),
                    title: format!("vs {}", g.opponent_name),
                    subtitle: format!("{} · {} · {}", g.result, vn, g.time_control),
                    meta: format!("{} · {} ply", g.date, g.moves_count),
                    score: 10,
                    variant_id: None,
                });
            }
        }
        if category == "all" || category == "variant" {
            for v in variants.iter().take(if category == "variant" { 10 } else { 6 }) {
                results.push(GlobalSearchHit {
                    id: format!("variant:{}", v.id.as_str()),
                    kind: "variant".into(),
                    title: v.name.clone(),
                    subtitle: v.tagline.clone(),
                    meta: v.category.clone(),
                    score: 9,
                    variant_id: Some(v.id),
                });
            }
        }
        return results.into_iter().take(limit).collect();
    }

    if category == "all" || category == "game" {
        for g in matches {
            let vn = get_variant_display_name(&g.variant);
            let title = format!("vs {}", g.opponent_name);
            let pgn_preview: String = g.pgn.chars().take(260).collect();
            let score = score_text_match(
                &tokens,
                &title,
                &[
                    vn.clone(),
                    g.variant.clone(),
                    g.result.clone(),
                    g.reason.clone(),
                    g.time_control.clone(),
                    g.date.clone(),
                    pgn_preview,
                    if g.player_color == PieceColor::W {
                        "white".to_string()
                    } else {
                        "black".to_string()
                    },
                ],
            );
            if score > 0 {
                results.push(GlobalSearchHit {
                    id: format!("game:{}", g.id),
                    kind: "game".into(),
                    title,
                    subtitle: format!("{} · {} · {}", g.result, vn, g.time_control),
                    meta: format!("{} · {} ply", g.date, g.moves_count),
                    score,
                    variant_id: None,
                });
            }
        }
    }

    if category == "all" || category == "variant" {
        for v in &variants {
            let mut sec = vec![
                v.id.as_str().to_string(),
                v.tagline.clone(),
                v.category.clone(),
                v.description.clone(),
            ];
            sec.extend(v.special_rules.iter().cloned());
            let score = score_text_match(&tokens, &v.name, &sec);
            if score > 0 {
                results.push(GlobalSearchHit {
                    id: format!("variant:{}", v.id.as_str()),
                    kind: "variant".into(),
                    title: v.name.clone(),
                    subtitle: v.tagline.clone(),
                    meta: v.category.clone(),
                    score,
                    variant_id: Some(v.id),
                });
            }
        }

        let mut seen = HashSet::new();
        for cv in custom_variants.iter().chain(presets.iter()) {
            if !seen.insert(cv.id.clone()) {
                continue;
            }
            let score = score_text_match(
                &tokens,
                &cv.name,
                &[
                    cv.tagline.clone(),
                    cv.description.clone(),
                    format!("{}x{}", cv.board_width, cv.board_height),
                    "custom variant".into(),
                ],
            );
            if score > 0 {
                results.push(GlobalSearchHit {
                    id: format!("custom:{}", cv.id),
                    kind: "custom_variant".into(),
                    title: cv.name.clone(),
                    subtitle: cv.tagline.clone(),
                    meta: format!("Custom · {}×{}", cv.board_width, cv.board_height),
                    score: score - 2,
                    variant_id: None,
                });
            }
        }
    }

    if category == "all" || category == "help" {
        for line in opening_repertoire() {
            let mut sec = vec![line.eco.clone(), line.summary.clone(), "opening".into(), "repertoire".into()];
            sec.extend(line.ideas.clone());
            let score = score_text_match(&tokens, &line.name, &sec);
            if score > 0 {
                results.push(GlobalSearchHit {
                    id: format!("help:opening:{}", line.id),
                    kind: "help".into(),
                    title: format!("{} ({})", line.name, line.eco),
                    subtitle: line.summary,
                    meta: "Opening Trainer".into(),
                    score: score - 5,
                    variant_id: None,
                });
            }
        }
        for drill in drills_for_search() {
            let mut sec = vec![drill.difficulty.clone(), drill.summary.clone(), "endgame".into(), "drill".into()];
            sec.extend(drill.tips.clone());
            let score = score_text_match(&tokens, &drill.name, &sec);
            if score > 0 {
                results.push(GlobalSearchHit {
                    id: format!("help:endgame:{}", drill.id),
                    kind: "help".into(),
                    title: drill.name,
                    subtitle: drill.summary,
                    meta: format!("Endgame Drill · {}", drill.difficulty),
                    score: score - 5,
                    variant_id: None,
                });
            }
        }
    }

    results.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.title.cmp(&b.title)));
    results.into_iter().take(limit).collect()
}

fn drills_for_search() -> Vec<EndgameDrill> {
    endgame_drills()
}

// ---- Online Classic Match Logic ----

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OnlineTimeControlType {
    Bullet,
    Blitz,
    Rapid,
    Classical,
    Unlimited,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineTimeControlSpec {
    pub id: String,
    pub label: String,
    #[serde(rename = "type")]
    pub tc_type: OnlineTimeControlType,
    pub base_seconds: u64,
    pub increment_seconds: u64,
    pub is_unlimited: bool,
}

pub fn build_any_online_time_control(
    minutes_input: f64,
    increment_seconds_input: f64,
    is_unlimited: bool,
) -> OnlineTimeControlSpec {
    if is_unlimited || (minutes_input <= 0.0 && increment_seconds_input <= 0.0) {
        return OnlineTimeControlSpec {
            id: "unlimited".into(),
            label: "Unlimited (Untimed)".into(),
            tc_type: OnlineTimeControlType::Unlimited,
            base_seconds: 0,
            increment_seconds: 0,
            is_unlimited: true,
        };
    }

    let clamped_min = if minutes_input.is_finite() {
        minutes_input.clamp(0.25, 180.0)
    } else {
        10.0
    };
    let base_seconds = ((clamped_min * 60.0).round() as u64).clamp(15, 10_800);
    let inc_raw = if increment_seconds_input.is_finite() {
        increment_seconds_input.round() as u64
    } else {
        0
    };
    let increment_seconds = inc_raw.clamp(0, 180);
    let est = base_seconds + increment_seconds * 40;

    let tc_type = if est < 180 {
        OnlineTimeControlType::Bullet
    } else if est < 600 {
        OnlineTimeControlType::Blitz
    } else if est < 1800 {
        OnlineTimeControlType::Rapid
    } else {
        OnlineTimeControlType::Classical
    };

    let base_label = if base_seconds < 60 {
        format!("{base_seconds}s")
    } else if base_seconds.is_multiple_of(60) {
        (base_seconds / 60).to_string()
    } else {
        format!("{:.1}", base_seconds as f64 / 60.0)
    };
    let title = match tc_type {
        OnlineTimeControlType::Bullet => "Bullet",
        OnlineTimeControlType::Blitz => "Blitz",
        OnlineTimeControlType::Rapid => "Rapid",
        OnlineTimeControlType::Classical => "Classical",
        OnlineTimeControlType::Unlimited => "Unlimited",
        OnlineTimeControlType::Custom => "Custom",
    };
    let mut label = format!("{base_label}+{increment_seconds} {title}");
    if label.len() > 40 {
        label.truncate(40);
    }

    OnlineTimeControlSpec {
        id: format!("tc_{base_seconds}_{increment_seconds}"),
        label,
        tc_type,
        base_seconds,
        increment_seconds,
        is_unlimited: false,
    }
}

pub fn get_elo_bucket_for_time_control(tc: OnlineTimeControlType) -> &'static str {
    match tc {
        OnlineTimeControlType::Bullet => "bulletElo",
        OnlineTimeControlType::Blitz => "blitzElo",
        OnlineTimeControlType::Classical | OnlineTimeControlType::Unlimited => "classicalElo",
        _ => "rapidElo",
    }
}

pub fn sanitize_online_username(raw: &str, fallback: &str) -> String {
    let filtered: String = raw
        .chars()
        .filter(|&c| c.is_ascii_alphanumeric() || matches!(c, '_' | ' ' | '.' | '-'))
        .collect();
    let trimmed: String = filtered.trim().chars().take(32).collect();
    if trimmed.len() >= 2 {
        trimmed
    } else {
        fallback.to_string()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineMatchSnapshot {
    pub variant: String,
    pub status: String,
    pub fen: String,
    pub pgn: String,
    pub moves_count: u32,
    pub turn: PieceColor,
    pub white_time_ms: u64,
    pub black_time_ms: u64,
    pub increment_seconds: u64,
    pub is_unlimited: bool,
    pub last_move_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveClockMs {
    pub white_ms: u64,
    pub black_ms: u64,
    pub active_flagged: Option<PieceColor>,
}

pub fn compute_live_clock_ms(m: &OnlineMatchSnapshot, now_ms: u64) -> LiveClockMs {
    if m.is_unlimited || m.status != "active" {
        return LiveClockMs {
            white_ms: m.white_time_ms,
            black_ms: m.black_time_ms,
            active_flagged: None,
        };
    }
    let elapsed = if m.moves_count > 0 {
        now_ms.saturating_sub(m.last_move_at_ms)
    } else {
        0
    };
    let white_ms = if m.turn == PieceColor::W {
        m.white_time_ms.saturating_sub(elapsed)
    } else {
        m.white_time_ms
    };
    let black_ms = if m.turn == PieceColor::B {
        m.black_time_ms.saturating_sub(elapsed)
    } else {
        m.black_time_ms
    };
    let flagged = if m.moves_count > 0
        && ((m.turn == PieceColor::W && white_ms == 0) || (m.turn == PieceColor::B && black_ms == 0))
    {
        Some(m.turn)
    } else {
        None
    };
    LiveClockMs {
        white_ms,
        black_ms,
        active_flagged: flagged,
    }
}

pub fn format_online_clock(ms: u64, is_unlimited: bool) -> String {
    if is_unlimited {
        return "∞".to_string();
    }
    let total_sec = ms.div_ceil(1000);
    if ms > 0 && ms < 10_000 {
        let tenths = (ms % 1000) / 100;
        return format!("0:0{}.{tenths}", ms / 1000);
    }
    let hrs = total_sec / 3600;
    let mins = (total_sec % 3600) / 60;
    let secs = total_sec % 60;
    if hrs > 0 {
        format!("{hrs}:{mins:02}:{secs:02}")
    } else {
        format!("{mins:02}:{secs:02}")
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClassicMoveTransition {
    pub fen: String,
    pub pgn: String,
    pub last_move_uci: String,
    pub last_move_san: String,
    pub moves_count: u32,
    pub turn: PieceColor,
    pub white_time_ms: u64,
    pub black_time_ms: u64,
    pub status: String,
    pub winner: String,
    pub result: String,
    pub reason: String,
}

pub fn compute_classic_online_move(
    m: &OnlineMatchSnapshot,
    mover_color: PieceColor,
    from: &str,
    to: &str,
    promotion: Option<&str>,
    now_ms: u64,
) -> Option<ClassicMoveTransition> {
    if m.variant != "standard" || m.status != "active" || m.turn != mover_color {
        return None;
    }

    let mut chess = if !m.pgn.trim().is_empty() {
        ChessBoard::from_pgn(&m.pgn)
            .map(|(b, _)| b)
            .or_else(|_| ChessBoard::from_fen(&m.fen))
            .ok()?
    } else if !m.fen.is_empty() {
        ChessBoard::from_fen(&m.fen).ok()?
    } else {
        ChessBoard::new()
    };

    if chess.turn() != mover_color {
        return None;
    }

    let clocks = compute_live_clock_ms(m, now_ms);
    if !m.is_unlimited && clocks.active_flagged == Some(mover_color) {
        return None;
    }

    let promo = promotion.unwrap_or("q");
    let mv = chess.make_move_coords(from, to, Some(promo)).ok()?;
    let inc_ms = if m.is_unlimited {
        0
    } else {
        m.increment_seconds * 1000
    };
    let next_white = if m.is_unlimited {
        m.white_time_ms
    } else if mover_color == PieceColor::W {
        (clocks.white_ms + inc_ms).min(10_800_000)
    } else {
        clocks.white_ms
    };
    let next_black = if m.is_unlimited {
        m.black_time_ms
    } else if mover_color == PieceColor::B {
        (clocks.black_ms + inc_ms).min(10_800_000)
    } else {
        clocks.black_ms
    };

    let (status, winner, result, reason) = if chess.is_checkmate() {
        (
            "finished",
            mover_color.as_str(),
            if mover_color == PieceColor::W {
                "1-0"
            } else {
                "0-1"
            },
            "checkmate",
        )
    } else if chess.is_stalemate() {
        ("finished", "draw", "1/2-1/2", "stalemate")
    } else if chess.is_insufficient_material() {
        ("finished", "draw", "1/2-1/2", "insufficient")
    } else if chess.is_threefold_repetition() || chess.is_draw() {
        ("finished", "draw", "1/2-1/2", "repetition")
    } else {
        ("active", "", "*", "none")
    };

    let promo_str = mv
        .promotion
        .map(|p| p.as_char().to_string())
        .unwrap_or_default();

    Some(ClassicMoveTransition {
        fen: chess.fen(),
        pgn: chess.pgn(),
        last_move_uci: format!("{from}{to}{promo_str}"),
        last_move_san: mv.san,
        moves_count: m.moves_count + 1,
        turn: chess.turn(),
        white_time_ms: next_white,
        black_time_ms: next_black,
        status: status.to_string(),
        winner: winner.to_string(),
        result: result.to_string(),
        reason: reason.to_string(),
    })
}

pub fn compute_online_elo_delta(player_elo: i32, opponent_elo: i32, score: f64) -> i32 {
    let expected = 1.0 / (1.0 + 10.0f64.powf((opponent_elo - player_elo) as f64 / 400.0));
    (24.0 * (score - expected)).round() as i32
}

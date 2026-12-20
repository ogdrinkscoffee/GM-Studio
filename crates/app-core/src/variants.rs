use crate::chess::ChessBoard;
use crate::rng::FastRng;
use crate::types::{PieceColor, PieceType, VariantDefinition, VariantId};

pub fn chess_variants() -> Vec<VariantDefinition> {
    vec![
        VariantDefinition {
            id: VariantId::Standard,
            name: "Standard Chess".to_string(),
            tagline: "The classical game of kings".to_string(),
            description: "Traditional FIDE rules, standard starting position, full Stockfish analysis and evaluation.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Standard checkmate and draw rules".to_string(),
                "50-move rule and threefold repetition".to_string(),
            ],
            icon: "♚".to_string(),
            category: "Popular".to_string(),
        },
        VariantDefinition {
            id: VariantId::Chaturanga,
            name: "Chaturanga (Ancient Indian Chess)".to_string(),
            tagline: "The 6th-century Gupta Empire ancestor of chess".to_string(),
            description: "Played on an 8x8 Ashtapada board. Features Raja (King), Mantri (Counselor), Gaja (Elephant), Ashva (Horse), Ratha (Chariot), and Padati (Infantry). No castling; victory by checkmate or baring the opponent Raja.".to_string(),
            start_fen: Some("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1".to_string()),
            special_rules: vec![
                "Gaja (Elephant / Bishop spot) leaps 2 squares diagonally over any piece (Alfil)".to_string(),
                "Mantri (Counselor / Queen spot) moves 1 square diagonally (Ferz)".to_string(),
                "Padati (Pawns) move 1 step forward, capture diagonally, promote to Mantri on rank 8 (no double-step, no en passant)".to_string(),
                "Ratha (Chariots) slide orthogonally like Rooks; Ashva (Horses) jump like Knights".to_string(),
                "No castling allowed".to_string(),
                "Victory by Checkmate or Baring the enemy Raja (capturing all non-king enemy pieces)".to_string(),
            ],
            icon: "🐘".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Chess960,
            name: "Chess960 (Fischer Random)".to_string(),
            tagline: "End the opening memorization".to_string(),
            description: "Back-rank pieces are randomly shuffled with bishops on opposite colors and the king between both rooks.".to_string(),
            start_fen: None,
            special_rules: vec![
                "960 valid starting positions".to_string(),
                "Castling rules preserved with original destination squares".to_string(),
            ],
            icon: "🎲".to_string(),
            category: "Popular".to_string(),
        },
        VariantDefinition {
            id: VariantId::KingOfTheHill,
            name: "King of the Hill".to_string(),
            tagline: "Occupy the throne at the center".to_string(),
            description: "Bring your King to any of the four central squares (d4, e4, d5, e5) to claim immediate victory!".to_string(),
            start_fen: None,
            special_rules: vec![
                "Control center squares d4, e4, d5, e5 with your King".to_string(),
                "Standard checkmate also wins".to_string(),
            ],
            icon: "⛰️".to_string(),
            category: "Popular".to_string(),
        },
        VariantDefinition {
            id: VariantId::ThreeCheck,
            name: "Three-Check".to_string(),
            tagline: "Deliver 3 checks to win".to_string(),
            description: "Check the opponent King three times in total. Fast, aggressive tactical play where every check counts.".to_string(),
            start_fen: None,
            special_rules: vec![
                "First player to check the opponent king 3 times wins".to_string(),
                "Tracks checks delivered per side".to_string(),
            ],
            icon: "⚡".to_string(),
            category: "Popular".to_string(),
        },
        VariantDefinition {
            id: VariantId::Atomic,
            name: "Atomic Chess".to_string(),
            tagline: "Explosive tactical devastation".to_string(),
            description: "Every capture triggers a catastrophic explosion destroying the capturing piece, captured piece, and all adjacent pieces except pawns!".to_string(),
            start_fen: None,
            special_rules: vec![
                "Capturing destroys the piece and surrounding non-pawns".to_string(),
                "Kings cannot capture because they would explode".to_string(),
            ],
            icon: "💥".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::Horde,
            name: "Horde Chess".to_string(),
            tagline: "White peasant horde vs Black army".to_string(),
            description: "White commands an armada of 36 pawns spanning ranks 1-4. Black commands a standard army with a King.".to_string(),
            start_fen: Some("rnbqkbnr/pppppppp/8/1PPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1".to_string()),
            special_rules: vec![
                "White has no King and wins by checkmating Black".to_string(),
                "Black wins by capturing all White pawns".to_string(),
            ],
            icon: "🛡️".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::Antichess,
            name: "Antichess (Losing Chess)".to_string(),
            tagline: "First to lose all pieces wins".to_string(),
            description: "Captures are mandatory! The first player to lose all their pieces (or have no legal moves left) wins the game.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Captures are compulsory when available".to_string(),
                "Kings have no royal status (can be captured)".to_string(),
            ],
            icon: "🔄".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::RacingKings,
            name: "Racing Kings".to_string(),
            tagline: "First King to the 8th rank wins".to_string(),
            description: "Both armies start on the 1st and 2nd ranks. Race your king to the 8th rank without putting yourself in check!".to_string(),
            start_fen: Some("8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1".to_string()),
            special_rules: vec![
                "Checks are illegal".to_string(),
                "First king to reach rank 8 wins".to_string(),
            ],
            icon: "🏎️".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Crazyhouse,
            name: "Crazyhouse".to_string(),
            tagline: "Captured pieces join your reserve".to_string(),
            description: "Whenever you capture an opponent piece, it changes to your color and is placed in your pocket to drop back on the board.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Captured pieces go into player pocket".to_string(),
                "Spend a turn dropping a captured piece anywhere".to_string(),
            ],
            icon: "🎪".to_string(),
            category: "Popular".to_string(),
        },
        VariantDefinition {
            id: VariantId::FogOfWar,
            name: "Fog of War (Dark Chess)".to_string(),
            tagline: "Imperfect information warfare".to_string(),
            description: "You only see squares that your pieces occupy or can legally attack. Opponent moves lurk in the shadows.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Board squares obscured unless in your line of sight".to_string(),
                "True stealth strategy".to_string(),
            ],
            icon: "🌫️".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::DuckChess,
            name: "Duck Chess".to_string(),
            tagline: "The notorious quacking blocker".to_string(),
            description: "After every move, you must move a neutral Rubber Duck to any unoccupied square. Neither side can move onto or through the duck!".to_string(),
            start_fen: None,
            special_rules: vec![
                "Duck placed on an empty square each turn".to_string(),
                "Duck completely obstructs diagonals, files, and squares".to_string(),
            ],
            icon: "🦆".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::Absorption,
            name: "Absorption Chess".to_string(),
            tagline: "Pieces absorb enemy powers".to_string(),
            description: "When a piece captures an opponent piece, it permanently gains that captured piece's movement profile.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Knights can absorb Bishop diagonals".to_string(),
                "Rooks can gain Knight hopping".to_string(),
            ],
            icon: "🧬".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Knightmare,
            name: "Knightmare Chess".to_string(),
            tagline: "Hyper-agile equestrian chaos".to_string(),
            description: "Knights are supercharged: they can jump two L-shapes in a single turn if the intermediate square is clear.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Super-knights dominate the board".to_string(),
                "Rapid king hunting".to_string(),
            ],
            icon: "🦄".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::PawnsOnly,
            name: "Pawns Endgame Race".to_string(),
            tagline: "Purity of pawn structures and promotion".to_string(),
            description: "Only Kings and 8 pawns per side. Master opposition, triangulation, passed pawns, and break-through lines.".to_string(),
            start_fen: Some("4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1".to_string()),
            special_rules: vec![
                "Fast endgame promotion race".to_string(),
                "Tests endgame precision".to_string(),
            ],
            icon: "♟️".to_string(),
            category: "Endgame".to_string(),
        },
        VariantDefinition {
            id: VariantId::QueensMayhem,
            name: "Queens Only Mayhem".to_string(),
            tagline: "Kings guarded by 7 queens".to_string(),
            description: "Every non-king piece is replaced by a Queen. Total tactical fireworks and instant checkmate threats!".to_string(),
            start_fen: Some("qqqqkqqq/8/8/8/8/8/8/QQQQKQQQ w - - 0 1".to_string()),
            special_rules: vec![
                "Extreme tactical alertness".to_string(),
                "7 Queens per side".to_string(),
            ],
            icon: "👑".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::PeasantRevolt,
            name: "Peasant Revolt".to_string(),
            tagline: "8 pawns vs 4 noble knights".to_string(),
            description: "Asymmetric battle: White has King and 8 pawns; Black has King and 4 Knights. Can peasant solidarity prevail?".to_string(),
            start_fen: Some("1nnk1nn1/8/8/8/8/8/PPPPPPPP/4K3 w - - 0 1".to_string()),
            special_rules: vec![
                "Asymmetric pieces".to_string(),
                "Pawn phalanx vs Knight agility".to_string(),
            ],
            icon: "⚔️".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::AlmostChess,
            name: "Almost Chess".to_string(),
            tagline: "The legendary Chancellor replaces the Queen".to_string(),
            description: "Queens are replaced with the historical Chancellor piece (moves like a Rook + Knight combined).".to_string(),
            start_fen: Some("rnbckbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBCKBNR w KQkq - 0 1".to_string()),
            special_rules: vec![
                "Compound piece Chancellor".to_string(),
                "Devastating forks and file control".to_string(),
            ],
            icon: "🏰".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::GrandChess,
            name: "Grand Tactical Chess".to_string(),
            tagline: "Expanded fairy piece tactical arena".to_string(),
            description: "Features specialized auxiliary pieces and deep tactical lines across extended files.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Fairy piece mechanics".to_string(),
                "Open tactical board".to_string(),
            ],
            icon: "🏛️".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::UpsideDown,
            name: "Upside Down Chess".to_string(),
            tagline: "Inverted starting ranks".to_string(),
            description: "White begins on rank 8 moving down; Black begins on rank 1 moving up. Disorients standard opening muscle memory!".to_string(),
            start_fen: Some("RNBQKBNR/PPPPPPPP/8/8/8/8/pppppppp/rnbqkbnr w - - 0 1".to_string()),
            special_rules: vec![
                "Pawns move in reverse direction".to_string(),
                "Instant close-quarters combat".to_string(),
            ],
            icon: "🙃".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::EndgameLucena,
            name: "Lucena & Philidor Drill".to_string(),
            tagline: "Master the bridge building technique".to_string(),
            description: "Essential theoretical rook and pawn endgame position. White must build a bridge with the rook to promote.".to_string(),
            start_fen: Some("1K1k4/1P6/8/8/8/8/8/r6R w - - 0 1".to_string()),
            special_rules: vec![
                "Fundamental GM endgame study".to_string(),
                "Master the rook bridge".to_string(),
            ],
            icon: "🌉".to_string(),
            category: "Endgame".to_string(),
        },
        VariantDefinition {
            id: VariantId::Checkless,
            name: "Checkless Chess".to_string(),
            tagline: "Checks are forbidden except mate".to_string(),
            description: "A move that delivers check is strictly illegal unless it is an immediate and unavoidable checkmate.".to_string(),
            start_fen: None,
            special_rules: vec![
                "No checking without mate".to_string(),
                "Kings can walk into what would normally be checked squares".to_string(),
            ],
            icon: "⛔".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::AntiQueen,
            name: "Anti-Queen Chess".to_string(),
            tagline: "Queens can sacrifice friendly pieces".to_string(),
            description: "Queens can capture their own pieces to open up files, redeploy instantly, or save high-value targets.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Queen can capture friendly pawns and pieces".to_string(),
                "High mobility sacrifices".to_string(),
            ],
            icon: "🎯".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Extinction,
            name: "Extinction Chess".to_string(),
            tagline: "Wipe out any complete species".to_string(),
            description: "Win by capturing all of any single piece type: all 8 pawns, both knights, both bishops, both rooks, or the queen/king.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Eliminating all pieces of one type wins immediately".to_string(),
                "Kings are not special: lose all kings, or all knights, etc.".to_string(),
            ],
            icon: "🦖".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Giveaway,
            name: "Giveaway Tactical Blitz".to_string(),
            tagline: "Sacrifice blitz sprint".to_string(),
            description: "Every turn you must look for ways to force the opponent into winning your material.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Tactical sacrifice calculations".to_string(),
                "Anti-material masterclass".to_string(),
            ],
            icon: "🎁".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Gladiator,
            name: "Gladiator Chess".to_string(),
            tagline: "First blood receives an invulnerable shield".to_string(),
            description: "The first piece on the board to make a capture receives the Gladiator Shield and cannot be captured for 1 full turn!".to_string(),
            start_fen: None,
            special_rules: vec![
                "First capturer gains 1-turn immunity".to_string(),
                "Encourages early bold piece sacrifices".to_string(),
            ],
            icon: "🛡️".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::Blindfold,
            name: "Blindfold Chess".to_string(),
            tagline: "The ultimate visualization challenge".to_string(),
            description: "Pieces are invisible! Tests mental board representation, spatial memory, and deep visualization.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Invisible piece icons".to_string(),
                "Can toggle visual peek mode at any time".to_string(),
            ],
            icon: "🙈".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::LosAlamos,
            name: "Los Alamos Chess (6×6)".to_string(),
            tagline: "Historic 1956 atomic-era computer chess".to_string(),
            description: "Played on a compact 6×6 board without bishops, double pawn steps, or castling. Sharp central clashes begin on move one.".to_string(),
            start_fen: None,
            special_rules: vec![
                "6×6 arena with no Bishops".to_string(),
                "No castling or 2-square pawn leaps".to_string(),
                "Also rewards reaching center control".to_string(),
            ],
            icon: "⚛️".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Minichess5x5,
            name: "Gardner's Minichess (5×5)".to_string(),
            tagline: "Lightning-fast pocket warfare on 25 squares".to_string(),
            description: "Martin Gardner’s beloved 5×5 miniature variant where every tempo decides the game.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Ultra-compact 5×5 board with K, Q, B, N, R and 5 pawns".to_string(),
                "Immediate tactical confrontation".to_string(),
            ],
            icon: "📐".to_string(),
            category: "Endgame".to_string(),
        },
        VariantDefinition {
            id: VariantId::Shatranj,
            name: "Shatranj (Medieval Persian Chess)".to_string(),
            tagline: "The classic Islamic Golden Age ruleset".to_string(),
            description: "Direct descendant of Chaturanga and ancestor of European chess. Features Alfil (leaps 2 diagonally), Fers (1 step diagonally), and stalemate/baring victory.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Alfil leaps 2 diagonally; Fers steps 1 diagonally".to_string(),
                "Pawns move 1 step forward and promote to Fers".to_string(),
                "Stalemating or baring the opponent King wins".to_string(),
            ],
            icon: "🌙".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::Capablanca10x8,
            name: "Capablanca Chess (10×8)".to_string(),
            tagline: "World Champion José Capablanca’s grand design".to_string(),
            description: "Played on an expanded 10×8 board introducing the compound Archbishop (Bishop+Knight) and Chancellor (Rook+Knight).".to_string(),
            start_fen: None,
            special_rules: vec![
                "10×8 board with files a–j".to_string(),
                "Archbishop combines Bishop & Knight; Chancellor combines Rook & Knight".to_string(),
            ],
            icon: "🏛️".to_string(),
            category: "Historical".to_string(),
        },
        VariantDefinition {
            id: VariantId::CannonSiege,
            name: "Xiangqi Cannon Siege".to_string(),
            tagline: "Screen-hopping siege cannons & imperial guards".to_string(),
            description: "Eastern meets Western chess! Classical pieces are reinforced by Xiangqi Cannons that leap across a screen piece to capture and short-range armored Guards.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Cannons slide orthogonally and hop over 1 piece to capture".to_string(),
                "Guards step 1 square in any direction without royal status".to_string(),
            ],
            icon: "💣".to_string(),
            category: "Tactical".to_string(),
        },
        VariantDefinition {
            id: VariantId::AmazonChess,
            name: "Amazonia (Super-Queen)".to_string(),
            tagline: "Queens ascend into unstoppable Amazons".to_string(),
            description: "Both Queens are replaced by the fearsome Amazon compound piece (Queen + Knight). Unmatched checking range across every square.".to_string(),
            start_fen: None,
            special_rules: vec![
                "Amazon combines Queen sliding with Knight L-jumps".to_string(),
                "No fortress is safe from smothered or sliding mates".to_string(),
            ],
            icon: "🐉".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::LightBrigade,
            name: "Charge of the Light Brigade".to_string(),
            tagline: "Three Queens vs Seven Cavalry Knights".to_string(),
            description: "Classic asymmetric spectacle: White charges with 3 Queens against Black’s swarming phalanx of 7 Knights.".to_string(),
            start_fen: Some("nnnnknnn/pppppppp/8/8/8/8/PPPPPPPP/1Q1QK1Q1 w - - 0 1".to_string()),
            special_rules: vec![
                "White commands 3 Queens; Black commands 7 Knights".to_string(),
                "Asymmetric material strategy".to_string(),
            ],
            icon: "🐎".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::WeakChess,
            name: "Weak! (Pawns & Cavalry Horde)".to_string(),
            tagline: "Standard army vs 16 pawns and 7 knights".to_string(),
            description: "Face down a relentless cavalry and peasant wave: Black fields 7 Knights and a double wall of 16 Pawns against a classical White army.".to_string(),
            start_fen: Some("nnnnknnn/pppppppp/pppppppp/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1".to_string()),
            special_rules: vec![
                "White has the standard army; Black has 16 pawns + 7 knights".to_string(),
                "Test breakthrough tactics against dense pawn barricades".to_string(),
            ],
            icon: "⚔️".to_string(),
            category: "Chaotic".to_string(),
        },
        VariantDefinition {
            id: VariantId::Transcendental,
            name: "Transcendental Shuffle".to_string(),
            tagline: "Independent asymmetrical back-rank shuffle".to_string(),
            description: "Both White and Black receive independently randomized back-rank armies with opposite-color bishops—pure pattern creativity from move 1.".to_string(),
            start_fen: None,
            special_rules: vec![
                "White and Black start with different shuffled arrangements".to_string(),
                "Opposite-colored bishop guarantee with no castling".to_string(),
            ],
            icon: "🌀".to_string(),
            category: "Popular".to_string(),
        },
    ]
}

pub fn is_stockfish_variant(id: &str) -> bool {
    matches!(
        id,
        "standard"
            | "chess960"
            | "transcendental"
            | "blindfold"
            | "endgame_lucena"
            | "pawns_only"
            | "queens_mayhem"
            | "peasant_revolt"
            | "light_brigade"
            | "weak_chess"
    )
}

pub fn get_variant_display_name(id: &str) -> String {
    let variants = chess_variants();
    if let Some(v) = variants.into_iter().find(|v| v.id.as_str() == id) {
        return v.name;
    }
    id.split('_')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_ascii_uppercase().to_string() + chars.as_str(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn generate_chess960_fen(rng: &mut FastRng) -> String {
    let mut squares: Vec<usize> = (0..8).collect();
    let mut placement = [' '; 8];

    let dark = [1usize, 3, 5, 7];
    let b1 = dark[rng.gen_usize(dark.len())];
    placement[b1] = 'b';
    squares.retain(|&x| x != b1);

    let light = [0usize, 2, 4, 6];
    let b2 = light[rng.gen_usize(light.len())];
    placement[b2] = 'b';
    squares.retain(|&x| x != b2);

    let q_idx = rng.gen_usize(squares.len());
    let q_pos = squares.remove(q_idx);
    placement[q_pos] = 'q';

    let n1_idx = rng.gen_usize(squares.len());
    let n1_pos = squares.remove(n1_idx);
    placement[n1_pos] = 'n';

    let n2_idx = rng.gen_usize(squares.len());
    let n2_pos = squares.remove(n2_idx);
    placement[n2_pos] = 'n';

    if squares.len() == 3 {
        placement[squares[0]] = 'r';
        placement[squares[1]] = 'k';
        placement[squares[2]] = 'r';
    }

    let rank8: String = placement.iter().collect();
    let rank1: String = placement.iter().map(|c| c.to_ascii_uppercase()).collect();
    format!("{rank8}/pppppppp/8/8/8/8/PPPPPPPP/{rank1} w KQkq - 0 1")
}

fn random_back_rank(rng: &mut FastRng) -> String {
    let mut squares: Vec<usize> = (0..8).collect();
    let mut row = [' '; 8];
    let dark = [1usize, 3, 5, 7];
    let b1 = dark[rng.gen_usize(dark.len())];
    row[b1] = 'b';
    squares.retain(|&x| x != b1);

    let light = [0usize, 2, 4, 6];
    let b2 = light[rng.gen_usize(light.len())];
    row[b2] = 'b';
    squares.retain(|&x| x != b2);

    for p in ['q', 'r', 'r', 'n', 'n', 'k'] {
        let idx = rng.gen_usize(squares.len());
        let pos = squares.remove(idx);
        row[pos] = p;
    }
    row.iter().collect()
}

pub fn generate_transcendental_fen(rng: &mut FastRng) -> String {
    let rank8 = random_back_rank(rng);
    let rank1 = random_back_rank(rng).to_ascii_uppercase();
    format!("{rank8}/pppppppp/8/8/8/8/PPPPPPPP/{rank1} w - - 0 1")
}

pub fn check_king_of_the_hill_win(chess: &ChessBoard) -> Option<PieceColor> {
    for sq in ["d4", "e4", "d5", "e5"] {
        if let Some(p) = chess.get_sq(sq) {
            if p.piece_type == PieceType::K {
                return Some(p.color);
            }
        }
    }
    None
}

pub fn check_racing_kings_win(chess: &ChessBoard) -> Option<PieceColor> {
    for sq in ["a8", "b8", "c8", "d8", "e8", "f8", "g8", "h8"] {
        if let Some(p) = chess.get_sq(sq) {
            if p.piece_type == PieceType::K {
                return Some(p.color);
            }
        }
    }
    None
}

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PieceType {
    P,
    N,
    B,
    R,
    Q,
    K,
    E,
    F,
    C,
    A,
    Z,
    O,
    M,
    D,
}

impl PieceType {
    pub fn as_char(self) -> char {
        match self {
            PieceType::P => 'p',
            PieceType::N => 'n',
            PieceType::B => 'b',
            PieceType::R => 'r',
            PieceType::Q => 'q',
            PieceType::K => 'k',
            PieceType::E => 'e',
            PieceType::F => 'f',
            PieceType::C => 'c',
            PieceType::A => 'a',
            PieceType::Z => 'z',
            PieceType::O => 'o',
            PieceType::M => 'm',
            PieceType::D => 'd',
        }
    }

    pub fn from_char(c: char) -> Option<Self> {
        match c.to_ascii_lowercase() {
            'p' => Some(PieceType::P),
            'n' => Some(PieceType::N),
            'b' => Some(PieceType::B),
            'r' => Some(PieceType::R),
            'q' => Some(PieceType::Q),
            'k' => Some(PieceType::K),
            'e' => Some(PieceType::E),
            'f' => Some(PieceType::F),
            'c' => Some(PieceType::C),
            'a' => Some(PieceType::A),
            'z' => Some(PieceType::Z),
            'o' => Some(PieceType::O),
            'm' => Some(PieceType::M),
            'd' => Some(PieceType::D),
            _ => None,
        }
    }

    pub fn to_code(self) -> u8 {
        match self {
            PieceType::P => 1,
            PieceType::N => 2,
            PieceType::B => 3,
            PieceType::R => 4,
            PieceType::Q => 5,
            PieceType::K => 6,
            PieceType::E => 7,
            PieceType::F => 8,
            PieceType::C => 9,
            PieceType::A => 10,
            PieceType::Z => 11,
            PieceType::O => 12,
            PieceType::M => 13,
            PieceType::D => 14,
        }
    }

    pub fn standard_value(self) -> i32 {
        match self {
            PieceType::P => 100,
            PieceType::N => 320,
            PieceType::B => 330,
            PieceType::R => 500,
            PieceType::Q => 900,
            PieceType::K => 20000,
            PieceType::E => 250,
            PieceType::F => 200,
            PieceType::C => 800,
            PieceType::A => 700,
            PieceType::Z => 1200,
            PieceType::O => 450,
            PieceType::M => 350,
            PieceType::D => 0,
        }
    }

    pub fn english_name(self) -> &'static str {
        match self {
            PieceType::P => "pawn",
            PieceType::N => "knight",
            PieceType::B => "bishop",
            PieceType::R => "rook",
            PieceType::Q => "queen",
            PieceType::K => "king",
            PieceType::E => "elephant",
            PieceType::F => "ferz",
            PieceType::C => "chancellor",
            PieceType::A => "archbishop",
            PieceType::Z => "amazon",
            PieceType::O => "cannon",
            PieceType::M => "guard",
            PieceType::D => "duck",
        }
    }

    pub fn display_plural(self) -> &'static str {
        match self {
            PieceType::P => "Pawns",
            PieceType::N => "Knights",
            PieceType::B => "Bishops",
            PieceType::R => "Rooks",
            PieceType::Q => "Queens",
            PieceType::K => "Kings",
            PieceType::E => "Elephants",
            PieceType::F => "Ferzes",
            PieceType::C => "Chancellors",
            PieceType::A => "Archbishops",
            PieceType::Z => "Amazons",
            PieceType::O => "Cannons",
            PieceType::M => "Guards",
            PieceType::D => "Ducks",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PieceColor {
    W,
    B,
}

impl PieceColor {
    #[inline]
    pub fn opposite(self) -> Self {
        match self {
            PieceColor::W => PieceColor::B,
            PieceColor::B => PieceColor::W,
        }
    }

    #[inline]
    pub fn as_str(self) -> &'static str {
        match self {
            PieceColor::W => "w",
            PieceColor::B => "b",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MoveClassification {
    Brilliant,
    Great,
    Best,
    Excellent,
    Good,
    Book,
    Inaccuracy,
    Mistake,
    Blunder,
    MissedWin,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveAnalysis {
    pub san: String,
    pub from: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub promotion: Option<String>,
    pub classification: MoveClassification,
    pub eval_before: i32,
    pub eval_after: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub move_accuracy: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pv_san: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub best_move_san: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub best_move_from: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub best_move_to: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub commentary: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub coach_explanation: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveInput {
    pub from: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub promotion: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlainMove {
    pub from: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub promotion: Option<String>,
    pub san: String,
    pub piece: String,
    pub color: PieceColor,
    pub flags: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineLine {
    pub san: String,
    pub from: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub promotion: Option<String>,
    pub pv_san: Vec<String>,
    pub score_cp: i32,
    pub formatted_eval: String,
    pub reasons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveQualityAnalysis {
    pub classification: MoveClassification,
    pub eval_before: i32,
    pub eval_after: i32,
    pub move_accuracy: f64,
    pub best_move_san: String,
    pub best_move_from: String,
    pub best_move_to: String,
    pub pv_san: Vec<String>,
    pub commentary: String,
    pub is_sacrifice: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveQualityInputs {
    pub best_move: MoveInput,
    pub best_score: i32,
    pub second_best_score: i32,
    pub eval_after: i32,
    pub legal_move_count: usize,
    #[serde(default)]
    pub pv_san: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BotCategory {
    Beginner,
    Casual,
    Intermediate,
    Advanced,
    Master,
    Special,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum BotPlayStyle {
    Balanced,
    Aggressive,
    Positional,
    Tactical,
    Defensive,
    Endgame,
    Chaotic,
    Adaptive,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AdaptivePosture {
    Auto,
    Easy,
    Hard,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BotProfile {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accent_hex: Option<String>,
    pub avatar: String,
    pub elo: i32,
    pub depth: u8,
    pub blunder_rate: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub time_limit_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quiescence_depth: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_custom: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is_adaptive: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub adaptive_posture: Option<AdaptivePosture>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<BotCategory>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub play_style: Option<BotPlayStyle>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub style_label: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub opening_preference: Option<String>,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomPieceDef {
    #[serde(rename = "type")]
    pub piece_type: PieceType,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hindi_name: Option<String>,
    pub tagline: String,
    pub description: String,
    pub icon: String,
    pub is_fairy: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WinConditions {
    pub checkmate: bool,
    pub center_hill: bool,
    pub racing_kings: bool,
    pub bare_king: bool,
    pub three_check: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extinction: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomVariantRules {
    pub pawn_double_step: bool,
    pub en_passant: bool,
    pub castling: bool,
    pub mandatory_captures: bool,
    pub atomic_explosions: bool,
    pub allow_duck_placement: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reverse_pawns: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub horde: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checkless: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub anti_queen: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gladiator: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub absorption: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub knightmare: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stalemate_wins: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub promotion_piece: Option<PieceType>,
    pub win_conditions: WinConditions,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomBoardSquare {
    #[serde(rename = "type")]
    pub piece_type: PieceType,
    pub color: PieceColor,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub absorbed: Option<Vec<PieceType>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomVariantConfig {
    pub id: String,
    pub name: String,
    pub tagline: String,
    pub description: String,
    pub board_width: usize,
    pub board_height: usize,
    pub grid: Vec<Vec<Option<CustomBoardSquare>>>,
    pub rules: CustomVariantRules,
    pub custom_pieces_used: Vec<PieceType>,
    pub created_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VariantId {
    Standard,
    Chaturanga,
    Chess960,
    KingOfTheHill,
    ThreeCheck,
    Atomic,
    Horde,
    Antichess,
    RacingKings,
    Crazyhouse,
    FogOfWar,
    DuckChess,
    Absorption,
    Knightmare,
    PawnsOnly,
    QueensMayhem,
    PeasantRevolt,
    AlmostChess,
    GrandChess,
    UpsideDown,
    EndgameLucena,
    Checkless,
    AntiQueen,
    Extinction,
    Giveaway,
    Gladiator,
    Blindfold,
    LosAlamos,
    #[serde(rename = "minichess_5x5")]
    Minichess5x5,
    Shatranj,
    #[serde(rename = "capablanca_10x8")]
    Capablanca10x8,
    CannonSiege,
    AmazonChess,
    LightBrigade,
    WeakChess,
    Transcendental,
}

impl VariantId {
    pub fn as_str(self) -> &'static str {
        match self {
            VariantId::Standard => "standard",
            VariantId::Chaturanga => "chaturanga",
            VariantId::Chess960 => "chess960",
            VariantId::KingOfTheHill => "king_of_the_hill",
            VariantId::ThreeCheck => "three_check",
            VariantId::Atomic => "atomic",
            VariantId::Horde => "horde",
            VariantId::Antichess => "antichess",
            VariantId::RacingKings => "racing_kings",
            VariantId::Crazyhouse => "crazyhouse",
            VariantId::FogOfWar => "fog_of_war",
            VariantId::DuckChess => "duck_chess",
            VariantId::Absorption => "absorption",
            VariantId::Knightmare => "knightmare",
            VariantId::PawnsOnly => "pawns_only",
            VariantId::QueensMayhem => "queens_mayhem",
            VariantId::PeasantRevolt => "peasant_revolt",
            VariantId::AlmostChess => "almost_chess",
            VariantId::GrandChess => "grand_chess",
            VariantId::UpsideDown => "upside_down",
            VariantId::EndgameLucena => "endgame_lucena",
            VariantId::Checkless => "checkless",
            VariantId::AntiQueen => "anti_queen",
            VariantId::Extinction => "extinction",
            VariantId::Giveaway => "giveaway",
            VariantId::Gladiator => "gladiator",
            VariantId::Blindfold => "blindfold",
            VariantId::LosAlamos => "los_alamos",
            VariantId::Minichess5x5 => "minichess_5x5",
            VariantId::Shatranj => "shatranj",
            VariantId::Capablanca10x8 => "capablanca_10x8",
            VariantId::CannonSiege => "cannon_siege",
            VariantId::AmazonChess => "amazon_chess",
            VariantId::LightBrigade => "light_brigade",
            VariantId::WeakChess => "weak_chess",
            VariantId::Transcendental => "transcendental",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VariantDefinition {
    pub id: VariantId,
    pub name: String,
    pub tagline: String,
    pub description: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_fen: Option<String>,
    pub special_rules: Vec<String>,
    pub icon: String,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameHistoryItem {
    pub id: String,
    pub date: String,
    pub variant: String,
    pub player_color: PieceColor,
    pub opponent_name: String,
    pub opponent_elo: i32,
    pub time_control: String,
    pub result: String,
    pub reason: String,
    pub moves_count: usize,
    pub pgn: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_fen: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accuracy_white: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accuracy_black: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub player_accuracy: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blunders_count: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub analyzed_moves: Option<Vec<MoveAnalysis>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Puzzle {
    pub id: String,
    pub fen: String,
    pub moves: Vec<String>,
    pub rating: i32,
    pub theme: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
    pub description: String,
    pub player_color: PieceColor,
}

/// Compact 72-byte zero-allocation binary snapshot for ultra-fast 60fps-120fps
/// typed-array rendering across Web (Uint8Array), Android, and Desktop shells.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BoardBinarySnapshot {
    pub bytes: [u8; 72],
}

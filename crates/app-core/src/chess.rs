use crate::error::{AppError, AppResult};
use crate::rng::FastRng;
use crate::types::{BoardBinarySnapshot, MoveInput, PieceColor, PieceType, PlainMove};

pub const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SquarePiece {
    pub piece_type: PieceType,
    pub color: PieceColor,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CastlingRights {
    pub wk: bool,
    pub wq: bool,
    pub bk: bool,
    pub bq: bool,
}

impl CastlingRights {
    pub fn as_fen_string(self) -> String {
        let mut s = String::with_capacity(4);
        if self.wk {
            s.push('K');
        }
        if self.wq {
            s.push('Q');
        }
        if self.bk {
            s.push('k');
        }
        if self.bq {
            s.push('q');
        }
        if s.is_empty() {
            s.push('-');
        }
        s
    }

    pub fn as_bitmask(self) -> u8 {
        (if self.wk { 1 } else { 0 })
            | (if self.wq { 2 } else { 0 })
            | (if self.bk { 4 } else { 0 })
            | (if self.bq { 8 } else { 0 })
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChessMove {
    pub from: u8,
    pub to: u8,
    pub piece: PieceType,
    pub color: PieceColor,
    pub captured: Option<PieceType>,
    pub promotion: Option<PieceType>,
    pub is_ep: bool,
    pub is_castle: Option<char>,
    pub gives_check: bool,
    pub gives_mate: bool,
    pub san: String,
}

impl ChessMove {
    pub fn from_name(&self) -> String {
        index_to_square(self.from)
    }

    pub fn to_name(&self) -> String {
        index_to_square(self.to)
    }

    pub fn flags_string(&self) -> String {
        let mut f = String::new();
        if let Some(c) = self.is_castle {
            f.push(c);
        } else if self.is_ep {
            f.push('e');
        } else if self.captured.is_some() {
            f.push('c');
        } else if self.piece == PieceType::P && (self.from as i16 - self.to as i16).abs() == 16 {
            f.push('b');
        } else {
            f.push('n');
        }
        if self.promotion.is_some() {
            f.push('p');
        }
        f
    }

    pub fn to_plain(&self) -> PlainMove {
        PlainMove {
            from: self.from_name(),
            to: self.to_name(),
            promotion: self.promotion.map(|p| p.as_char().to_string()),
            san: self.san.clone(),
            piece: self.piece.as_char().to_string(),
            color: self.color,
            flags: self.flags_string(),
            captured: self.captured.map(|p| p.as_char().to_string()),
        }
    }

    pub fn to_input(&self) -> MoveInput {
        MoveInput {
            from: self.from_name(),
            to: self.to_name(),
            promotion: self.promotion.map(|p| p.as_char().to_string()),
        }
    }
}

#[derive(Debug, Clone)]
struct UndoEntry {
    chess_move: ChessMove,
    prev_castling: CastlingRights,
    prev_ep: Option<u8>,
    prev_halfmove: u32,
    prev_fullmove: u32,
    captured_square: Option<u8>,
    prev_captured_piece: Option<SquarePiece>,
}

#[derive(Debug, Clone)]
pub struct ChessBoard {
    squares: [Option<SquarePiece>; 64],
    turn: PieceColor,
    castling: CastlingRights,
    ep_square: Option<u8>,
    halfmove: u32,
    fullmove: u32,
    undo_stack: Vec<UndoEntry>,
    position_keys: Vec<String>,
}

#[inline]
pub fn square_to_index(sq: &str) -> Option<u8> {
    let bytes = sq.as_bytes();
    if bytes.len() != 2 {
        return None;
    }
    let f = bytes[0];
    let r = bytes[1];
    if !(b'a'..=b'h').contains(&f) || !(b'1'..=b'8').contains(&r) {
        return None;
    }
    let col = f - b'a';
    let row = 7 - (r - b'1');
    Some(row * 8 + col)
}

#[inline]
pub fn index_to_square(idx: u8) -> String {
    let row = idx / 8;
    let col = idx % 8;
    let file = (b'a' + col) as char;
    let rank = (b'8' - row) as char;
    let mut s = String::with_capacity(2);
    s.push(file);
    s.push(rank);
    s
}

#[inline]
pub fn coords_to_index(row: i32, col: i32) -> Option<u8> {
    if (0..8).contains(&row) && (0..8).contains(&col) {
        Some((row as u8) * 8 + (col as u8))
    } else {
        None
    }
}

impl Default for ChessBoard {
    fn default() -> Self {
        Self::new()
    }
}

impl ChessBoard {
    pub fn new() -> Self {
        let mut board = Self {
            squares: [None; 64],
            turn: PieceColor::W,
            castling: CastlingRights {
                wk: true,
                wq: true,
                bk: true,
                bq: true,
            },
            ep_square: None,
            halfmove: 0,
            fullmove: 1,
            undo_stack: Vec::new(),
            position_keys: Vec::new(),
        };
        let _ = board.load_fen(START_FEN, true);
        board
    }

    pub fn from_fen(fen: &str) -> AppResult<Self> {
        let mut board = Self {
            squares: [None; 64],
            turn: PieceColor::W,
            castling: CastlingRights {
                wk: false,
                wq: false,
                bk: false,
                bq: false,
            },
            ep_square: None,
            halfmove: 0,
            fullmove: 1,
            undo_stack: Vec::new(),
            position_keys: Vec::new(),
        };
        board.load_fen(fen, false)?;
        Ok(board)
    }

    pub fn from_fen_unchecked(fen: &str) -> AppResult<Self> {
        let mut board = Self {
            squares: [None; 64],
            turn: PieceColor::W,
            castling: CastlingRights {
                wk: false,
                wq: false,
                bk: false,
                bq: false,
            },
            ep_square: None,
            halfmove: 0,
            fullmove: 1,
            undo_stack: Vec::new(),
            position_keys: Vec::new(),
        };
        board.load_fen(fen, true)?;
        Ok(board)
    }

    pub fn load_fen(&mut self, fen: &str, skip_validation: bool) -> AppResult<()> {
        let parts: Vec<&str> = fen.split_whitespace().collect();
        if parts.is_empty() {
            return Err(AppError::InvalidFen("Empty FEN".to_string()));
        }

        let rows: Vec<&str> = parts[0].split('/').collect();
        if rows.len() != 8 {
            return Err(AppError::InvalidFen(format!(
                "Expected 8 ranks, found {}",
                rows.len()
            )));
        }

        let mut squares = [None; 64];
        let mut wk_count = 0u8;
        let mut bk_count = 0u8;

        for (r, row_str) in rows.iter().enumerate() {
            let mut c = 0usize;
            for ch in row_str.chars() {
                if ch.is_ascii_digit() {
                    let skip = (ch as u8 - b'0') as usize;
                    if skip == 0 || skip > 8 {
                        return Err(AppError::InvalidFen(format!(
                            "Invalid digit '{}' in FEN rank",
                            ch
                        )));
                    }
                    c += skip;
                } else {
                    if c >= 8 {
                        return Err(AppError::InvalidFen("Rank too wide".to_string()));
                    }
                    let color = if ch.is_ascii_uppercase() {
                        PieceColor::W
                    } else {
                        PieceColor::B
                    };
                    let pt = PieceType::from_char(ch).ok_or_else(|| {
                        AppError::InvalidFen(format!("Unknown piece char '{}'", ch))
                    })?;
                    if !matches!(
                        pt,
                        PieceType::P
                            | PieceType::N
                            | PieceType::B
                            | PieceType::R
                            | PieceType::Q
                            | PieceType::K
                    ) {
                        return Err(AppError::InvalidFen(format!(
                            "Non-standard piece '{}'",
                            ch
                        )));
                    }
                    if pt == PieceType::K {
                        if color == PieceColor::W {
                            wk_count += 1;
                        } else {
                            bk_count += 1;
                        }
                    }
                    if !skip_validation && pt == PieceType::P && (r == 0 || r == 7) {
                        return Err(AppError::InvalidFen(
                            "Pawn cannot reside on 1st or 8th rank".to_string(),
                        ));
                    }
                    squares[r * 8 + c] = Some(SquarePiece {
                        piece_type: pt,
                        color,
                    });
                    c += 1;
                }
            }
            if c != 8 {
                return Err(AppError::InvalidFen(format!(
                    "Rank {} has width {} instead of 8",
                    8 - r,
                    c
                )));
            }
        }

        if !skip_validation && (wk_count != 1 || bk_count != 1) {
            return Err(AppError::InvalidFen(
                "Standard FEN requires exactly one White and one Black King".to_string(),
            ));
        }

        let turn = match parts.get(1).copied().unwrap_or("w") {
            "w" => PieceColor::W,
            "b" => PieceColor::B,
            other => {
                return Err(AppError::InvalidFen(format!(
                    "Invalid active color '{}'",
                    other
                )))
            }
        };

        let castling_str = parts.get(2).copied().unwrap_or("-");
        let mut castling = CastlingRights {
            wk: castling_str.contains('K'),
            wq: castling_str.contains('Q'),
            bk: castling_str.contains('k'),
            bq: castling_str.contains('q'),
        };

        // Ensure castling flags align with pieces on e1/a1/h1/e8/a8/h8 when strictly validating or sanitizing
        if castling.wk
            && (squares[60]
                != Some(SquarePiece {
                    piece_type: PieceType::K,
                    color: PieceColor::W,
                })
                || squares[63]
                    != Some(SquarePiece {
                        piece_type: PieceType::R,
                        color: PieceColor::W,
                    }))
        {
            castling.wk = false;
        }
        if castling.wq
            && (squares[60]
                != Some(SquarePiece {
                    piece_type: PieceType::K,
                    color: PieceColor::W,
                })
                || squares[56]
                    != Some(SquarePiece {
                        piece_type: PieceType::R,
                        color: PieceColor::W,
                    }))
        {
            castling.wq = false;
        }
        if castling.bk
            && (squares[4]
                != Some(SquarePiece {
                    piece_type: PieceType::K,
                    color: PieceColor::B,
                })
                || squares[7]
                    != Some(SquarePiece {
                        piece_type: PieceType::R,
                        color: PieceColor::B,
                    }))
        {
            castling.bk = false;
        }
        if castling.bq
            && (squares[4]
                != Some(SquarePiece {
                    piece_type: PieceType::K,
                    color: PieceColor::B,
                })
                || squares[0]
                    != Some(SquarePiece {
                        piece_type: PieceType::R,
                        color: PieceColor::B,
                    }))
        {
            castling.bq = false;
        }

        let ep_str = parts.get(3).copied().unwrap_or("-");
        let ep_square = if ep_str == "-" {
            None
        } else {
            let idx = square_to_index(ep_str).ok_or_else(|| {
                AppError::InvalidFen(format!("Invalid en-passant square '{}'", ep_str))
            })?;
            Some(idx)
        };

        let halfmove = parts
            .get(4)
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(0);
        let fullmove = parts
            .get(5)
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(1)
            .max(1);

        self.squares = squares;
        self.turn = turn;
        self.castling = castling;
        self.ep_square = ep_square;
        self.halfmove = halfmove;
        self.fullmove = fullmove;
        self.undo_stack.clear();
        self.position_keys.clear();
        let key = self.position_key();
        self.position_keys.push(key);

        if !skip_validation {
            // Side NOT to move cannot already be in check
            if self.is_king_attacked(self.turn.opposite()) {
                return Err(AppError::InvalidFen(
                    "Inactive side king is already in check".to_string(),
                ));
            }
        }

        Ok(())
    }

    pub fn position_key(&self) -> String {
        let mut out = String::with_capacity(72);
        for r in 0..8 {
            let mut empty = 0u8;
            for c in 0..8 {
                match self.squares[r * 8 + c] {
                    Some(sq) => {
                        if empty > 0 {
                            out.push((b'0' + empty) as char);
                            empty = 0;
                        }
                        let ch = sq.piece_type.as_char();
                        out.push(if sq.color == PieceColor::W {
                            ch.to_ascii_uppercase()
                        } else {
                            ch
                        });
                    }
                    None => empty += 1,
                }
            }
            if empty > 0 {
                out.push((b'0' + empty) as char);
            }
            if r < 7 {
                out.push('/');
            }
        }
        out.push(' ');
        out.push_str(self.turn.as_str());
        out.push(' ');
        out.push_str(&self.castling.as_fen_string());
        out.push(' ');
        match self.ep_square {
            Some(idx) => out.push_str(&index_to_square(idx)),
            None => out.push('-'),
        }
        out
    }

    pub fn fen(&self) -> String {
        format!("{} {} {}", self.position_key(), self.halfmove, self.fullmove)
    }

    #[inline]
    pub fn turn(&self) -> PieceColor {
        self.turn
    }

    #[inline]
    pub fn castling(&self) -> CastlingRights {
        self.castling
    }

    #[inline]
    pub fn ep_square(&self) -> Option<u8> {
        self.ep_square
    }

    #[inline]
    pub fn halfmove(&self) -> u32 {
        self.halfmove
    }

    #[inline]
    pub fn fullmove(&self) -> u32 {
        self.fullmove
    }

    #[inline]
    pub fn get(&self, idx: u8) -> Option<SquarePiece> {
        self.squares.get(idx as usize).copied().flatten()
    }

    pub fn get_sq(&self, sq: &str) -> Option<SquarePiece> {
        let idx = square_to_index(sq)?;
        self.get(idx)
    }

    pub fn remove_sq(&mut self, sq: &str) -> AppResult<Option<SquarePiece>> {
        let idx = square_to_index(sq).ok_or_else(|| AppError::InvalidSquare(sq.to_string()))?;
        let removed = self.squares[idx as usize].take();
        Ok(removed)
    }

    #[inline]
    pub fn board(&self) -> &[Option<SquarePiece>; 64] {
        &self.squares
    }

    pub fn history(&self) -> Vec<ChessMove> {
        self.undo_stack.iter().map(|u| u.chess_move.clone()).collect()
    }

    pub fn find_king(&self, color: PieceColor) -> Option<u8> {
        for (i, cell) in self.squares.iter().enumerate() {
            if let Some(p) = cell {
                if p.color == color && p.piece_type == PieceType::K {
                    return Some(i as u8);
                }
            }
        }
        None
    }

    pub fn attackers(&self, target: u8, by_color: PieceColor) -> Vec<u8> {
        let mut list = Vec::new();
        let tr = (target / 8) as i32;
        let tc = (target % 8) as i32;

        // Pawn attacks: a white pawn attacking (tr, tc) sits at (tr + 1, tc +- 1);
        // a black pawn attacking (tr, tc) sits at (tr - 1, tc +- 1).
        let pawn_row = if by_color == PieceColor::W {
            tr + 1
        } else {
            tr - 1
        };
        for dc in [-1, 1] {
            if let Some(idx) = coords_to_index(pawn_row, tc + dc) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && p.piece_type == PieceType::P {
                        list.push(idx);
                    }
                }
            }
        }

        // Knight attacks
        const KNIGHT_DELTAS: [(i32, i32); 8] = [
            (-2, -1),
            (-2, 1),
            (-1, -2),
            (-1, 2),
            (1, -2),
            (1, 2),
            (2, -1),
            (2, 1),
        ];
        for (dr, dc) in KNIGHT_DELTAS {
            if let Some(idx) = coords_to_index(tr + dr, tc + dc) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && p.piece_type == PieceType::N {
                        list.push(idx);
                    }
                }
            }
        }

        // King adjacency
        for dr in -1..=1 {
            for dc in -1..=1 {
                if dr == 0 && dc == 0 {
                    continue;
                }
                if let Some(idx) = coords_to_index(tr + dr, tc + dc) {
                    if let Some(p) = self.squares[idx as usize] {
                        if p.color == by_color && p.piece_type == PieceType::K {
                            list.push(idx);
                        }
                    }
                }
            }
        }

        // Orthogonal rays (Rook + Queen)
        const ORTHO: [(i32, i32); 4] = [(-1, 0), (1, 0), (0, -1), (0, 1)];
        for (dr, dc) in ORTHO {
            let mut r = tr + dr;
            let mut c = tc + dc;
            while let Some(idx) = coords_to_index(r, c) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && matches!(p.piece_type, PieceType::R | PieceType::Q) {
                        list.push(idx);
                    }
                    break;
                }
                r += dr;
                c += dc;
            }
        }

        // Diagonal rays (Bishop + Queen)
        const DIAG: [(i32, i32); 4] = [(-1, -1), (-1, 1), (1, -1), (1, 1)];
        for (dr, dc) in DIAG {
            let mut r = tr + dr;
            let mut c = tc + dc;
            while let Some(idx) = coords_to_index(r, c) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && matches!(p.piece_type, PieceType::B | PieceType::Q) {
                        list.push(idx);
                    }
                    break;
                }
                r += dr;
                c += dc;
            }
        }

        list
    }

    pub fn is_square_attacked(&self, target: u8, by_color: PieceColor) -> bool {
        let tr = (target / 8) as i32;
        let tc = (target % 8) as i32;

        let pawn_row = if by_color == PieceColor::W {
            tr + 1
        } else {
            tr - 1
        };
        for dc in [-1, 1] {
            if let Some(idx) = coords_to_index(pawn_row, tc + dc) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && p.piece_type == PieceType::P {
                        return true;
                    }
                }
            }
        }

        const KNIGHT_DELTAS: [(i32, i32); 8] = [
            (-2, -1),
            (-2, 1),
            (-1, -2),
            (-1, 2),
            (1, -2),
            (1, 2),
            (2, -1),
            (2, 1),
        ];
        for (dr, dc) in KNIGHT_DELTAS {
            if let Some(idx) = coords_to_index(tr + dr, tc + dc) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && p.piece_type == PieceType::N {
                        return true;
                    }
                }
            }
        }

        for dr in -1..=1 {
            for dc in -1..=1 {
                if dr == 0 && dc == 0 {
                    continue;
                }
                if let Some(idx) = coords_to_index(tr + dr, tc + dc) {
                    if let Some(p) = self.squares[idx as usize] {
                        if p.color == by_color && p.piece_type == PieceType::K {
                            return true;
                        }
                    }
                }
            }
        }

        const ORTHO: [(i32, i32); 4] = [(-1, 0), (1, 0), (0, -1), (0, 1)];
        for (dr, dc) in ORTHO {
            let mut r = tr + dr;
            let mut c = tc + dc;
            while let Some(idx) = coords_to_index(r, c) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && matches!(p.piece_type, PieceType::R | PieceType::Q) {
                        return true;
                    }
                    break;
                }
                r += dr;
                c += dc;
            }
        }

        const DIAG: [(i32, i32); 4] = [(-1, -1), (-1, 1), (1, -1), (1, 1)];
        for (dr, dc) in DIAG {
            let mut r = tr + dr;
            let mut c = tc + dc;
            while let Some(idx) = coords_to_index(r, c) {
                if let Some(p) = self.squares[idx as usize] {
                    if p.color == by_color && matches!(p.piece_type, PieceType::B | PieceType::Q) {
                        return true;
                    }
                    break;
                }
                r += dr;
                c += dc;
            }
        }

        false
    }

    pub fn is_king_attacked(&self, color: PieceColor) -> bool {
        match self.find_king(color) {
            Some(k_sq) => self.is_square_attacked(k_sq, color.opposite()),
            None => false,
        }
    }

    pub fn in_check(&self) -> bool {
        self.is_king_attacked(self.turn)
    }

    /// Generates raw pseudo-legal moves (before self-check filtering and before SAN decoration).
    fn generate_pseudo_legal(&self) -> Vec<ChessMove> {
        let mut moves = Vec::with_capacity(48);
        let us = self.turn;
        let them = us.opposite();

        for idx in 0u8..64u8 {
            let Some(piece) = self.squares[idx as usize] else {
                continue;
            };
            if piece.color != us {
                continue;
            }
            let r = (idx / 8) as i32;
            let c = (idx % 8) as i32;

            match piece.piece_type {
                PieceType::P => {
                    let forward = if us == PieceColor::W { -1 } else { 1 };
                    let start_row = if us == PieceColor::W { 6 } else { 1 };
                    let promo_row = if us == PieceColor::W { 0 } else { 7 };

                    if let Some(f1) = coords_to_index(r + forward, c) {
                        if self.squares[f1 as usize].is_none() {
                            if r + forward == promo_row {
                                for promo in [PieceType::Q, PieceType::R, PieceType::B, PieceType::N]
                                {
                                    moves.push(ChessMove {
                                        from: idx,
                                        to: f1,
                                        piece: PieceType::P,
                                        color: us,
                                        captured: None,
                                        promotion: Some(promo),
                                        is_ep: false,
                                        is_castle: None,
                                        gives_check: false,
                                        gives_mate: false,
                                        san: String::new(),
                                    });
                                }
                            } else {
                                moves.push(ChessMove {
                                    from: idx,
                                    to: f1,
                                    piece: PieceType::P,
                                    color: us,
                                    captured: None,
                                    promotion: None,
                                    is_ep: false,
                                    is_castle: None,
                                    gives_check: false,
                                    gives_mate: false,
                                    san: String::new(),
                                });
                                if r == start_row {
                                    if let Some(f2) = coords_to_index(r + 2 * forward, c) {
                                        if self.squares[f2 as usize].is_none() {
                                            moves.push(ChessMove {
                                                from: idx,
                                                to: f2,
                                                piece: PieceType::P,
                                                color: us,
                                                captured: None,
                                                promotion: None,
                                                is_ep: false,
                                                is_castle: None,
                                                gives_check: false,
                                                gives_mate: false,
                                                san: String::new(),
                                            });
                                        }
                                    }
                                }
                            }
                        }
                    }

                    for dc in [-1, 1] {
                        let Some(cap) = coords_to_index(r + forward, c + dc) else {
                            continue;
                        };
                        if let Some(target) = self.squares[cap as usize] {
                            if target.color == them {
                                if r + forward == promo_row {
                                    for promo in
                                        [PieceType::Q, PieceType::R, PieceType::B, PieceType::N]
                                    {
                                        moves.push(ChessMove {
                                            from: idx,
                                            to: cap,
                                            piece: PieceType::P,
                                            color: us,
                                            captured: Some(target.piece_type),
                                            promotion: Some(promo),
                                            is_ep: false,
                                            is_castle: None,
                                            gives_check: false,
                                            gives_mate: false,
                                            san: String::new(),
                                        });
                                    }
                                } else {
                                    moves.push(ChessMove {
                                        from: idx,
                                        to: cap,
                                        piece: PieceType::P,
                                        color: us,
                                        captured: Some(target.piece_type),
                                        promotion: None,
                                        is_ep: false,
                                        is_castle: None,
                                        gives_check: false,
                                        gives_mate: false,
                                        san: String::new(),
                                    });
                                }
                            }
                        } else if Some(cap) == self.ep_square {
                            // Verify adjacent enemy pawn exists
                            if let Some(ep_pawn_idx) = coords_to_index(r, c + dc) {
                                if let Some(ep_pawn) = self.squares[ep_pawn_idx as usize] {
                                    if ep_pawn.color == them && ep_pawn.piece_type == PieceType::P {
                                        moves.push(ChessMove {
                                            from: idx,
                                            to: cap,
                                            piece: PieceType::P,
                                            color: us,
                                            captured: Some(PieceType::P),
                                            promotion: None,
                                            is_ep: true,
                                            is_castle: None,
                                            gives_check: false,
                                            gives_mate: false,
                                            san: String::new(),
                                        });
                                    }
                                }
                            }
                        }
                    }
                }
                PieceType::N => {
                    const JUMPS: [(i32, i32); 8] = [
                        (-2, -1),
                        (-2, 1),
                        (-1, -2),
                        (-1, 2),
                        (1, -2),
                        (1, 2),
                        (2, -1),
                        (2, 1),
                    ];
                    for (dr, dc) in JUMPS {
                        let Some(to) = coords_to_index(r + dr, c + dc) else {
                            continue;
                        };
                        match self.squares[to as usize] {
                            Some(t) if t.color == us => {}
                            Some(t) => moves.push(ChessMove {
                                from: idx,
                                to,
                                piece: PieceType::N,
                                color: us,
                                captured: Some(t.piece_type),
                                promotion: None,
                                is_ep: false,
                                is_castle: None,
                                gives_check: false,
                                gives_mate: false,
                                san: String::new(),
                            }),
                            None => moves.push(ChessMove {
                                from: idx,
                                to,
                                piece: PieceType::N,
                                color: us,
                                captured: None,
                                promotion: None,
                                is_ep: false,
                                is_castle: None,
                                gives_check: false,
                                gives_mate: false,
                                san: String::new(),
                            }),
                        }
                    }
                }
                PieceType::B | PieceType::R | PieceType::Q => {
                    let dirs: &[(i32, i32)] = match piece.piece_type {
                        PieceType::B => &[(-1, -1), (-1, 1), (1, -1), (1, 1)],
                        PieceType::R => &[(-1, 0), (1, 0), (0, -1), (0, 1)],
                        _ => &[
                            (-1, -1),
                            (-1, 1),
                            (1, -1),
                            (1, 1),
                            (-1, 0),
                            (1, 0),
                            (0, -1),
                            (0, 1),
                        ],
                    };
                    for &(dr, dc) in dirs {
                        let mut nr = r + dr;
                        let mut nc = c + dc;
                        while let Some(to) = coords_to_index(nr, nc) {
                            match self.squares[to as usize] {
                                Some(t) if t.color == us => break,
                                Some(t) => {
                                    moves.push(ChessMove {
                                        from: idx,
                                        to,
                                        piece: piece.piece_type,
                                        color: us,
                                        captured: Some(t.piece_type),
                                        promotion: None,
                                        is_ep: false,
                                        is_castle: None,
                                        gives_check: false,
                                        gives_mate: false,
                                        san: String::new(),
                                    });
                                    break;
                                }
                                None => moves.push(ChessMove {
                                    from: idx,
                                    to,
                                    piece: piece.piece_type,
                                    color: us,
                                    captured: None,
                                    promotion: None,
                                    is_ep: false,
                                    is_castle: None,
                                    gives_check: false,
                                    gives_mate: false,
                                    san: String::new(),
                                }),
                            }
                            nr += dr;
                            nc += dc;
                        }
                    }
                }
                PieceType::K => {
                    for dr in -1..=1 {
                        for dc in -1..=1 {
                            if dr == 0 && dc == 0 {
                                continue;
                            }
                            let Some(to) = coords_to_index(r + dr, c + dc) else {
                                continue;
                            };
                            match self.squares[to as usize] {
                                Some(t) if t.color == us => {}
                                Some(t) => moves.push(ChessMove {
                                    from: idx,
                                    to,
                                    piece: PieceType::K,
                                    color: us,
                                    captured: Some(t.piece_type),
                                    promotion: None,
                                    is_ep: false,
                                    is_castle: None,
                                    gives_check: false,
                                    gives_mate: false,
                                    san: String::new(),
                                }),
                                None => moves.push(ChessMove {
                                    from: idx,
                                    to,
                                    piece: PieceType::K,
                                    color: us,
                                    captured: None,
                                    promotion: None,
                                    is_ep: false,
                                    is_castle: None,
                                    gives_check: false,
                                    gives_mate: false,
                                    san: String::new(),
                                }),
                            }
                        }
                    }

                    // Castling
                    let home_row = if us == PieceColor::W { 7 } else { 0 };
                    let can_k = if us == PieceColor::W {
                        self.castling.wk
                    } else {
                        self.castling.bk
                    };
                    let can_q = if us == PieceColor::W {
                        self.castling.wq
                    } else {
                        self.castling.bq
                    };
                    if r == home_row && c == 4 && (can_k || can_q) && !self.is_square_attacked(idx, them) {
                        let base = (home_row * 8) as u8;
                        if can_k
                            && self.squares[(base + 5) as usize].is_none()
                            && self.squares[(base + 6) as usize].is_none()
                            && self.squares[(base + 7) as usize]
                                == Some(SquarePiece {
                                    piece_type: PieceType::R,
                                    color: us,
                                })
                            && !self.is_square_attacked(base + 5, them)
                            && !self.is_square_attacked(base + 6, them)
                        {
                            moves.push(ChessMove {
                                from: idx,
                                to: base + 6,
                                piece: PieceType::K,
                                color: us,
                                captured: None,
                                promotion: None,
                                is_ep: false,
                                is_castle: Some('k'),
                                gives_check: false,
                                gives_mate: false,
                                san: String::new(),
                            });
                        }
                        if can_q
                            && self.squares[(base + 1) as usize].is_none()
                            && self.squares[(base + 2) as usize].is_none()
                            && self.squares[(base + 3) as usize].is_none()
                            && self.squares[base as usize]
                                == Some(SquarePiece {
                                    piece_type: PieceType::R,
                                    color: us,
                                })
                            && !self.is_square_attacked(base + 3, them)
                            && !self.is_square_attacked(base + 2, them)
                        {
                            moves.push(ChessMove {
                                from: idx,
                                to: base + 2,
                                piece: PieceType::K,
                                color: us,
                                captured: None,
                                promotion: None,
                                is_ep: false,
                                is_castle: Some('q'),
                                gives_check: false,
                                gives_mate: false,
                                san: String::new(),
                            });
                        }
                    }
                }
                _ => {}
            }
        }

        moves
    }

    /// Generates legal moves (without formatting SAN strings — fast for alpha-beta/quiescence).
    pub fn legal_moves_fast(&mut self) -> Vec<ChessMove> {
        let pseudo = self.generate_pseudo_legal();
        let us = self.turn;
        let mut legal = Vec::with_capacity(pseudo.len());
        for mut mv in pseudo {
            self.apply_unchecked(&mv);
            let illegal = self.is_king_attacked(us);
            if !illegal {
                mv.gives_check = self.is_king_attacked(self.turn);
                legal.push(mv);
            }
            self.undo_unchecked();
        }
        legal
    }

    pub fn has_any_legal_move(&mut self) -> bool {
        let pseudo = self.generate_pseudo_legal();
        let us = self.turn;
        for mv in pseudo {
            self.apply_unchecked(&mv);
            let ok = !self.is_king_attacked(us);
            self.undo_unchecked();
            if ok {
                return true;
            }
        }
        false
    }

    /// Generates full legal moves with exact FIDE SAN strings (`+`, `#`, disambiguation).
    pub fn legal_moves(&mut self) -> Vec<ChessMove> {
        let mut legal = self.legal_moves_fast();
        let count = legal.len();
        for i in 0..count {
            let mv = legal[i].clone();
            let san = self.build_san_for_legal_move(&mv, &legal);
            legal[i].san = san;
        }
        legal
    }

    fn build_san_for_legal_move(&mut self, mv: &ChessMove, all_legal: &[ChessMove]) -> String {
        let mut san = String::with_capacity(8);
        if let Some(c) = mv.is_castle {
            san.push_str(if c == 'k' { "O-O" } else { "O-O-O" });
        } else if mv.piece == PieceType::P {
            if mv.captured.is_some() {
                san.push((b'a' + (mv.from % 8)) as char);
                san.push('x');
            }
            san.push_str(&index_to_square(mv.to));
            if let Some(promo) = mv.promotion {
                san.push('=');
                san.push(promo.as_char().to_ascii_uppercase());
            }
        } else {
            san.push(mv.piece.as_char().to_ascii_uppercase());
            let mut same_piece = false;
            let mut same_file = false;
            let mut same_rank = false;
            let from_file = mv.from % 8;
            let from_rank = mv.from / 8;

            for other in all_legal {
                if other.from != mv.from && other.to == mv.to && other.piece == mv.piece {
                    same_piece = true;
                    if other.from % 8 == from_file {
                        same_file = true;
                    }
                    if other.from / 8 == from_rank {
                        same_rank = true;
                    }
                }
            }
            if same_piece {
                if !same_file {
                    san.push((b'a' + from_file) as char);
                } else if !same_rank {
                    san.push((b'8' - from_rank) as char);
                } else {
                    san.push((b'a' + from_file) as char);
                    san.push((b'8' - from_rank) as char);
                }
            }
            if mv.captured.is_some() {
                san.push('x');
            }
            san.push_str(&index_to_square(mv.to));
        }

        if mv.gives_check {
            self.apply_unchecked(mv);
            let is_mate = !self.has_any_legal_move();
            self.undo_unchecked();
            san.push(if is_mate { '#' } else { '+' });
        }
        san
    }

    pub fn apply_unchecked(&mut self, mv: &ChessMove) {
        let us = self.turn;
        let prev_castling = self.castling;
        let prev_ep = self.ep_square;
        let prev_halfmove = self.halfmove;
        let prev_fullmove = self.fullmove;

        let captured_square = if mv.is_ep {
            let cap_row = if us == PieceColor::W {
                (mv.to / 8) + 1
            } else {
                (mv.to / 8).saturating_sub(1)
            };
            Some(cap_row * 8 + (mv.to % 8))
        } else if self.squares[mv.to as usize].is_some() {
            Some(mv.to)
        } else {
            None
        };

        let prev_captured_piece = captured_square.and_then(|sq| self.squares[sq as usize]);
        if let Some(sq) = captured_square {
            self.squares[sq as usize] = None;
        }

        let moved_piece = SquarePiece {
            piece_type: mv.promotion.unwrap_or(mv.piece),
            color: us,
        };
        self.squares[mv.from as usize] = None;
        self.squares[mv.to as usize] = Some(moved_piece);

        // Castling rook displacement
        if let Some(castle) = mv.is_castle {
            let home_row = if us == PieceColor::W { 7 } else { 0 };
            let base = (home_row * 8) as usize;
            if castle == 'k' {
                self.squares[base + 5] = self.squares[base + 7].take();
            } else {
                self.squares[base + 3] = self.squares[base].take();
            }
        }

        // Update castling rights
        if mv.piece == PieceType::K {
            if us == PieceColor::W {
                self.castling.wk = false;
                self.castling.wq = false;
            } else {
                self.castling.bk = false;
                self.castling.bq = false;
            }
        }
        if mv.from == 63 || mv.to == 63 {
            self.castling.wk = false;
        }
        if mv.from == 56 || mv.to == 56 {
            self.castling.wq = false;
        }
        if mv.from == 7 || mv.to == 7 {
            self.castling.bk = false;
        }
        if mv.from == 0 || mv.to == 0 {
            self.castling.bq = false;
        }

        // En-passant target
        self.ep_square = if mv.piece == PieceType::P && (mv.from as i16 - mv.to as i16).abs() == 16
        {
            Some(((mv.from as u16 + mv.to as u16) / 2) as u8)
        } else {
            None
        };

        if mv.piece == PieceType::P || mv.captured.is_some() {
            self.halfmove = 0;
        } else {
            self.halfmove += 1;
        }

        if us == PieceColor::B {
            self.fullmove += 1;
        }
        self.turn = us.opposite();

        self.undo_stack.push(UndoEntry {
            chess_move: mv.clone(),
            prev_castling,
            prev_ep,
            prev_halfmove,
            prev_fullmove,
            captured_square,
            prev_captured_piece,
        });
        let key = self.position_key();
        self.position_keys.push(key);
    }

    pub fn undo_unchecked(&mut self) -> Option<ChessMove> {
        let entry = self.undo_stack.pop()?;
        let _ = self.position_keys.pop();

        let mv = entry.chess_move;
        let mover = mv.color;
        self.turn = mover;
        self.castling = entry.prev_castling;
        self.ep_square = entry.prev_ep;
        self.halfmove = entry.prev_halfmove;
        self.fullmove = entry.prev_fullmove;

        // Restore moving piece
        self.squares[mv.to as usize] = None;
        self.squares[mv.from as usize] = Some(SquarePiece {
            piece_type: mv.piece,
            color: mover,
        });

        // Restore castling rook
        if let Some(castle) = mv.is_castle {
            let home_row = if mover == PieceColor::W { 7 } else { 0 };
            let base = (home_row * 8) as usize;
            if castle == 'k' {
                self.squares[base + 7] = self.squares[base + 5].take();
            } else {
                self.squares[base] = self.squares[base + 3].take();
            }
        }

        // Restore captured piece
        if let (Some(cap_sq), Some(cap_piece)) = (entry.captured_square, entry.prev_captured_piece) {
            self.squares[cap_sq as usize] = Some(cap_piece);
        }

        Some(mv)
    }

    pub fn make_move_coords(
        &mut self,
        from: &str,
        to: &str,
        promotion: Option<&str>,
    ) -> AppResult<ChessMove> {
        let from_idx =
            square_to_index(from).ok_or_else(|| AppError::InvalidSquare(from.to_string()))?;
        let to_idx = square_to_index(to).ok_or_else(|| AppError::InvalidSquare(to.to_string()))?;
        let promo_type = match promotion {
            Some(s) if !s.is_empty() => s.chars().next().and_then(PieceType::from_char),
            _ => None,
        };

        let legal = self.legal_moves();
        let matched = legal.into_iter().find(|m| {
            if m.from != from_idx || m.to != to_idx {
                return false;
            }
            match (m.promotion, promo_type) {
                (None, _) => true,
                (Some(mp), Some(rp)) => mp == rp,
                (Some(PieceType::Q), None) => false,
                (Some(_), None) => false,
            }
        });

        // Convenience: if caller passed no promotion on a pawn promotion square, default to Queen (matches fen/replay behavior if needed)
        let chosen = if let Some(m) = matched {
            m
        } else if promo_type.is_none() {
            let retry = self.legal_moves().into_iter().find(|m| {
                m.from == from_idx && m.to == to_idx && m.promotion == Some(PieceType::Q)
            });
            retry.ok_or_else(|| AppError::IllegalMove(format!("{}{}", from, to)))?
        } else {
            return Err(AppError::IllegalMove(format!(
                "{}{}{}",
                from,
                to,
                promotion.unwrap_or("")
            )));
        };

        let mut stored = chosen.clone();
        stored.gives_mate = stored.san.ends_with('#');
        self.apply_unchecked(&stored);
        Ok(stored)
    }

    pub fn make_uci_move(&mut self, uci: &str) -> AppResult<ChessMove> {
        if uci.len() < 4 {
            return Err(AppError::IllegalMove(uci.to_string()));
        }
        let from = &uci[0..2];
        let to = &uci[2..4];
        let promo = if uci.len() > 4 { Some(&uci[4..5]) } else { None };
        self.make_move_coords(from, to, promo)
    }

    pub fn make_san_move(&mut self, san_raw: &str) -> AppResult<ChessMove> {
        let cleaned = san_raw
            .trim()
            .trim_end_matches(['+', '#', '!', '?']);
        if cleaned.is_empty() {
            return Err(AppError::IllegalMove("Empty SAN".to_string()));
        }

        let legal = self.legal_moves();
        // Fast exact SAN match ignoring annotations
        if let Some(exact) = legal.iter().find(|m| {
            m.san.trim_end_matches(['+', '#']) == cleaned
        }) {
            let mut chosen = exact.clone();
            chosen.gives_mate = chosen.san.ends_with('#');
            self.apply_unchecked(&chosen);
            return Ok(chosen);
        }

        if matches!(cleaned, "O-O" | "0-0") {
            let found = legal
                .into_iter()
                .find(|m| m.is_castle == Some('k'))
                .ok_or_else(|| AppError::IllegalMove(san_raw.to_string()))?;
            self.apply_unchecked(&found);
            return Ok(found);
        }
        if matches!(cleaned, "O-O-O" | "0-0-0") {
            let found = legal
                .into_iter()
                .find(|m| m.is_castle == Some('q'))
                .ok_or_else(|| AppError::IllegalMove(san_raw.to_string()))?;
            self.apply_unchecked(&found);
            return Ok(found);
        }

        // Fallback structural SAN parse (handles optional explicit files/ranks like Nb1d2)
        let (body, promo) = if let Some(eq_idx) = cleaned.find('=') {
            let p_char = cleaned[eq_idx + 1..].chars().next();
            (&cleaned[..eq_idx], p_char.and_then(PieceType::from_char))
        } else if cleaned.len() >= 3
            && cleaned
                .chars()
                .last()
                .map(|c| matches!(c, 'Q' | 'R' | 'B' | 'N'))
                .unwrap_or(false)
        {
            let last = cleaned.chars().last().and_then(PieceType::from_char);
            (&cleaned[..cleaned.len() - 1], last)
        } else {
            (cleaned, None)
        };

        let first = body
            .chars()
            .next()
            .ok_or_else(|| AppError::IllegalMove(san_raw.to_string()))?;
        let (piece_type, rest) = if matches!(first, 'K' | 'Q' | 'R' | 'B' | 'N') {
            (
                PieceType::from_char(first).unwrap_or(PieceType::P),
                &body[1..],
            )
        } else {
            (PieceType::P, body)
        };

        let clean_rest: String = rest.chars().filter(|&c| c != 'x').collect();
        if clean_rest.len() < 2 {
            return Err(AppError::IllegalMove(san_raw.to_string()));
        }
        let dest_str = &clean_rest[clean_rest.len() - 2..];
        let dest_idx =
            square_to_index(dest_str).ok_or_else(|| AppError::IllegalMove(san_raw.to_string()))?;
        let disambig = &clean_rest[..clean_rest.len() - 2];

        let mut from_file_filter: Option<u8> = None;
        let mut from_rank_filter: Option<u8> = None;
        for ch in disambig.chars() {
            if ('a'..='h').contains(&ch) {
                from_file_filter = Some(ch as u8 - b'a');
            } else if ('1'..='8').contains(&ch) {
                from_rank_filter = Some(b'8' - ch as u8);
            }
        }

        let found = legal
            .into_iter()
            .find(|m| {
                m.piece == piece_type
                    && m.to == dest_idx
                    && m.promotion == promo
                    && from_file_filter.map(|f| m.from % 8 == f).unwrap_or(true)
                    && from_rank_filter.map(|r| m.from / 8 == r).unwrap_or(true)
            })
            .ok_or_else(|| AppError::IllegalMove(san_raw.to_string()))?;

        let mut chosen = found;
        chosen.gives_mate = chosen.san.ends_with('#');
        self.apply_unchecked(&chosen);
        Ok(chosen)
    }

    pub fn is_checkmate(&mut self) -> bool {
        self.in_check() && !self.has_any_legal_move()
    }

    pub fn is_stalemate(&mut self) -> bool {
        !self.in_check() && !self.has_any_legal_move()
    }

    pub fn is_threefold_repetition(&self) -> bool {
        let Some(current) = self.position_keys.last() else {
            return false;
        };
        let count = self.position_keys.iter().filter(|k| *k == current).count();
        count >= 3
    }

    pub fn is_insufficient_material(&self) -> bool {
        let mut minor_count = 0usize;
        let mut bishop_colors: Vec<bool> = Vec::new();
        for (idx, cell) in self.squares.iter().enumerate() {
            let Some(p) = cell else {
                continue;
            };
            match p.piece_type {
                PieceType::K => {}
                PieceType::P | PieceType::R | PieceType::Q => return false,
                PieceType::N => minor_count += 1,
                PieceType::B => {
                    minor_count += 1;
                    let r = idx / 8;
                    let c = idx % 8;
                    bishop_colors.push((r + c) % 2 == 0);
                }
                _ => return false,
            }
        }
        if minor_count <= 1 {
            return true;
        }
        if minor_count == bishop_colors.len() && !bishop_colors.is_empty() {
            let first = bishop_colors[0];
            return bishop_colors.iter().all(|&b| b == first);
        }
        false
    }

    pub fn is_draw(&mut self) -> bool {
        self.halfmove >= 100
            || self.is_threefold_repetition()
            || self.is_insufficient_material()
            || self.is_stalemate()
    }

    pub fn is_game_over(&mut self) -> bool {
        !self.has_any_legal_move()
            || self.halfmove >= 100
            || self.is_threefold_repetition()
            || self.is_insufficient_material()
    }

    pub fn pgn(&self) -> String {
        let mut out = String::new();
        let mut move_num = 1u32;
        for (idx, entry) in self.undo_stack.iter().enumerate() {
            if idx > 0 {
                out.push(' ');
            }
            if entry.chess_move.color == PieceColor::W {
                out.push_str(&format!("{}. {}", move_num, entry.chess_move.san));
            } else {
                if idx == 0 {
                    out.push_str(&format!("{}... ", move_num));
                }
                out.push_str(&entry.chess_move.san);
                move_num += 1;
            }
        }
        out
    }

    pub fn from_pgn(pgn_text: &str) -> AppResult<(Self, Vec<(String, String)>)> {
        let normalized = pgn_text.replace("\r\n", "\n");
        let mut headers: Vec<(String, String)> = Vec::new();
        let mut body_lines: Vec<&str> = Vec::new();
        let mut in_headers = true;

        for line in normalized.lines() {
            let trimmed = line.trim();
            if in_headers && trimmed.starts_with('[') && trimmed.ends_with(']') {
                if let Some(space_idx) = trimmed[1..trimmed.len() - 1].find(|c: char| c.is_whitespace()) {
                    let key = trimmed[1..1 + space_idx].trim().to_string();
                    let rest = trimmed[1 + space_idx..trimmed.len() - 1].trim();
                    let val = rest.trim_matches('"').to_string();
                    headers.push((key, val));
                }
            } else {
                if !trimmed.is_empty() {
                    in_headers = false;
                }
                body_lines.push(line);
            }
        }

        let start_fen = headers
            .iter()
            .find(|(k, _)| k == "FEN")
            .map(|(_, v)| v.as_str());
        let mut board = if let Some(fen) = start_fen {
            Self::from_fen_unchecked(fen)?
        } else {
            Self::new()
        };

        let body_text = body_lines.join(" ");
        let tokens = tokenize_pgn_movetext(&body_text)?;
        for tok in tokens {
            board.make_san_move(&tok)?;
        }

        Ok((board, headers))
    }

    pub fn to_binary_snapshot(&mut self, eval_cp: i32) -> BoardBinarySnapshot {
        let mut bytes = [0u8; 72];
        for (i, cell) in self.squares.iter().enumerate() {
            if let Some(p) = cell {
                let c_bits = if p.color == PieceColor::W { 1u8 } else { 2u8 };
                bytes[i] = (c_bits << 4) | (p.piece_type.to_code() & 0x0F);
            }
        }
        bytes[64] = if self.turn == PieceColor::W { 0 } else { 1 };
        bytes[65] = self.castling.as_bitmask();
        bytes[66] = self.ep_square.unwrap_or(255);
        bytes[67] = if self.is_checkmate() {
            2
        } else if self.is_stalemate() {
            3
        } else if self.halfmove >= 100
            || self.is_threefold_repetition()
            || self.is_insufficient_material()
        {
            4
        } else if self.in_check() {
            1
        } else {
            0
        };
        let le = eval_cp.to_le_bytes();
        bytes[68..72].copy_from_slice(&le);
        BoardBinarySnapshot { bytes }
    }
}

fn tokenize_pgn_movetext(body: &str) -> AppResult<Vec<String>> {
    let mut cleaned = String::with_capacity(body.len());
    let chars: Vec<char> = body.chars().collect();
    let mut i = 0usize;
    let mut paren_depth = 0usize;

    while i < chars.len() {
        let ch = chars[i];
        if ch == '{' {
            i += 1;
            while i < chars.len() && chars[i] != '}' {
                i += 1;
            }
            if i < chars.len() {
                i += 1;
            }
            cleaned.push(' ');
            continue;
        }
        if ch == ';' {
            while i < chars.len() && chars[i] != '\n' {
                i += 1;
            }
            cleaned.push(' ');
            continue;
        }
        if ch == '(' {
            paren_depth += 1;
            i += 1;
            continue;
        }
        if ch == ')' {
            paren_depth = paren_depth.saturating_sub(1);
            i += 1;
            continue;
        }
        if paren_depth == 0 {
            cleaned.push(ch);
        }
        i += 1;
    }

    let mut moves = Vec::new();
    for raw in cleaned.split_whitespace() {
        if raw.starts_with('$') {
            continue;
        }
        if matches!(raw, "1-0" | "0-1" | "1/2-1/2" | "*") {
            break;
        }
        // Strip leading move number prefix e.g. "1." or "12..."
        let tok = if let Some(dot_pos) = raw.rfind('.') {
            let prefix = &raw[..dot_pos];
            if prefix.chars().all(|c| c.is_ascii_digit() || c == '.') {
                &raw[dot_pos + 1..]
            } else {
                raw
            }
        } else {
            raw
        };
        if tok.is_empty() {
            continue;
        }
        // Reject stray digits like "1"
        if tok.chars().all(|c| c.is_ascii_digit()) {
            continue;
        }
        moves.push(tok.to_string());
    }
    Ok(moves)
}

pub fn generate_chess960_fen_with_rng(rng: &mut FastRng) -> String {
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

    if squares.len() >= 3 {
        placement[squares[0]] = 'r';
        placement[squares[1]] = 'k';
        placement[squares[2]] = 'r';
    }

    let rank8: String = placement.iter().collect();
    let rank1: String = placement.iter().map(|c| c.to_ascii_uppercase()).collect();
    format!("{}/pppppppp/8/8/8/8/PPPPPPPP/{} w KQkq - 0 1", rank8, rank1)
}

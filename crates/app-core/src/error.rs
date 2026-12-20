use thiserror::Error;

#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum AppError {
    #[error("Invalid FEN string: {0}")]
    InvalidFen(String),

    #[error("Illegal move: {0}")]
    IllegalMove(String),

    #[error("Invalid square coordinate: {0}")]
    InvalidSquare(String),

    #[error("Invalid PGN input: {0}")]
    InvalidPgn(String),

    #[error("Invalid board configuration: {0}")]
    InvalidBoard(String),

    #[error("Game has already ended")]
    GameOver,

    #[error("Requested item not found: {0}")]
    NotFound(String),

    #[error("Internal concurrency lock error")]
    LockPoisoned,

    #[error("Serialization error: {0}")]
    Serialization(String),
}

pub type AppResult<T> = Result<T, AppError>;

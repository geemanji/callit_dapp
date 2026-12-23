#![no_std]
use soroban_sdk::{contract, contractimpl, contracterror, contracttype, symbol_short, Address, Env, Symbol};

// ── Storage key helpers ──────────────────────────────────────────────────────

#[contracttype]
pub enum DataKey {
    Admin,
    PredCount,
    Pred(u64),
    Stake(Address, u64),
}

// ── On-chain types ───────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone)]
pub struct Prediction {
    pub id: u64,
    pub question: Symbol,
    pub status: Symbol,
    pub outcome_count: u32,
    pub winning_outcome: u32, // u32::MAX means "none set"
}

#[contracttype]
#[derive(Clone)]
pub struct Stake {
    pub user: Address,
    pub prediction_id: u64,
    pub outcome_index: u32,
    pub amount: i128,
}

// ── Errors ───────────────────────────────────────────────────────────────────

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    Unauthorized = 3,
    PredictionNotFound = 4,
    PredictionNotOpen = 5,
    InvalidOutcome = 6,
    InvalidAmount = 7,
    InvalidOutcomeCount = 8,
}

// ── Contract ─────────────────────────────────────────────────────────────────

#[contract]
pub struct CallitContract;

#[contractimpl]
impl CallitContract {
    /// Set the admin. Can only be called once.
    pub fn initialize(env: Env, admin: Address) -> Result<(), Error> {
        if env.storage().persistent().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        env.storage().persistent().set(&DataKey::Admin, &admin);
        Ok(())
    }

    /// Admin creates a prediction. Returns the new prediction ID.
    pub fn create_prediction(
        env: Env,
        caller: Address,
        question: Symbol,
        outcome_count: u32,
    ) -> Result<u64, Error> {
        caller.require_auth();
        let admin: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)?;
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        if outcome_count < 2 || outcome_count > 8 {
            return Err(Error::InvalidOutcomeCount);
        }
        let id: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::PredCount)
            .unwrap_or(0u64)
            + 1;
        env.storage().persistent().set(&DataKey::PredCount, &id);
        let pred = Prediction {
            id,
            question,
            status: symbol_short!("open"),
            outcome_count,
            winning_outcome: u32::MAX,
        };
        env.storage().persistent().set(&DataKey::Pred(id), &pred);
        Ok(id)
    }

    /// Any caller places (or updates) a stake on an outcome.
    pub fn place_stake(
        env: Env,
        caller: Address,
        prediction_id: u64,
        outcome_index: u32,
        amount: i128,
    ) -> Result<(), Error> {
        caller.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let pred: Prediction = env
            .storage()
            .persistent()
            .get(&DataKey::Pred(prediction_id))
            .ok_or(Error::PredictionNotFound)?;
        if pred.status != symbol_short!("open") {
            return Err(Error::PredictionNotOpen);
        }
        if outcome_index >= pred.outcome_count {
            return Err(Error::InvalidOutcome);
        }
        let stake = Stake {
            user: caller.clone(),
            prediction_id,
            outcome_index,
            amount,
        };
        env.storage()
            .persistent()
            .set(&DataKey::Stake(caller, prediction_id), &stake);
        Ok(())
    }

    /// Admin settles a prediction by setting its winning outcome.
    pub fn settle_prediction(
        env: Env,
        caller: Address,
        prediction_id: u64,
        winning_outcome: u32,
    ) -> Result<(), Error> {
        caller.require_auth();
        let admin: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)?;
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        let mut pred: Prediction = env
            .storage()
            .persistent()
            .get(&DataKey::Pred(prediction_id))
            .ok_or(Error::PredictionNotFound)?;
        if pred.status != symbol_short!("open") {
            return Err(Error::PredictionNotOpen);
        }
        if winning_outcome >= pred.outcome_count {
            return Err(Error::InvalidOutcome);
        }
        pred.status = symbol_short!("settled");
        pred.winning_outcome = winning_outcome;
        env.storage()
            .persistent()
            .set(&DataKey::Pred(prediction_id), &pred);
        Ok(())
    }

    /// Read a prediction.
    pub fn get_prediction(env: Env, prediction_id: u64) -> Result<Prediction, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Pred(prediction_id))
            .ok_or(Error::PredictionNotFound)
    }

    /// Read a user's stake on a prediction, if any.
    pub fn get_stake(
        env: Env,
        user: Address,
        prediction_id: u64,
    ) -> Option<Stake> {
        env.storage()
            .persistent()
            .get(&DataKey::Stake(user, prediction_id))
    }
}

mod test;

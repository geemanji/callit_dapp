#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, Env, Symbol,
};

// ── Storage key helpers ──────────────────────────────────────────────────────

#[contracttype]
pub enum DataKey {
    Admin,
    PredCount,
    Pred(u64),
    Stake(Address, u64),
    Balance(Address),
    Pool(u64, u32),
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
    InsufficientBalance = 9,
    NotFinal = 10,
    NoStake = 11,
    AlreadyStaked = 12,
    Overflow = 13,
}

// ── Contract ─────────────────────────────────────────────────────────────────

#[contract]
pub struct CallitContract;

#[contractimpl]
impl CallitContract {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().persistent().set(&DataKey::Admin, &admin);
    }

    pub fn xlm(env: Env) -> Address {
        #[cfg(test)]
        if let Some(asset) = env.storage().instance().get(&symbol_short!("mock")) {
            return asset;
        }
        // XDR Asset::Native is the four-byte discriminant 0.
        env.deployer()
            .with_stellar_asset(soroban_sdk::Bytes::from_array(&env, &[0; 4]))
            .deployed_address()
    }

    pub fn balance(env: Env, user: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Balance(user))
            .unwrap_or(0)
    }

    pub fn deposit(env: Env, user: Address, amount: i128) -> Result<i128, Error> {
        user.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        soroban_sdk::token::Client::new(&env, &Self::xlm(env.clone())).transfer(
            &user,
            &env.current_contract_address(),
            &amount,
        );
        adjust(&env, user, amount)
    }

    pub fn withdraw(env: Env, user: Address, amount: i128) -> Result<i128, Error> {
        user.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let available = adjust(&env, user.clone(), -amount)?;
        soroban_sdk::token::Client::new(&env, &Self::xlm(env.clone())).transfer(
            &env.current_contract_address(),
            &user,
            &amount,
        );
        Ok(available)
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

    /// One funded position per user per prediction.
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
        if Self::get_stake(env.clone(), caller.clone(), prediction_id).is_some() {
            return Err(Error::AlreadyStaked);
        }
        adjust(&env, caller.clone(), -amount)?;
        let pool = Self::pool(env.clone(), prediction_id, outcome_index);
        env.storage().persistent().set(
            &DataKey::Pool(prediction_id, outcome_index),
            &pool.checked_add(amount).ok_or(Error::Overflow)?,
        );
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

    pub fn pool(env: Env, prediction_id: u64, outcome: u32) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Pool(prediction_id, outcome))
            .unwrap_or(0)
    }

    pub fn cancel(env: Env, prediction_id: u64) -> Result<(), Error> {
        let admin: Address = env
            .storage()
            .persistent()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)?;
        admin.require_auth();
        let mut pred = Self::get_prediction(env.clone(), prediction_id)?;
        if pred.status != symbol_short!("open") {
            return Err(Error::PredictionNotOpen);
        }
        pred.status = symbol_short!("cancelled");
        env.storage()
            .persistent()
            .set(&DataKey::Pred(prediction_id), &pred);
        Ok(())
    }

    pub fn claim(env: Env, user: Address, prediction_id: u64) -> Result<i128, Error> {
        user.require_auth();
        let pred = Self::get_prediction(env.clone(), prediction_id)?;
        if pred.status == symbol_short!("open") {
            return Err(Error::NotFinal);
        }
        let stake =
            Self::get_stake(env.clone(), user.clone(), prediction_id).ok_or(Error::NoStake)?;
        let winners = Self::pool(env.clone(), prediction_id, pred.winning_outcome);
        let payout = if winners == 0 {
            // Cancelled or no winning positions.
            stake.amount
        } else if stake.outcome_index != pred.winning_outcome {
            0
        } else {
            let mut total = 0i128;
            for i in 0..pred.outcome_count {
                total = total
                    .checked_add(Self::pool(env.clone(), prediction_id, i))
                    .ok_or(Error::Overflow)?;
            }
            // XLM supply fits in i64, so its square fits in i128.
            total.checked_mul(stake.amount).ok_or(Error::Overflow)? / winners
        };
        env.storage()
            .persistent()
            .remove(&DataKey::Stake(user.clone(), prediction_id));
        adjust(&env, user, payout)?;
        Ok(payout)
    }

    /// Read a prediction.
    pub fn get_prediction(env: Env, prediction_id: u64) -> Result<Prediction, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Pred(prediction_id))
            .ok_or(Error::PredictionNotFound)
    }

    /// Read a user's stake on a prediction, if any.
    pub fn get_stake(env: Env, user: Address, prediction_id: u64) -> Option<Stake> {
        env.storage()
            .persistent()
            .get(&DataKey::Stake(user, prediction_id))
    }
}

fn adjust(env: &Env, user: Address, delta: i128) -> Result<i128, Error> {
    let next = CallitContract::balance(env.clone(), user.clone())
        .checked_add(delta)
        .ok_or(Error::Overflow)?;
    if next < 0 {
        return Err(Error::InsufficientBalance);
    }
    env.storage()
        .persistent()
        .set(&DataKey::Balance(user), &next);
    Ok(next)
}

mod test;

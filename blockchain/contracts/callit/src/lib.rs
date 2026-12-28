#![no_std]
use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, xdr::ToXdr, Address, BytesN, Env,
};

// ── Storage key helpers ──────────────────────────────────────────────────────

#[contracttype]
pub enum DataKey {
    Authority,
    Stake(Address, u128),
    Balance(Address),
    Pool(u128, u32),
    PlatformFee(u128),
    Remaining(u128),
    Participant(u128, u32),
}

// ── On-chain types ───────────────────────────────────────────────────────────

#[contracttype]
#[derive(Clone)]
pub struct Stake {
    pub user: Address,
    pub prediction_id: u128,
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
    pub fn __constructor(env: Env, authority: BytesN<32>) {
        env.storage()
            .persistent()
            .set(&DataKey::Authority, &authority);
    }

    pub fn xlm(env: Env) -> Address {
        #[cfg(test)]
        if let Some(asset) = env
            .storage()
            .instance()
            .get(&soroban_sdk::symbol_short!("mock"))
        {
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

    /// One funded position per user per prediction.
    pub fn place_stake(
        env: Env,
        caller: Address,
        prediction_id: u128,
        outcome_index: u32,
        amount: i128,
        closes: u64,
        count: u32,
        signature: BytesN<64>,
    ) -> Result<(), Error> {
        caller.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if env.ledger().timestamp() >= closes {
            return Err(Error::PredictionNotOpen);
        }
        if outcome_index >= count {
            return Err(Error::InvalidOutcome);
        }
        verify(&env, prediction_id, closes, count, OPEN, signature)?;
        if Self::get_stake(env.clone(), caller.clone(), prediction_id).is_some() {
            return Err(Error::AlreadyStaked);
        }
        adjust(&env, caller.clone(), -amount)?;
        let pool = Self::pool(env.clone(), prediction_id, outcome_index);
        env.storage().persistent().set(
            &DataKey::Pool(prediction_id, outcome_index),
            &pool.checked_add(amount).ok_or(Error::Overflow)?,
        );
        let storage = env.storage().persistent();
        let key = DataKey::Remaining(prediction_id);
        let index: u32 = storage.get(&key).unwrap_or(0);
        storage.set(&DataKey::Participant(prediction_id, index), &caller);
        storage.set(&key, &index.checked_add(1).ok_or(Error::Overflow)?);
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

    /// Move an existing position without a second debit or settlement queue entry.
    pub fn change_pick(
        env: Env,
        caller: Address,
        prediction_id: u128,
        outcome_index: u32,
        closes: u64,
        count: u32,
        signature: BytesN<64>,
    ) -> Result<(), Error> {
        caller.require_auth();
        if env.ledger().timestamp() >= closes {
            return Err(Error::PredictionNotOpen);
        }
        verify(&env, prediction_id, closes, count, OPEN, signature)?;
        let mut stake =
            Self::get_stake(env.clone(), caller.clone(), prediction_id).ok_or(Error::NoStake)?;
        if outcome_index >= count || outcome_index == stake.outcome_index {
            return Err(Error::InvalidOutcome);
        }
        let previous = Self::pool(env.clone(), prediction_id, stake.outcome_index);
        if previous < stake.amount {
            return Err(Error::NoStake);
        }
        let next = Self::pool(env.clone(), prediction_id, outcome_index)
            .checked_add(stake.amount)
            .ok_or(Error::Overflow)?;
        let storage = env.storage().persistent();
        storage.set(
            &DataKey::Pool(prediction_id, stake.outcome_index),
            &(previous - stake.amount),
        );
        storage.set(&DataKey::Pool(prediction_id, outcome_index), &next);
        stake.outcome_index = outcome_index;
        storage.set(&DataKey::Stake(caller, prediction_id), &stake);
        Ok(())
    }

    pub fn pool(env: Env, prediction_id: u128, outcome: u32) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Pool(prediction_id, outcome))
            .unwrap_or(0)
    }

    pub fn platform_fee(env: Env, prediction_id: u128) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::PlatformFee(prediction_id))
            .unwrap_or(0)
    }

    /// Relay one signed result. The caller cannot choose the beneficiary.
    /// Returns -1 when the queue is empty, otherwise the credited amount.
    pub fn settle_next(
        env: Env,
        prediction_id: u128,
        closes: u64,
        count: u32,
        winner: u32,
        signature: BytesN<64>,
    ) -> Result<i128, Error> {
        if env.ledger().timestamp() < closes {
            return Err(Error::NotFinal);
        }
        if winner >= count && winner != VOID {
            return Err(Error::InvalidOutcome);
        }
        verify(&env, prediction_id, closes, count, winner, signature)?;
        let storage = env.storage().persistent();
        let key = DataKey::Remaining(prediction_id);
        let remaining: u32 = storage.get(&key).unwrap_or(0);
        if remaining == 0 {
            return Ok(-1);
        }
        let participant = DataKey::Participant(prediction_id, remaining - 1);
        let user: Address = storage.get(&participant).ok_or(Error::NoStake)?;
        storage.remove(&participant);
        storage.set(&key, &(remaining - 1));
        let stake =
            Self::get_stake(env.clone(), user.clone(), prediction_id).ok_or(Error::NoStake)?;
        let winners = Self::pool(env.clone(), prediction_id, winner);
        let payout = if winners == 0 {
            // Cancelled or no winning positions.
            stake.amount
        } else if stake.outcome_index != winner {
            0
        } else {
            let mut total = 0i128;
            for i in 0..count {
                total = total
                    .checked_add(Self::pool(env.clone(), prediction_id, i))
                    .ok_or(Error::Overflow)?;
            }
            // Record one fee per pool, independent of settlement order.
            let fee = total / 20;
            let fee_key = DataKey::PlatformFee(prediction_id);
            if !storage.has(&fee_key) {
                storage.set(&fee_key, &fee);
            }
            total -= fee;
            // XLM supply fits in i64, so its square fits in i128.
            total.checked_mul(stake.amount).ok_or(Error::Overflow)? / winners
        };
        env.storage()
            .persistent()
            .remove(&DataKey::Stake(user.clone(), prediction_id));
        adjust(&env, user, payout)?;
        Ok(payout)
    }

    /// Read a user's stake on a prediction, if any.
    pub fn get_stake(env: Env, user: Address, prediction_id: u128) -> Option<Stake> {
        env.storage()
            .persistent()
            .get(&DataKey::Stake(user, prediction_id))
    }
}

// A dedicated server key attests to immutable terms and the final result.
// Neither the question nor a market record is stored by the contract.
const OPEN: u32 = u32::MAX;
const VOID: u32 = u32::MAX - 1;
fn verify(
    env: &Env,
    id: u128,
    closes: u64,
    count: u32,
    decision: u32,
    signature: BytesN<64>,
) -> Result<(), Error> {
    if !(2..=8).contains(&count) {
        return Err(Error::InvalidOutcomeCount);
    }
    let key: BytesN<32> = env
        .storage()
        .persistent()
        .get(&DataKey::Authority)
        .ok_or(Error::NotInitialized)?;
    let message = (
        env.ledger().network_id(),
        env.current_contract_address(),
        id,
        closes,
        count,
        decision,
    )
        .to_xdr(env);
    env.crypto().ed25519_verify(&key, &message, &signature);
    Ok(())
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

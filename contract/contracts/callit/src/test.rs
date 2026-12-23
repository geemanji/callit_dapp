#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::Address as _,
    Env,
};

fn setup() -> (Env, CallitContractClient<'static>) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(CallitContract, ());
    let client = CallitContractClient::new(&env, &contract_id);
    (env, client)
}

#[test]
fn test_initialize() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    client.initialize(&admin);
    // Second call must fail
    let res = client.try_initialize(&admin);
    assert!(res.is_err());
}

#[test]
fn test_create_prediction() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    client.initialize(&admin);
    let id = client.create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &2u32);
    assert_eq!(id, 1u64);
    let pred = client.get_prediction(&1u64);
    assert_eq!(pred.id, 1u64);
    assert_eq!(pred.status, soroban_sdk::symbol_short!("open"));
    assert_eq!(pred.outcome_count, 2u32);
}

#[test]
fn test_place_and_get_stake() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    client.initialize(&admin);
    client.create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &2u32);
    client.place_stake(&user, &1u64, &0u32, &1_000_000i128);
    let stake = client.get_stake(&user, &1u64);
    assert!(stake.is_some());
    let s = stake.unwrap();
    assert_eq!(s.outcome_index, 0u32);
    assert_eq!(s.amount, 1_000_000i128);
}

#[test]
fn test_settle_prediction() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    client.initialize(&admin);
    client.create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &2u32);
    client.settle_prediction(&admin, &1u64, &1u32);
    let pred = client.get_prediction(&1u64);
    assert_eq!(pred.status, soroban_sdk::symbol_short!("settled"));
    assert_eq!(pred.winning_outcome, 1u32);
}

#[test]
#[should_panic]
fn test_unauthorized_create() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    let other = Address::generate(&env);
    client.initialize(&admin);
    // other is not the admin — must panic
    client.create_prediction(&other, &soroban_sdk::symbol_short!("q1"), &2u32);
}

#[test]
fn test_invalid_outcome_count() {
    let (env, client) = setup();
    let admin = Address::generate(&env);
    client.initialize(&admin);
    let res = client.try_create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &1u32);
    assert!(res.is_err());
    let res2 = client.try_create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &9u32);
    assert!(res2.is_err());
}

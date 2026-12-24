#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Env};

fn setup() -> (Env, CallitContractClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let contract_id = env.register(CallitContract, (admin.clone(),));
    let client = CallitContractClient::new(&env, &contract_id);
    let asset = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    assert_ne!(client.xlm(), asset);
    env.as_contract(&contract_id, || {
        env.storage().instance().set(&symbol_short!("mock"), &asset)
    });
    (env, client, admin)
}

fn fund(env: &Env, c: &CallitContractClient, user: &Address, amount: i128) {
    soroban_sdk::token::StellarAssetClient::new(env, &c.xlm()).mint(user, &amount);
    c.deposit(user, &amount);
}

#[test]
fn test_create_prediction() {
    let (_, client, admin) = setup();
    let id = client.create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &2u32);
    assert_eq!(id, 1u64);
    let pred = client.get_prediction(&1u64);
    assert_eq!(pred.id, 1u64);
    assert_eq!(pred.status, soroban_sdk::symbol_short!("open"));
    assert_eq!(pred.outcome_count, 2u32);
}

#[test]
fn test_place_and_get_stake() {
    let (env, client, admin) = setup();
    let user = Address::generate(&env);
    fund(&env, &client, &user, 1_000_000);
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
    let (_, client, admin) = setup();
    client.create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &2u32);
    client.settle_prediction(&admin, &1u64, &1u32);
    let pred = client.get_prediction(&1u64);
    assert_eq!(pred.status, soroban_sdk::symbol_short!("settled"));
    assert_eq!(pred.winning_outcome, 1u32);
}

#[test]
#[should_panic]
fn test_unauthorized_create() {
    let (env, client, _) = setup();
    let other = Address::generate(&env);
    // other is not the admin — must panic
    client.create_prediction(&other, &soroban_sdk::symbol_short!("q1"), &2u32);
}

#[test]
fn test_invalid_outcome_count() {
    let (_, client, admin) = setup();
    let res = client.try_create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &1u32);
    assert!(res.is_err());
    let res2 = client.try_create_prediction(&admin, &soroban_sdk::symbol_short!("q1"), &9u32);
    assert!(res2.is_err());
}

#[test]
fn escrow_and_withdrawal() {
    let (env, c, admin) = setup();
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let token = soroban_sdk::token::Client::new(&env, &c.xlm());
    let id = c.create_prediction(&admin, &symbol_short!("q"), &2);
    assert!(c.try_deposit(&a, &0).is_err());
    assert!(c.try_withdraw(&a, &-1).is_err());
    fund(&env, &c, &a, 100);
    fund(&env, &c, &b, 50);
    assert_eq!(token.balance(&c.address), 150);
    c.place_stake(&a, &id, &0, &90);
    c.place_stake(&b, &id, &1, &50);
    assert!(c.try_place_stake(&a, &id, &1, &1).is_err());
    assert!(c.try_withdraw(&a, &11).is_err());
    assert!(c.try_claim(&a, &id).is_err());
    assert!(c.try_settle_prediction(&b, &id, &1).is_err());
    c.settle_prediction(&admin, &id, &0);
    assert!(c.try_cancel(&id).is_err());
    assert_eq!(c.claim(&a, &id), 140);
    assert_eq!(c.claim(&b, &id), 0);
    assert!(c.try_claim(&a, &id).is_err());
    assert_eq!(c.withdraw(&a, &150), 0);
    assert_eq!(token.balance(&a), 150);
    assert_eq!(token.balance(&c.address), 0);
}

#[test]
fn refunds_and_auth() {
    let (env, c, admin) = setup();
    let a = Address::generate(&env);
    fund(&env, &c, &a, 10);
    for cancel in [false, true] {
        let id = c.create_prediction(&admin, &symbol_short!("q"), &2);
        assert!(c.try_place_stake(&a, &id, &0, &11).is_err());
        c.place_stake(&a, &id, &0, &10);
        if cancel {
            c.cancel(&id);
        } else {
            c.settle_prediction(&admin, &id, &1);
        }
        assert_eq!(c.claim(&a, &id), 10);
    }
    env.mock_auths(&[]);
    assert!(c.try_withdraw(&a, &10).is_err());
    assert_eq!(c.balance(&a), 10);
}

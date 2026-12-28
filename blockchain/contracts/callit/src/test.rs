#![cfg(test)]

extern crate std;
use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{symbol_short, testutils::Ledger};
fn proof(env: &Env, c: &CallitContractClient, id: u128, result: u32) -> BytesN<64> {
    let message = (
        env.ledger().network_id(),
        c.address.clone(),
        id,
        100u64,
        2u32,
        result,
    )
        .to_xdr(env);
    BytesN::from_array(
        env,
        &SigningKey::from_bytes(&[1; 32])
            .sign(&message.iter().collect::<std::vec::Vec<_>>())
            .to_bytes(),
    )
}
use soroban_sdk::{testutils::Address as _, Env};

#[test]
fn accepts_stellar_js_signed_terms() {
    let env = Env::default();
    env.ledger().with_mut(|l| {
        l.network_id = [
            206, 224, 48, 45, 89, 132, 77, 50, 189, 202, 145, 92, 130, 3, 221, 68, 179, 63, 187,
            126, 220, 25, 5, 30, 163, 122, 190, 223, 40, 236, 212, 114,
        ]
    });
    let address = Address::from_str(
        &env,
        "CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ",
    );
    let client = CallitContractClient::new(&env, &address);
    // Testnet vector from the JS SDK with UUID value 1 and the test authority.
    assert_eq!(
        proof(&env, &client, 1, OPEN),
        BytesN::from_array(
            &env,
            &[
                228, 213, 103, 163, 148, 189, 110, 20, 40, 127, 7, 143, 186, 176, 145, 27, 255, 27,
                165, 92, 237, 227, 141, 139, 115, 228, 175, 188, 135, 140, 183, 55, 44, 210, 171,
                211, 204, 113, 254, 99, 84, 70, 226, 254, 151, 186, 158, 86, 120, 143, 248, 200,
                26, 160, 152, 193, 104, 33, 120, 126, 211, 50, 203, 7
            ]
        )
    );
}

fn setup() -> (Env, CallitContractClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let contract_id = env.register(
        CallitContract,
        (BytesN::from_array(
            &env,
            &SigningKey::from_bytes(&[1; 32]).verifying_key().to_bytes(),
        ),),
    );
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
fn stake_requires_valid_terms_and_deadline() {
    let (env, c, _) = setup();
    let a = Address::generate(&env);
    fund(&env, &c, &a, 20);
    let sig = proof(&env, &c, 1, OPEN);
    assert!(c.try_place_stake(&a, &2, &0, &10, &100, &2, &sig).is_err());
    assert!(c.try_place_stake(&a, &1, &2, &10, &100, &2, &sig).is_err());
    assert!(c
        .try_place_stake(&a, &1, &0, &10, &100, &2, &proof(&env, &c, 1, 0))
        .is_err());
    env.ledger().set_timestamp(100);
    assert!(c.try_place_stake(&a, &1, &0, &10, &100, &2, &sig).is_err());
    assert_eq!(c.balance(&a), 20);
}

#[test]
fn escrow_and_withdrawal() {
    let (env, c, _) = setup();
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let token = soroban_sdk::token::Client::new(&env, &c.xlm());
    let id = 1u128;
    let sig = proof(&env, &c, id, OPEN);
    let result = proof(&env, &c, id, 0);
    assert!(c.try_deposit(&a, &0).is_err());
    assert!(c.try_withdraw(&a, &-1).is_err());
    fund(&env, &c, &a, 100);
    fund(&env, &c, &b, 50);
    assert_eq!(token.balance(&c.address), 150);
    c.place_stake(&a, &id, &0, &90, &100, &2, &sig);
    c.place_stake(&b, &id, &1, &50, &100, &2, &sig);
    assert!(c.try_place_stake(&a, &id, &1, &1, &100, &2, &sig).is_err());
    assert!(c.try_withdraw(&a, &11).is_err());
    assert!(c.try_settle_next(&id, &100, &2, &0, &result).is_err());
    env.ledger().set_timestamp(100);
    assert!(c.try_settle_next(&id, &100, &2, &1, &result).is_err());
    assert_eq!(c.settle_next(&id, &100, &2, &0, &result), 0);
    assert_eq!(c.settle_next(&id, &100, &2, &0, &result), 133);
    assert_eq!(c.platform_fee(&id), 7);
    assert_eq!(c.settle_next(&id, &100, &2, &0, &result), -1);
    assert_eq!(c.withdraw(&a, &143), 0);
    assert_eq!(token.balance(&a), 143);
    assert_eq!(token.balance(&c.address), 7);
}

#[test]
fn refunds_and_auth() {
    let (env, c, _) = setup();
    let a = Address::generate(&env);
    fund(&env, &c, &a, 10);
    for id in [1u128, 2] {
        let sig = proof(&env, &c, id, OPEN);
        assert!(c.try_place_stake(&a, &id, &0, &11, &100, &2, &sig).is_err());
        c.place_stake(&a, &id, &0, &10, &100, &2, &sig);
        let winner = if id == 1 { VOID } else { 1 };
        env.ledger().set_timestamp(100);
        assert_eq!(
            c.settle_next(&id, &100, &2, &winner, &proof(&env, &c, id, winner)),
            10
        );
        assert_eq!(c.platform_fee(&id), 0);
        env.ledger().set_timestamp(0);
    }
    env.mock_auths(&[]);
    assert!(c.try_withdraw(&a, &10).is_err());
    assert_eq!(c.balance(&a), 10);
}

#[test]
fn change_moves_one_position_until_close() {
    let (env, c, _) = setup();
    let a = Address::generate(&env);
    fund(&env, &c, &a, 20);
    let sig = proof(&env, &c, 1, OPEN);
    assert!(c.try_change_pick(&a, &1, &1, &100, &2, &sig).is_err());
    c.place_stake(&a, &1, &0, &10, &100, &2, &sig);
    c.change_pick(&a, &1, &1, &100, &2, &sig);
    assert_eq!(c.pool(&1, &0), 0);
    assert_eq!(c.pool(&1, &1), 10);
    assert_eq!(c.balance(&a), 10);
    assert!(c.try_change_pick(&a, &1, &1, &100, &2, &sig).is_err());
    env.ledger().set_timestamp(100);
    assert!(c.try_change_pick(&a, &1, &0, &100, &2, &sig).is_err());
    let result = proof(&env, &c, 1, 1);
    assert_eq!(c.settle_next(&1, &100, &2, &1, &result), 10);
    assert_eq!(c.settle_next(&1, &100, &2, &1, &result), -1);
}

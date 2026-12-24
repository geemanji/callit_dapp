# Callit XLM integration

Build from `blockchain/` with `stellar contract build`. Deploy a fresh instance
with constructor argument `--admin <address>`. The previous initialize call
is gone. Legacy unfunded stakes cannot be imported as funded positions.

## Wallet calls

Use integers in stroops (10,000,000 per XLM). Keep i128 amounts and u64 IDs
as bigint in TypeScript and decimal strings in JSON.

1. Read `xlm()` and check against the network's native asset contract.
2. Simulate `deposit(user, amount)`. Review the nested native transfer from
   the user to Callit. Sign the simulation's authorization tree and submit.
   Direct payments to the contract do not credit a user.
3. After successful confirmation read `balance(user)` for spendable funds.
   Both deposit and withdraw return the new available balance.
4. Call `withdraw(user, amount)` to pay the same authenticated address.
   To send funds elsewhere, transfer separately from that account.

For the local stellar-contracts multisig example use the account contract
address as user. Its signer and policy rules must authorize the Callit
invocation and any nested transfer. The fee payer may be a separate account.
Test with the actual account policy on testnet before enabling deposits.
Track submitted hashes through confirmation before retrying any transfer.

## Predictions

The admin calls `create_prediction(caller, question, outcome_count)` with
a short Symbol identifier and 2–8 outcomes. A user calls
`place_stake(caller, prediction_id, outcome_index, amount)` once, with a
zero-based outcome. The amount leaves their available balance immediately.

The admin calls `settle_prediction(caller, prediction_id, winning_outcome)`
or `cancel(prediction_id)`. Users call `claim(user, prediction_id)` once
to credit available funds. Cancellation and an empty winning pool refund
principal. Otherwise each winner receives floor(total × stake / winning pool).
Losers receive zero. Rounding dust stays in the contract. There is no fee.

The admin controls resolution. There is no independent betting cutoff,
oracle, dispute period or automatic timeout. An unavailable admin can leave
stakes locked. Resolve these product decisions before using real funds.

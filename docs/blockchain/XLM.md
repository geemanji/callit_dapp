# Callit XLM integration

## Testnet deployment

The apps use Stellar testnet exclusively. Test XLM has no monetary value.
The Callit contract is [CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ](https://lab.stellar.org/r/testnet/contract/CALHSMWRM7GTUWXHXY4TYTVY23O3FWBJKHAOQ4ZOW6SHAVIXWOY62RUQ).
The native asset is `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`.
Callit WASM SHA-256 is `ef8c14e32051f601fdf4744bf7274c7b439d1f4b4eeb0eae27befe23cfc0b5dc`.
q4w
- On web open Wallet, choose XLM, then connect Freighter with a funded testnet account.
- On iOS or Android open Wallet and select Open testnet wallet. For a new
  account request test XLM from Friendbot and refresh. The private key stays
  in Expo SecureStore on the device, scoped to the signed-in player. Clearing
  the key loses access. Password resets do not restore it.
- Optionally open the separate smart account on mobile. Fund it from the
  device account before depositing into Callit. The device account pays fees.
  Switching accounts changes the Callit balance and prediction positions.
- Enter an amount to deposit or withdraw, or load prediction ID 1 to try
  staking. Outcome 1 on screen is index 0 on-chain. Load the prediction again
  after settlement to claim. A claim credits Callit before withdrawal.

The on-chain ledger is keyed by Stellar address. Supabase authentication gates
the UI only. The chain does not enforce Callit membership. Neither NGN nor
database-backed markets, multiplayer sessions or quiz rounds are converted or
credited by a Stellar transaction. A catalog token using the same symbol is
not sufficient to identify this deployment.

## Operator checks

Run from the repo root in PowerShell with the authorized testnet identity.
The local CLI identity is `callit-testnet-admin`. Its private key is outside
the repository. The existing `callit` alias belongs to a separate deployment.

```powershell
./blockchain/testnet.ps1 -Action show -Id 1
./blockchain/testnet.ps1 -Action smoke
./blockchain/testnet.ps1 -Action create -Question Example -Outcomes 2
# Use the returned ID for one of the two final actions.
./blockchain/testnet.ps1 -Action settle -Id $id -Winner 0
./blockchain/testnet.ps1 -Action cancel -Id $id
```

From `mobile/`, `bun run scripts/stellar-smoke.ts` creates a temporary
Friendbot-funded account, verifies deposits and withdrawals down to one
stroop, provisions a smart account and repeats the transfer checks. Use
testnet only. The script discards the temporary signing key on exit.

The smart account uses the local stellar-contracts clone at
`2aedba571991ca2f13056146ef51ab73bb46f58d`, specifically the
`multisig-account-example` and `multisig-ed25519-verifier-example` packages.
The default rule (ID 0) has one external Ed25519 signer and no extra policies.
Multiple signers, passkeys and social recovery require additional configuration
and signing flows. See `mobile/lib/stellar-smart.ts` for the deployed verifier,
account WASM hash, and authorization tree validation.

After a network reset, redeploy Callit, upload the account WASM and deploy the
verifier again. Update the IDs in the client and operator script before use.
Verify stored smart account addresses and pending receipts against the new
deployment. If an RPC request times out, check the transaction hash before
retrying. The client records pending Callit invocations locally per address.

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

For the local stellar-contracts example use the account contract address as
user. Its signer and policy rules must authorize the Callit invocation and
any nested transfer. The fee payer may be a separate account.

## Predictions

Each new stake records its beneficiary on chain. A final market result queues a settlement job in the same database transaction. After closing, the worker relays the signed result to `settle_next`. The contract selects the next recorded staker and credits their Callit balance once. A cancelled market or empty winning pool refunds principal. Otherwise each winner receives floor(total × stake / winning pool).

### Rollout

1. Stop new stakes on the previous contract and finish its outstanding claims before retiring the old client. Existing stakes have no participant index and cannot be processed by the new worker. Preserve access to old balances.
2. Deploy the new contract with the market signing public key. Set the same network and contract ID in web, mobile and the worker. Apply `20261226091000_stellar_settlements.sql` before accepting new stakes.
3. Give the worker the web server's Supabase and Stellar settings, including `STELLAR_MARKET_SIGNING_SECRET`, and a separate funded fee payer in `STELLAR_SETTLEMENT_FEE_SECRET`. Keep both secrets server-side.
4. Run one instance of the [cron server](../../cron-server/README.md) with `STELLAR_SETTLEMENTS=enabled`. It checks for due markets every minute by default. Each run selects up to 20 due markets and processes up to 10 positions per market. Failed jobs become eligible after five minutes. Monitor overdue rows with no `completed_at` and check RPC availability, archived storage and the fee payer balance. Verify a win and refund on testnet before enabling production stakes.

import {
  Address,
  Asset,
  authorizeEntry,
  BASE_FEE,
  Contract,
  StrKey,
  hash,
  Keypair,
  nativeToScVal,
  Operation,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk/base";
import { Server } from "@stellar/stellar-sdk/rpc";
import { contractId, network, type Signer } from "./stellar";

// OpenZeppelin stellar-contracts 2aedba5, multisig-smart-account example.
// Rule 0 uses an external device key or a delegated wallet signer.
import { stellar } from "./stellar-config";
const { verifier, accountHash } = stellar;
const native = Asset.native().contractId(network);
const val = xdr.ScVal;
const addr = (value: string) => Address.fromString(value).toScVal();
const external = (key: Keypair) =>
  val.scvVec([
    val.scvSymbol("External"),
    addr(verifier),
    val.scvBytes(key.rawPublicKey()),
  ]);
function fields(record: Record<string, xdr.ScVal>) {
  return val.scvMap(
    Object.keys(record)
      .sort()
      .map(
        (key) =>
          new xdr.ScMapEntry({ key: val.scvSymbol(key), val: record[key]! }),
      ),
  );
}

function invocation(
  target: string,
  method: string,
  args: xdr.ScVal[],
  subInvocations: xdr.SorobanAuthorizedInvocation[] = [],
) {
  const call = new xdr.InvokeContractArgs({
    contractAddress: Address.fromString(target).toScAddress(),
    functionName: method,
    args,
  });
  return new xdr.SorobanAuthorizedInvocation({
    function:
      xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        call,
      ),
    subInvocations,
  });
}
const delegated = (source: string) =>
  val.scvVec([val.scvSymbol("Delegated"), addr(source)]);
export function smartSigner(address: string, key: Keypair): Signer {
  return accountSigner(
    address,
    {
      address: key.publicKey(),
      async sign(tx) {
        tx.sign(key);
        return tx.toXDR();
      },
    },
    key,
  );
}
export function accountSigner(
  address: string,
  owner: Signer,
  key?: Keypair,
): Signer {
  return {
    address,
    source: owner.address,
    sign: owner.sign,
    async authorize(method, args, entry, expiry) {
      // Never sign additional invocations introduced by an RPC response.
      const children =
        method === "deposit"
          ? [
              invocation(native, "transfer", [
                addr(address),
                addr(contractId),
                args[1]!,
              ]),
            ]
          : [];
      const transfer = method === "transfer";
      const credentials =
        entry.credentials.type === "sorobanCredentialsAddressV2"
          ? entry.credentials.addressV2
          : entry.credentials.type === "sorobanCredentialsAddress"
            ? entry.credentials.address
            : null;
      if (
        !credentials ||
        Address.fromScAddress(credentials.address).toString() !== address
      )
        throw Error("Unexpected account authorization.");
      const expected = invocation(
        transfer ? native : contractId,
        method,
        args,
        children,
      ).toXdr();
      const actual = entry.rootInvocation.toXdr();
      if (
        expected.length !== actual.length ||
        expected.some((b, i) => b !== actual[i])
      )
        throw Error("Unexpected authorization tree.");
      const rules = val.scvVec([
        val.scvU32(0),
        ...children.map(() => val.scvU32(0)),
      ]);
      const extra: xdr.SorobanAuthorizationEntry[] = [];
      const authorized = await authorizeEntry(
        entry,
        async (_, payload) => {
          const preimage = fields({
            account: addr(address),
            context_rule_ids: rules,
            signature_payload: val.scvBytes(payload),
          });
          if (!key) {
            extra.push(
              new xdr.SorobanAuthorizationEntry({
                credentials:
                  xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
                rootInvocation: invocation(address, "__check_auth", [preimage]),
              }),
            );
          }
          const signature = key
            ? key.sign(hash(preimage.toXdr()))
            : new Uint8Array(0);
          const signers = val.scvMap([
            new xdr.ScMapEntry({
              key: key ? external(key) : delegated(owner.address),
              val: val.scvBytes(signature),
            }),
          ]);
          return {
            signatureScVal: fields({ context_rule_ids: rules, signers }),
            address,
          };
        },
        expiry,
        network,
      );
      return [authorized, ...extra];
    },
  };
}

export async function provisionSmartAccount(
  owner: Signer,
  key?: Keypair,
  deploy = true,
) {
  const rpc = new Server(stellar.rpcUrl, {
    timeout: 20000,
  });
  const publicKey = Keypair.fromPublicKey(owner.address).rawPublicKey();
  const salt = hash(key ? publicKey : hash(publicKey));
  const address = Address.fromString(owner.address);
  const contractIdPreimage =
    xdr.ContractIdPreimage.contractIdPreimageFromAddress(
      new xdr.ContractIdPreimageFromAddress({
        address: address.toScAddress(),
        salt,
      }),
    );
  const id = StrKey.encodeContract(
    hash(
      xdr.HashIdPreimage.envelopeTypeContractId(
        new xdr.HashIdPreimageContractId({
          networkId: hash(Uint8Array.from(network, (c) => c.charCodeAt(0))),
          contractIdPreimage,
        }),
      ).toXdr(),
    ),
  );
  const existing = await rpc.getLedgerEntries(new Contract(id).getFootprint());
  if (existing.entries.length) return id;
  if (!deploy) throw Error("Set up your smart account in Wallet first.");
  const op = Operation.createCustomContract({
    address,
    salt,
    wasmHash: Uint8Array.from(accountHash.match(/../g)!, (x) =>
      parseInt(x, 16),
    ),
    constructorArgs: [
      nativeToScVal("Callit"),
      val.scvVec([key ? external(key) : delegated(owner.address)]),
      val.scvMap([]),
    ],
  });
  const source = await rpc.getAccount(owner.address);
  const tx = await rpc.prepareTransaction(
    new TransactionBuilder(source, {
      fee: BASE_FEE,
      networkPassphrase: network,
    })
      .addOperation(op)
      .setTimeout(120)
      .build(),
  );
  const signed = TransactionBuilder.fromXDR(await owner.sign(tx), network);
  if (
    !signed.signatures.length ||
    tx.hash().some((b, i) => b !== signed.hash()[i])
  )
    throw Error("Unexpected deployment transaction.");
  const sent = await rpc.sendTransaction(signed);
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE")
    throw Error("Smart account deployment rejected.");
  if ((await rpc.pollTransaction(sent.hash)).status !== "SUCCESS")
    throw Error("Smart account setup is unconfirmed. Reopen Wallet to check before retrying.");
  return id;
}

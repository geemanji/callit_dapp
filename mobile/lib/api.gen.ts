// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AnswerRoundInput {
  id: string;
  pickedIndex: number | null;
}
export interface AnswerRoundOutput {
  status: "won" | "lost" | "__unknown__";
  correctIndex: number;
  payoutCents: number;
  balanceCents: number;
}
/** Settles a quiz call. A null pick means the clock ran out. */
export function answerRound(input: AnswerRoundInput): Promise<AnswerRoundOutput> {
  const { id, ...rest } = input;
  return api.post<AnswerRoundOutput>(`/api/public/rounds/${encodeURIComponent(String(id))}/answer`, rest).then((data) => _knownEnums(data, {"props":{"status":{"enum":["won","lost"]}}}) as AnswerRoundOutput);
}

export interface AnswerSessionQuestionInput {
  id: string;
  index: number;
  pickedIndex: number | null;
}
export interface AnswerSessionQuestionOutput {
  correct: boolean;
  correctIndex: number;
}
/** Answers the player's current session question. A null pick means the clock ran out. */
export function answerSessionQuestion(input: AnswerSessionQuestionInput): Promise<AnswerSessionQuestionOutput> {
  const { id, ...rest } = input;
  return api.post<AnswerSessionQuestionOutput>(`/api/public/sessions/${encodeURIComponent(String(id))}/answer`, rest);
}

export interface AssetOperationInput {
  assetId: string;
  method: "GET" | "POST";
  path: string;
  params: {
    [k: string]: unknown | undefined;
  };
}
export interface AssetOperationOutput {
  assetId: string;
  data: {
    [k: string]: unknown | undefined;
  };
}
export function assetOperation(input: AssetOperationInput): Promise<AssetOperationOutput> {
  return api.post<AssetOperationOutput>(`/api/public/assets`, input);
}

export interface CreateMarketInput {
  topic:
    | "football"
    | "basketball"
    | "music"
    | "movies"
    | "science"
    | "history"
    | "geography"
    | "tech"
    | "crypto"
    | "general";
  question: string;
  /**
   * @minItems 2
   * @maxItems 4
   */
  options: string[];
  closesAt: string;
}
export interface CreateMarketOutput {
  id: string;
}
/** Staff add a future-event question. */
export function createMarket(input: CreateMarketInput): Promise<CreateMarketOutput> {
  return api.post<CreateMarketOutput>(`/api/public/markets`, input);
}

export interface CreateSessionInput {
  topic: string;
  stakeCents: number;
  publicRoom?: boolean;
  funding: "creator" | "each";
}
export interface CreateSessionOutput {
  id: string;
}
/** Opens a session and takes the stake from the creator's wallet. */
export function createSession(input: CreateSessionInput): Promise<CreateSessionOutput> {
  return api.post<CreateSessionOutput>(`/api/public/sessions`, input);
}

export interface DepositFundsInput {
  amountCents: number;
}
export interface DepositFundsOutput {
  balanceCents: number;
}
export function depositFunds(input: DepositFundsInput): Promise<DepositFundsOutput> {
  return api.post<DepositFundsOutput>(`/api/public/wallet/deposit`, input);
}

export interface GetFeatureFlagsOutput {
  flags: {
    [k: string]: boolean | undefined;
  };
}
/** All feature flags (public — no auth required). */
export function getFeatureFlags(): Promise<GetFeatureFlagsOutput> {
  return api.get<GetFeatureFlagsOutput>(`/api/public/features`);
}

export interface GetLeaderboardInput {
  period: "week" | "all";
}
export interface GetLeaderboardOutput {
  entries: {
    rank: number;
    name: string;
    wonCents: number;
    correct: number;
    played: number;
    isMe: boolean;
  }[];
}
/** Players ranked by what their calls have won, this week or all time. */
export function getLeaderboard(input: GetLeaderboardInput): Promise<GetLeaderboardOutput> {
  return api.get<GetLeaderboardOutput>(`/api/public/leaderboard` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetMeOutput {
  id: string;
  displayName: string;
  email: string;
  topics: string[];
  balanceCents: number;
  played: number;
  correct: number;
  wonCents: number;
  sessionsWon: number;
  isStaff: boolean;
  topicCatalog: {
    id: string;
    name: string;
  }[];
}
/** The signed-in player's profile, balance and totals. */
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface GetSessionInput {
  id: string;
}
export interface GetSessionOutput {
  id: string;
  code: string;
  topic: string;
  stakeCents: number;
  funding: "creator" | "each" | "__unknown__";
  status: "lobby" | "live" | "finished" | "cancelled" | "__unknown__";
  potCents: number;
  questionCount: number;
  isCreator: boolean;
  finished: boolean;
  question: {
    index: number;
    question: string;
    options: string[];
    secondsLeft: number;
  } | null;
  players: {
    name: string;
    score: number;
    finished: boolean;
    isMe: boolean;
    isHost: boolean;
    payoutCents: number;
  }[];
  invites: string[];
}
/** A session as one of its players sees it; while it is live this also deals their next question. */
export function getSession(input: GetSessionInput): Promise<GetSessionOutput> {
  const { id, ...rest } = input;
  return api.get<GetSessionOutput>(`/api/public/sessions/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"funding":{"enum":["creator","each"]},"status":{"enum":["lobby","live","finished","cancelled"]}}}) as GetSessionOutput);
}

export interface GetWalletOutput {
  balanceCents: number;
  transactions: {
    id: string;
    kind: string;
    amountCents: number;
    note: string | null;
    createdAt: string;
  }[];
}
/** The player's balance and latest wallet activity. */
export function getWallet(): Promise<GetWalletOutput> {
  return api.get<GetWalletOutput>(`/api/public/wallet`);
}

export interface InviteToSessionInput {
  id: string;
  email: string;
}
export interface InviteToSessionOutput {
  invited: boolean;
  emailSent?: boolean;
}
/** The creator invites someone by email; the invite shows in callit when they sign in with that address. */
export function inviteToSession(input: InviteToSessionInput): Promise<InviteToSessionOutput> {
  const { id, ...rest } = input;
  return api.post<InviteToSessionOutput>(`/api/public/sessions/${encodeURIComponent(String(id))}/invites`, rest);
}

export interface JoinSessionInput {
  code: string;
}
export interface JoinSessionOutput {
  id: string;
}
/** Joins a session by its code; takes the stake when every player pays in. */
export function joinSession(input: JoinSessionInput): Promise<JoinSessionOutput> {
  return api.post<JoinSessionOutput>(`/api/public/sessions/join`, input);
}

export interface LeaveSessionInput {
  id: string;
}
export interface LeaveSessionOutput {
  left: boolean;
}
/** Leaves a session before it starts and returns the stake; the creator leaving cancels it for everyone. */
export function leaveSession(input: LeaveSessionInput): Promise<LeaveSessionOutput> {
  const { id, ...rest } = input;
  return api.post<LeaveSessionOutput>(`/api/public/sessions/${encodeURIComponent(String(id))}/leave`, rest);
}

export interface ListAssetWalletsOutput {
  assets: {
    id: string;
    symbol: string;
    decimals: number;
    minStake: string;
    maxStake: string;
    balance: string;
  }[];
}
export function listAssetWallets(): Promise<ListAssetWalletsOutput> {
  return api.get<ListAssetWalletsOutput>(`/api/public/assets`);
}

export interface ListMarketsOutput {
  isStaff: boolean;
  markets: {
    id: string;
    topic: string;
    question: string;
    closesAt: string;
    status: "open" | "closed" | "settled" | "void" | "__unknown__";
    resultIndex: number | null;
    poolCents: number;
    myPayoutCents: number;
    options: {
      label: string;
      poolCents: number;
      myStakeCents: number;
    }[];
  }[];
}
/** Future-event questions open for calls, and the ones the player has a stake on. */
export function listMarkets(): Promise<ListMarketsOutput> {
  return api.get<ListMarketsOutput>(`/api/public/markets`).then((data) => _knownEnums(data, {"props":{"markets":{"items":{"props":{"status":{"enum":["open","closed","settled","void"]}}}}}}) as ListMarketsOutput);
}

export interface ListRoundsOutput {
  rounds: {
    id: string;
    topic: string;
    stakeCents: number;
    status: "open" | "won" | "lost" | "__unknown__";
    payoutCents: number;
    startedAt: string;
  }[];
}
/** The player's latest quiz calls. */
export function listRounds(): Promise<ListRoundsOutput> {
  return api.get<ListRoundsOutput>(`/api/public/rounds`).then((data) => _knownEnums(data, {"props":{"rounds":{"items":{"props":{"status":{"enum":["open","won","lost"]}}}}}}) as ListRoundsOutput);
}

export interface ListSessionsOutput {
  publicRooms?: {
    code: string;
    topic: string;
    hostName: string;
    players: number;
    stakeCents: number;
    funding: "creator" | "each" | "__unknown__";
  }[];
  sessions: {
    id: string;
    code: string;
    topic: string;
    stakeCents: number;
    funding: "creator" | "each" | "__unknown__";
    status: "lobby" | "live" | "finished" | "__unknown__";
    potCents: number;
    players: number;
    isCreator: boolean;
    payoutCents: number;
  }[];
  invites: {
    code: string;
    topic: string;
    stakeCents: number;
    funding: "creator" | "each" | "__unknown__";
    hostName: string;
  }[];
}
/** Sessions the player is in, and sessions they have been invited to by email. */
export function listSessions(): Promise<ListSessionsOutput> {
  return api.get<ListSessionsOutput>(`/api/public/sessions`).then((data) => _knownEnums(data, {"props":{"publicRooms":{"items":{"props":{"funding":{"enum":["creator","each"]}}}},"sessions":{"items":{"props":{"funding":{"enum":["creator","each"]},"status":{"enum":["lobby","live","finished"]}}}},"invites":{"items":{"props":{"funding":{"enum":["creator","each"]}}}}}}) as ListSessionsOutput);
}

export interface ListStaffTransactionsInput {
  filter: "ledger" | "deposit" | "withdrawal" | "pending";
  page: number;
}
export interface ListStaffTransactionsOutput {
  rows: {
    id: string;
    player: string;
    playerId: string;
    note: string | null;
    kind: string;
    amountKobo: number;
    createdAt: string;
    reference: string | null;
  }[];
  hasMore: boolean;
  domain: ("test" | "live" | "__unknown__") | null;
}
export function listStaffTransactions(input: ListStaffTransactionsInput): Promise<ListStaffTransactionsOutput> {
  return api.get<ListStaffTransactionsOutput>(`/api/public/staff/transactions` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"domain":{"anyOf":{"string":{"enum":["test","live"]}}}}}) as ListStaffTransactionsOutput);
}

export interface OpenSportsbookOutput {
  connected: boolean;
  url: string | null;
  practice: boolean;
}
/** A link that opens Hub88's sportsbook for the signed-in player. */
export function openSportsbook(): Promise<OpenSportsbookOutput> {
  return api.post<OpenSportsbookOutput>(`/api/public/sportsbook`);
}

export interface PendingPaystackDepositsOutput {
  deposits: {
    reference: string;
    amount_kobo: number;
    created_at: string;
  }[];
}
export function pendingPaystackDeposits(): Promise<PendingPaystackDepositsOutput> {
  return api.get<PendingPaystackDepositsOutput>(`/api/public/paystack`);
}

export interface PreviewSessionInput {
  code: string;
}
export interface PreviewSessionOutput {
  id: string;
  code: string;
  topic: string;
  stakeCents: number;
  funding: "creator" | "each" | "__unknown__";
  status: "lobby" | "live" | "finished" | "cancelled" | "__unknown__";
  hostName: string;
  players: number;
  joined: boolean;
}
/** What a session costs and who hosts it, shown before a player joins by code. */
export function previewSession(input: PreviewSessionInput): Promise<PreviewSessionOutput> {
  return api.get<PreviewSessionOutput>(`/api/public/sessions/preview` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"funding":{"enum":["creator","each"]},"status":{"enum":["lobby","live","finished","cancelled"]}}}) as PreviewSessionOutput);
}

export interface SettleMarketInput {
  id: string;
  resultIndex: number | null;
}
export interface SettleMarketOutput {
  settled: boolean;
}
/** Staff enter the result and the pool is paid out; a null result cancels the question and returns every stake. */
export function settleMarket(input: SettleMarketInput): Promise<SettleMarketOutput> {
  const { id, ...rest } = input;
  return api.post<SettleMarketOutput>(`/api/public/markets/${encodeURIComponent(String(id))}/settle`, rest);
}

export interface StakeOnMarketInput {
  id: string;
  optionIndex: number;
  stakeCents: number;
}
export interface StakeOnMarketOutput {
  balanceCents: number;
}
/** Stakes on one outcome of a future-event question. */
export function stakeOnMarket(input: StakeOnMarketInput): Promise<StakeOnMarketOutput> {
  const { id, ...rest } = input;
  return api.post<StakeOnMarketOutput>(`/api/public/markets/${encodeURIComponent(String(id))}/stake`, rest);
}

export interface StartPaystackDepositInput {
  amountCents: number;
}
export interface StartPaystackDepositOutput {
  url: string;
}
export function startPaystackDeposit(input: StartPaystackDepositInput): Promise<StartPaystackDepositOutput> {
  return api.post<StartPaystackDepositOutput>(`/api/public/paystack`, input);
}

export interface StartRoundInput {
  topic:
    | "football"
    | "basketball"
    | "music"
    | "movies"
    | "science"
    | "history"
    | "geography"
    | "tech"
    | "crypto"
    | "general";
  stakeCents: number;
}
export interface StartRoundOutput {
  id: string;
  topic: string;
  question: string;
  options: string[];
  difficulty: string;
  multiplier: number;
  stakeCents: number;
  seconds: number;
}
/** Takes the stake and deals one unseen question on the topic; the clock starts now. */
export function startRound(input: StartRoundInput): Promise<StartRoundOutput> {
  return api.post<StartRoundOutput>(`/api/public/rounds`, input);
}

export interface StartSessionInput {
  id: string;
}
export interface StartSessionOutput {
  started: boolean;
}
/** The creator starts the session: questions on its topic are written and every player's clock can begin. */
export function startSession(input: StartSessionInput): Promise<StartSessionOutput> {
  const { id, ...rest } = input;
  return api.post<StartSessionOutput>(`/api/public/sessions/${encodeURIComponent(String(id))}/start`, rest);
}

export interface StellarStakeTermsInput {
  id: string;
}
export interface StellarStakeTermsOutput {
  id: string;
  closes: number;
  count: number;
  decision: number;
  signature: string;
}
export function stellarStakeTerms(input: StellarStakeTermsInput): Promise<StellarStakeTermsOutput> {
  return api.get<StellarStakeTermsOutput>(`/api/public/markets/stellar` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface UpdateProfileInput {
  displayName?: string;
  /**
   * @maxItems 10
   */
  topics?: (
    "football" | "basketball" | "music" | "movies" | "science" | "history" | "geography" | "tech" | "crypto" | "general"
  )[];
}
export interface UpdateProfileOutput {
  id: string;
  displayName: string;
  email: string;
  topics: string[];
  balanceCents: number;
  played: number;
  correct: number;
  wonCents: number;
  sessionsWon: number;
  isStaff: boolean;
  topicCatalog: {
    id: string;
    name: string;
  }[];
}
/** Changes the player's display name or favourite topics. */
export function updateProfile(input: UpdateProfileInput = {}): Promise<UpdateProfileOutput> {
  return api.patch<UpdateProfileOutput>(`/api/public/me`, input);
}

export interface VerifyPaystackDepositInput {
  reference: string;
}
export interface VerifyPaystackDepositOutput {
  credited: boolean;
}
export function verifyPaystackDeposit(input: VerifyPaystackDepositInput): Promise<VerifyPaystackDepositOutput> {
  return api.post<VerifyPaystackDepositOutput>(`/api/public/paystack/verify`, input);
}

export interface VerifyStaffDepositInput {
  reference: string;
}
export interface VerifyStaffDepositOutput {
  credited: boolean;
}
export function verifyStaffDeposit(input: VerifyStaffDepositInput): Promise<VerifyStaffDepositOutput> {
  return api.post<VerifyStaffDepositOutput>(`/api/public/staff/transactions`, input);
}

export interface WithdrawalOptionsOutput {
  banks: {
    name: string;
    code: string;
  }[];
  domain: "test" | "live" | "__unknown__";
  latest: {
    reference: string;
    amountCents: number;
    status: "pending" | "success" | "failed" | "reversed" | "__unknown__";
  } | null;
}
export function withdrawalOptions(): Promise<WithdrawalOptionsOutput> {
  return api.get<WithdrawalOptionsOutput>(`/api/public/wallet/withdraw`).then((data) => _knownEnums(data, {"props":{"domain":{"enum":["test","live"]},"latest":{"anyOf":{"object":{"props":{"status":{"enum":["pending","success","failed","reversed"]}}}}}}}) as WithdrawalOptionsOutput);
}

export interface WithdrawFundsInput {
  amountCents: number;
  bankCode?: string;
  accountNumber?: string;
  reference?: string;
}
export interface WithdrawFundsOutput {
  balanceCents: number;
  reference: string;
  accountName?: string;
  status: "review" | "pending" | "success" | "failed" | "reversed" | "__unknown__";
}
export function withdrawFunds(input: WithdrawFundsInput): Promise<WithdrawFundsOutput> {
  return api.post<WithdrawFundsOutput>(`/api/public/wallet/withdraw`, input).then((data) => _knownEnums(data, {"props":{"status":{"enum":["review","pending","success","failed","reversed"]}}}) as WithdrawFundsOutput);
}

// Hub88 Operator API client (https://docs.hub88.io). Server-only: it reads the operator's private key.
// Every request body is signed with RSA-SHA256 and sent base64-encoded in X-Hub88-Signature.

const STAGING_URL = "https://api.server1.ih.testenv.io";

export interface Hub88Config {
  apiUrl: string;
  operatorId: number;
  privateKey: string;
  sportsbookGameCode: string | null;
}

/** The Hub88 settings from the project's secrets, or null while the keys are not saved yet. */
export function hub88Config(): Hub88Config | null {
  const operatorId = Number(process.env["HUB88_OPERATOR_ID"]);
  const privateKey = process.env["HUB88_PRIVATE_KEY"];
  if (!privateKey || !Number.isInteger(operatorId) || operatorId <= 0) return null;
  return {
    apiUrl: (process.env["HUB88_API_URL"] || STAGING_URL).replace(/\/+$/, ""),
    operatorId,
    privateKey,
    sportsbookGameCode: process.env["HUB88_SPORTSBOOK_GAME_CODE"] || null,
  };
}

function derLength(length: number): number[] {
  if (length < 0x80) return [length];
  const bytes: number[] = [];
  for (let rest = length; rest > 0; rest >>= 8) bytes.unshift(rest & 0xff);
  return [0x80 | bytes.length, ...bytes];
}

/** The key as PKCS#8 DER, which Web Crypto imports; `openssl genrsa` can write PKCS#1 ("RSA PRIVATE KEY"). */
export function privateKeyToPkcs8(pem: string): Uint8Array<ArrayBuffer> {
  const pkcs1 = /BEGIN RSA PRIVATE KEY/.test(pem);
  const base64 = pem
    .replace(/\\n/g, "\n")
    .replace(/-----[A-Z ]+-----/g, "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  if (!pkcs1) return der;
  const version = [0x02, 0x01, 0x00];
  const rsaEncryption = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const key = [0x04, ...derLength(der.length), ...der];
  const body = [...version, ...rsaEncryption, ...key];
  return Uint8Array.from([0x30, ...derLength(body.length), ...body]);
}

/** The base64 RSA-SHA256 signature of the exact request body. */
export async function signBody(body: string, privateKeyPem: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    privateKeyToPkcs8(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body));
  let binary = "";
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export class Hub88Error extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`Hub88 answered ${status}`);
  }
}

async function hub88Post<T>(config: Hub88Config, path: string, payload: Record<string, unknown>): Promise<T> {
  // The signature covers these exact bytes, so the body is serialised once.
  const body = JSON.stringify({ ...payload, operator_id: config.operatorId });
  const response = await fetch(`${config.apiUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub88-Signature": await signBody(body, config.privateKey) },
    body,
  });
  const text = await response.text();
  if (!response.ok) throw new Hub88Error(response.status, text.slice(0, 300));
  return JSON.parse(text) as T;
}

interface Hub88Game {
  game_code: string;
  category: string;
  enabled: boolean;
}

/** Hub88 lists its sportsbook as a game in the "Sportsbook" category. */
export function pickSportsbook(games: Hub88Game[]): string | null {
  return games.find((game) => game.enabled && game.category === "Sportsbook")?.game_code ?? null;
}

/** The game code of the operator's sportsbook: the saved one, else the first enabled Sportsbook game. */
export async function sportsbookGameCode(config: Hub88Config): Promise<string | null> {
  if (config.sportsbookGameCode) return config.sportsbookGameCode;
  return pickSportsbook(await hub88Post<Hub88Game[]>(config, "/operator/generic/v2/game/list", {}));
}

/** A launch URL for the sportsbook in Hub88's DEMO mode: currency XXX, no user or token, no wallet calls. */
export async function practiceSportsbookUrl(config: Hub88Config, gameCode: string, lobbyUrl: string): Promise<string> {
  const { url } = await hub88Post<{ url: string }>(config, "/operator/generic/v2/game/url", {
    game_code: gameCode,
    platform: "GPL_MOBILE",
    lang: "en",
    lobby_url: lobbyUrl,
    currency: "XXX",
    game_currency: "XXX",
    country: "XX",
  });
  return url;
}

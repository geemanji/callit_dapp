import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";

import { pickSportsbook, signBody } from "@/lib/hub88.server";

const body = JSON.stringify({ game_code: "btsg_sportsbook", currency: "XXX", operator_id: 1 });

function verifies(signature: string, publicKey: string): boolean {
  return createVerify("RSA-SHA256").update(body).verify(publicKey, signature, "base64");
}

describe("Hub88 request signing", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();

  it("signs the body with RSA-SHA256 from a PKCS#8 key", async () => {
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(verifies(await signBody(body, pem), publicPem)).toBe(true);
  });

  it("signs from the PKCS#1 key that openssl genrsa writes", async () => {
    const pem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();
    expect(pem).toContain("BEGIN RSA PRIVATE KEY");
    expect(verifies(await signBody(body, pem), publicPem)).toBe(true);
  });

  it("signs from a key pasted on one line", async () => {
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString().replace(/\n/g, "\\n");
    expect(verifies(await signBody(body, pem), publicPem)).toBe(true);
  });
});

describe("finding the sportsbook", () => {
  it("takes the first enabled game in the Sportsbook category", () => {
    const games = [
      { game_code: "clt_dragonrising", category: "Video Slots", enabled: true },
      { game_code: "btsg_old", category: "Sportsbook", enabled: false },
      { game_code: "btsg_sportsbook", category: "Sportsbook", enabled: true },
    ];
    expect(pickSportsbook(games)).toBe("btsg_sportsbook");
    expect(pickSportsbook(games.slice(0, 2))).toBeNull();
  });
});

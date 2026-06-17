import { randomUUID } from "node:crypto";

const TICKET_TTL_MS = 5 * 60 * 1000;
const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";
const STEAM_CLAIMED_ID_PATTERN = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d+)$/;

type Ticket = {
  userId: string;
  createdAt: number;
};

const tickets = new Map<string, Ticket>();

function pruneExpiredTickets() {
  const now = Date.now();
  for (const [ticket, value] of tickets) {
    if (now - value.createdAt > TICKET_TTL_MS) {
      tickets.delete(ticket);
    }
  }
}

export function createLoginTicket(userId: string): string {
  pruneExpiredTickets();
  const ticket = randomUUID();
  tickets.set(ticket, { userId, createdAt: Date.now() });
  return ticket;
}

// Single-use: resolving a ticket deletes it, so a callback URL can't be replayed.
export function resolveTicket(ticket: string): string | null {
  pruneExpiredTickets();
  const entry = tickets.get(ticket);
  if (!entry) return null;
  tickets.delete(ticket);
  return entry.userId;
}

function getApiPublicUrl(): string {
  const url = process.env.API_PUBLIC_URL;
  if (!url) throw new Error("API_PUBLIC_URL is not configured.");
  return url.replace(/\/$/, "");
}

export function buildSteamLoginUrl(ticket: string): string {
  const apiPublicUrl = getApiPublicUrl();
  const returnTo = `${apiPublicUrl}/integrations/steam/callback?ticket=${encodeURIComponent(ticket)}`;

  const params = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo,
    "openid.realm": apiPublicUrl,
    "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
    "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select"
  });

  return `${STEAM_OPENID_ENDPOINT}?${params.toString()}`;
}

export type SteamCallbackVerification =
  | { valid: true; steamId: string }
  | { valid: false; reason: string };

// Steam's OpenID 2.0 "stateless" mode requires verifying the signed response with a
// direct server-to-server check_authentication call -- the signature can't be safely
// recomputed locally without the Diffie-Hellman association we never set up.
export async function verifySteamCallback(query: URLSearchParams): Promise<SteamCallbackVerification> {
  if (query.get("openid.mode") !== "id_res") {
    return { valid: false, reason: "invalid_mode" };
  }

  const verifyParams = new URLSearchParams();
  for (const [key, value] of query) {
    if (key.startsWith("openid.")) {
      verifyParams.set(key, value);
    }
  }
  verifyParams.set("openid.mode", "check_authentication");

  let response: Response;
  try {
    response = await fetch(STEAM_OPENID_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: verifyParams.toString()
    });
  } catch {
    return { valid: false, reason: "verification_request_failed" };
  }

  if (!response.ok) {
    return { valid: false, reason: "verification_request_failed" };
  }

  const text = await response.text();
  const isValid = text.split("\n").some((line) => line.trim() === "is_valid:true");
  if (!isValid) {
    return { valid: false, reason: "verification_failed" };
  }

  const claimedId = query.get("openid.claimed_id") ?? "";
  const match = claimedId.match(STEAM_CLAIMED_ID_PATTERN);
  if (!match) {
    return { valid: false, reason: "invalid_claimed_id" };
  }

  return { valid: true, steamId: match[1] };
}

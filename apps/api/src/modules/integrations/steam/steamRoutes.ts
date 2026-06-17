import type { IncomingMessage, ServerResponse } from "node:http";

import { UserRepository } from "@my-game-shelf/database";
import { LibraryRepository } from "../../library/libraryRepository.ts";
import { fetchSteamGames, steamCoverUrl } from "./steamClient.ts";
import { buildSteamLoginUrl, createLoginTicket, resolveTicket, verifySteamCallback } from "./steamOpenId.ts";

const userRepository = new UserRepository();

function sendJson(response: ServerResponse, statusCode: number, body: unknown) {
  response.writeHead(statusCode, {
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json"
  });
  response.end(JSON.stringify(body));
}

function sendRedirect(response: ServerResponse, location: string) {
  response.writeHead(302, { Location: location });
  response.end();
}

function getWebAppUrl(): string {
  const url = process.env.WEB_APP_URL;
  if (!url) throw new Error("WEB_APP_URL is not configured.");
  return url.replace(/\/$/, "");
}

export async function handleSteamImport(
  request: IncomingMessage,
  response: ServerResponse,
  userId: string
) {
  const user = await userRepository.findById(userId);

  if (!user?.steamId) {
    sendJson(response, 409, { error: "No Steam account is linked. Connect Steam first." });
    return;
  }

  let games;
  try {
    games = await fetchSteamGames(user.steamId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch Steam library.";
    sendJson(response, 502, { error: message });
    return;
  }

  const repository = new LibraryRepository(userId);
  let imported = 0;
  let skipped = 0;

  for (const game of games) {
    const existing = await repository.findBySteamAppId(game.appId);
    if (existing) {
      skipped++;
      continue;
    }

    const result = await repository.create({
      title: game.name,
      platform: "PC",
      coverUrl: steamCoverUrl(game.appId),
      status: "backlog",
      hoursPlayed: Math.round((game.playtimeMinutes / 60) * 10) / 10,
      completionPercentage: 0,
      notes: "",
      steamAppId: game.appId
    });

    if (result.valid) {
      imported++;
    }
  }

  sendJson(response, 200, { imported, skipped });
}

export async function handleSteamLoginTicket(
  _request: IncomingMessage,
  response: ServerResponse,
  userId: string
) {
  try {
    const ticket = createLoginTicket(userId);
    const loginUrl = buildSteamLoginUrl(ticket);
    sendJson(response, 200, { loginUrl });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Steam login is not configured.";
    sendJson(response, 500, { error: message });
  }
}

export async function handleSteamLogin(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? "/", "http://localhost");
  const ticket = url.searchParams.get("ticket");

  if (!ticket) {
    sendJson(response, 400, { error: "ticket is required." });
    return;
  }

  try {
    sendRedirect(response, buildSteamLoginUrl(ticket));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Steam login is not configured.";
    sendJson(response, 500, { error: message });
  }
}

export async function handleSteamCallback(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? "/", "http://localhost");
  const ticket = url.searchParams.get("ticket");

  let webAppUrl: string;
  try {
    webAppUrl = getWebAppUrl();
  } catch {
    sendJson(response, 500, { error: "WEB_APP_URL is not configured." });
    return;
  }

  if (!ticket) {
    sendRedirect(response, `${webAppUrl}/?steam=error&reason=missing_ticket`);
    return;
  }

  const userId = resolveTicket(ticket);
  if (!userId) {
    sendRedirect(response, `${webAppUrl}/?steam=error&reason=ticket_expired`);
    return;
  }

  const verification = await verifySteamCallback(url.searchParams);
  if (!verification.valid) {
    sendRedirect(response, `${webAppUrl}/?steam=error&reason=${encodeURIComponent(verification.reason)}`);
    return;
  }

  const existingOwner = await userRepository.findBySteamId(verification.steamId);
  if (existingOwner && existingOwner.id !== userId) {
    sendRedirect(response, `${webAppUrl}/?steam=error&reason=already_linked`);
    return;
  }

  await userRepository.linkSteamId(userId, verification.steamId);
  sendRedirect(response, `${webAppUrl}/?steam=linked`);
}

export async function handleSteamStatus(
  _request: IncomingMessage,
  response: ServerResponse,
  userId: string
) {
  const user = await userRepository.findById(userId);
  sendJson(response, 200, { linked: Boolean(user?.steamId), steamId: user?.steamId ?? undefined });
}

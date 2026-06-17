import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

import type {
  CreateLibraryGameRequest,
  LibraryGameResponse,
  LibraryGameListResponse,
  UpdateLibraryGameRequest
} from "@my-game-shelf/contracts";

import { LibraryRepository } from "./libraryRepository.ts";
import { AuthError, extractUserId } from "../auth/authMiddleware.ts";

type JsonBody = Record<string, unknown>;

function sendJson(response: ServerResponse, statusCode: number, body: unknown) {
  response.writeHead(statusCode, {
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json"
  });
  response.end(JSON.stringify(body));
}

function sendNoContent(response: ServerResponse) {
  response.writeHead(204, {
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Origin": "*"
  });
  response.end();
}

function isJsonBody(value: unknown): value is JsonBody {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

async function readJsonBody(request: IncomingMessage) {
  let body = "";

  for await (const chunk of request) {
    body += chunk;

    if (body.length > 100_000) {
      throw new Error("Request body is too large.");
    }
  }

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new SyntaxError("Request body must be valid JSON.");
  }
}

function getLibraryGameId(pathname: string) {
  const match = pathname.match(/^\/library\/games\/([^/]+)$/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function handleLibraryGames(
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  userId: string
) {
  const repository = new LibraryRepository(userId);

  if (request.method === "GET" && pathname === "/library/games") {
    const body: LibraryGameListResponse = { data: await repository.list() };
    sendJson(response, 200, body);
    return;
  }

  if (request.method === "POST" && pathname === "/library/games") {
    const body = await readJsonBody(request);

    if (!isJsonBody(body)) {
      sendJson(response, 400, { error: "Request body must be a JSON object." });
      return;
    }

    const created = await repository.create(body as CreateLibraryGameRequest);

    if (!created.valid) {
      sendJson(response, 400, { error: created.error });
      return;
    }

    const responseBody: LibraryGameResponse = { data: created.value };
    sendJson(response, 201, responseBody);
    return;
  }

  const gameId = getLibraryGameId(pathname);

  if (!gameId) {
    sendJson(response, 404, { error: "Route was not found." });
    return;
  }

  if (request.method === "GET") {
    const game = await repository.get(gameId);

    if (!game) {
      sendJson(response, 404, { error: "Game was not found." });
      return;
    }

    const body: LibraryGameResponse = { data: game };
    sendJson(response, 200, body);
    return;
  }

  if (request.method === "PATCH") {
    const body = await readJsonBody(request);

    if (!isJsonBody(body)) {
      sendJson(response, 400, { error: "Request body must be a JSON object." });
      return;
    }

    const updated = await repository.update(gameId, body as UpdateLibraryGameRequest);

    if (!updated.valid) {
      sendJson(response, updated.error === "Game was not found." ? 404 : 400, { error: updated.error });
      return;
    }

    const responseBody: LibraryGameResponse = { data: updated.value };
    sendJson(response, 200, responseBody);
    return;
  }

  if (request.method === "DELETE") {
    if (!await repository.delete(gameId)) {
      sendJson(response, 404, { error: "Game was not found." });
      return;
    }

    sendNoContent(response);
    return;
  }

  sendJson(response, 405, { error: "Method is not allowed." });
}

type RouteHandlers = {
  handleSteamImport: (request: IncomingMessage, response: ServerResponse, userId: string) => Promise<void>;
  handleSteamLoginTicket: (request: IncomingMessage, response: ServerResponse, userId: string) => Promise<void>;
  handleSteamLogin: (request: IncomingMessage, response: ServerResponse) => Promise<void>;
  handleSteamCallback: (request: IncomingMessage, response: ServerResponse) => Promise<void>;
  handleSteamStatus: (request: IncomingMessage, response: ServerResponse, userId: string) => Promise<void>;
  handleRegister: (request: IncomingMessage, response: ServerResponse) => Promise<void>;
  handleLogin: (request: IncomingMessage, response: ServerResponse) => Promise<void>;
};

export function createApiServer(handlers: RouteHandlers) {
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");

    try {
      if (request.method === "OPTIONS") {
        sendNoContent(response);
        return;
      }

      if (request.method === "GET" && url.pathname === "/health") {
        sendJson(response, 200, { status: "ok", service: "api" });
        return;
      }

      if (request.method === "POST" && url.pathname === "/auth/register") {
        await handlers.handleRegister(request, response);
        return;
      }

      if (request.method === "POST" && url.pathname === "/auth/login") {
        await handlers.handleLogin(request, response);
        return;
      }

      if (request.method === "GET" && url.pathname === "/integrations/steam/login") {
        await handlers.handleSteamLogin(request, response);
        return;
      }

      if (request.method === "GET" && url.pathname === "/integrations/steam/callback") {
        await handlers.handleSteamCallback(request, response);
        return;
      }

      // All routes below require authentication
      let userId: string;
      try {
        userId = extractUserId(request);
      } catch (err) {
        if (err instanceof AuthError) {
          sendJson(response, 401, { error: err.message });
          return;
        }
        throw err;
      }

      if (url.pathname === "/library/games" || url.pathname.startsWith("/library/games/")) {
        await handleLibraryGames(request, response, url.pathname, userId);
        return;
      }

      if (request.method === "POST" && url.pathname === "/integrations/steam/import") {
        await handlers.handleSteamImport(request, response, userId);
        return;
      }

      if (request.method === "POST" && url.pathname === "/integrations/steam/login-ticket") {
        await handlers.handleSteamLoginTicket(request, response, userId);
        return;
      }

      if (request.method === "GET" && url.pathname === "/integrations/steam/status") {
        await handlers.handleSteamStatus(request, response, userId);
        return;
      }

      sendJson(response, 404, {
        error: "Route was not found.",
        routes: [
          "GET /health",
          "POST /auth/register",
          "POST /auth/login",
          "GET /library/games",
          "POST /library/games",
          "GET/PATCH/DELETE /library/games/:id",
          "POST /integrations/steam/import",
          "POST /integrations/steam/login-ticket",
          "GET /integrations/steam/login",
          "GET /integrations/steam/callback",
          "GET /integrations/steam/status"
        ]
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected server error.";
      sendJson(response, message.includes("JSON") ? 400 : 500, { error: message });
    }
  });
}

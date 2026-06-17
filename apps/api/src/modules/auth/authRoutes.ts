import type { IncomingMessage, ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { UserRepository } from "@my-game-shelf/database";

const userRepository = new UserRepository();
const SALT_ROUNDS = 10;

function sendJson(response: ServerResponse, statusCode: number, body: unknown) {
  response.writeHead(statusCode, {
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json"
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request: IncomingMessage) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 100_000) throw new Error("Request body is too large.");
  }
  if (!body.trim()) return {};
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new SyntaxError("Request body must be valid JSON.");
  }
}

function issueToken(userId: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured.");
  return jwt.sign({ userId }, secret, { expiresIn: "7d" });
}

export async function handleRegister(request: IncomingMessage, response: ServerResponse) {
  const body = await readJsonBody(request);

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    sendJson(response, 400, { error: "Request body must be a JSON object." });
    return;
  }

  const { email, password } = body as Record<string, unknown>;

  if (typeof email !== "string" || !email.trim().includes("@")) {
    sendJson(response, 400, { error: "Valid email is required." });
    return;
  }

  if (typeof password !== "string" || password.length < 8) {
    sendJson(response, 400, { error: "Password must be at least 8 characters." });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await userRepository.findByEmail(normalizedEmail);

  if (existing) {
    sendJson(response, 409, { error: "Email is already registered." });
    return;
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await userRepository.create({ id: randomUUID(), email: normalizedEmail, passwordHash });
  const token = issueToken(user.id);

  sendJson(response, 201, { token });
}

export async function handleLogin(request: IncomingMessage, response: ServerResponse) {
  const body = await readJsonBody(request);

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    sendJson(response, 400, { error: "Request body must be a JSON object." });
    return;
  }

  const { email, password } = body as Record<string, unknown>;

  if (typeof email !== "string" || typeof password !== "string") {
    sendJson(response, 400, { error: "Email and password are required." });
    return;
  }

  const user = await userRepository.findByEmail(email.trim().toLowerCase());

  if (!user || !await bcrypt.compare(password, user.passwordHash)) {
    sendJson(response, 401, { error: "Invalid email or password." });
    return;
  }

  const token = issueToken(user.id);
  sendJson(response, 200, { token });
}

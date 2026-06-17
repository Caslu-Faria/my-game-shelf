import type { IncomingMessage } from "node:http";
import jwt from "jsonwebtoken";

export class AuthError extends Error {
  readonly statusCode = 401;
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export function extractUserId(request: IncomingMessage): string {
  const auth = request.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    throw new AuthError("Missing or invalid Authorization header.");
  }

  const token = auth.slice(7);
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured.");
  }

  const payload = jwt.verify(token, secret) as { userId: string };
  return payload.userId;
}

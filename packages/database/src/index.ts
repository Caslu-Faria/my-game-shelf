import { PrismaClient } from "@prisma/client";
import type { UserGame as PrismaUserGame, User as PrismaUser } from "@prisma/client";
import { applyUserGameUpdate, createUserGame } from "@my-game-shelf/domain";
import type { CreateUserGameInput, UpdateUserGameInput, UserGame } from "@my-game-shelf/domain";
import { randomUUID } from "node:crypto";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_SQLITE_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dev.db");

export type DbUser = {
  id: string;
  email: string;
  passwordHash: string;
  steamId: string | null;
  createdAt: string;
};

function toDbUser(record: PrismaUser): DbUser {
  return {
    id: record.id,
    email: record.email,
    passwordHash: record.passwordHash,
    steamId: record.steamId,
    createdAt: record.createdAt.toISOString()
  };
}

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL ?? `file:${DEFAULT_SQLITE_PATH}`
    }
  }
});

function toUserGame(record: PrismaUserGame): UserGame {
  return {
    id: record.id,
    userId: record.userId,
    title: record.title,
    platform: record.platform,
    coverUrl: record.coverUrl ?? undefined,
    status: record.status as UserGame["status"],
    hoursPlayed: record.hoursPlayed,
    completionPercentage: record.completionPercentage,
    notes: record.notes,
    steamAppId: record.steamAppId ?? undefined,
    addedAt: record.addedAt.toISOString(),
    updatedAt: record.updatedAt.toISOString()
  };
}

export class UserRepository {
  async findByEmail(email: string): Promise<DbUser | null> {
    const record = await prisma.user.findUnique({ where: { email } });
    return record ? toDbUser(record) : null;
  }

  async findById(id: string): Promise<DbUser | null> {
    const record = await prisma.user.findUnique({ where: { id } });
    return record ? toDbUser(record) : null;
  }

  async findBySteamId(steamId: string): Promise<DbUser | null> {
    const record = await prisma.user.findUnique({ where: { steamId } });
    return record ? toDbUser(record) : null;
  }

  async create(params: { id: string; email: string; passwordHash: string }): Promise<DbUser> {
    const record = await prisma.user.create({
      data: {
        id: params.id,
        email: params.email,
        passwordHash: params.passwordHash,
        createdAt: new Date()
      }
    });
    return toDbUser(record);
  }

  async linkSteamId(userId: string, steamId: string): Promise<DbUser> {
    const record = await prisma.user.update({ where: { id: userId }, data: { steamId } });
    return toDbUser(record);
  }
}

export class LibraryRepository {
  private readonly userId: string;

  constructor(userId: string = "local-user") {
    this.userId = userId;
  }

  async list(): Promise<UserGame[]> {
    const records = await prisma.userGame.findMany({
      where: { userId: this.userId },
      orderBy: { updatedAt: "desc" }
    });
    return records.map(toUserGame);
  }

  async get(id: string): Promise<UserGame | null> {
    const record = await prisma.userGame.findUnique({ where: { id } });
    if (!record || record.userId !== this.userId) return null;
    return toUserGame(record);
  }

  async create(input: CreateUserGameInput): Promise<{ valid: true; value: UserGame } | { valid: false; error: string }> {
    const now = new Date().toISOString();
    const validated = createUserGame({ id: randomUUID(), userId: this.userId, input, now });
    if (!validated.valid) return validated;

    const v = validated.value;
    const record = await prisma.userGame.create({
      data: {
        id: v.id,
        userId: v.userId,
        title: v.title,
        platform: v.platform,
        coverUrl: v.coverUrl ?? null,
        status: v.status,
        hoursPlayed: v.hoursPlayed,
        completionPercentage: v.completionPercentage,
        notes: v.notes,
        steamAppId: v.steamAppId ?? null,
        addedAt: new Date(v.addedAt),
        updatedAt: new Date(v.updatedAt)
      }
    });
    return { valid: true, value: toUserGame(record) };
  }

  async update(
    id: string,
    input: UpdateUserGameInput
  ): Promise<{ valid: true; value: UserGame } | { valid: false; error: string }> {
    const current = await this.get(id);
    if (!current) return { valid: false, error: "Game was not found." };

    const applied = applyUserGameUpdate(current, input, new Date().toISOString());
    if (!applied.valid) return applied;

    const v = applied.value;
    const record = await prisma.userGame.update({
      where: { id },
      data: {
        title: v.title,
        platform: v.platform,
        coverUrl: v.coverUrl ?? null,
        status: v.status,
        hoursPlayed: v.hoursPlayed,
        completionPercentage: v.completionPercentage,
        notes: v.notes,
        updatedAt: new Date(v.updatedAt)
      }
    });
    return { valid: true, value: toUserGame(record) };
  }

  async findBySteamAppId(steamAppId: number): Promise<UserGame | null> {
    const record = await prisma.userGame.findFirst({
      where: { userId: this.userId, steamAppId }
    });
    return record ? toUserGame(record) : null;
  }

  async delete(id: string): Promise<boolean> {
    const existing = await this.get(id);
    if (!existing) return false;
    await prisma.userGame.delete({ where: { id } });
    return true;
  }
}

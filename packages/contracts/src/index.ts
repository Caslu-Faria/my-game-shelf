import type {
  CreateUserGameInput,
  UpdateUserGameInput,
  UserGame,
  UserGameStatus
} from "@my-game-shelf/domain";

export {
  defaultLibraryStatus,
  userGameStatusLabels,
  userGameStatuses
} from "@my-game-shelf/domain";

export type ApiHealth = {
  status: "ok";
  service: "api" | "worker" | "web";
};

export type LibraryGameDto = UserGame;

export type LibraryStatusDto = UserGameStatus;

export type CreateLibraryGameRequest = CreateUserGameInput;

export type UpdateLibraryGameRequest = UpdateUserGameInput;

export type LibraryGameListResponse = {
  data: LibraryGameDto[];
};

export type LibraryGameResponse = {
  data: LibraryGameDto;
};

export type ApiErrorResponse = {
  error: string;
};

export type SteamImportResponse = {
  imported: number;
  skipped: number;
};

export type SteamLoginTicketResponse = {
  loginUrl: string;
};

export type SteamStatusResponse = {
  linked: boolean;
  steamId?: string;
};

export type AuthRegisterRequest = {
  email: string;
  password: string;
};

export type AuthLoginRequest = {
  email: string;
  password: string;
};

export type AuthResponse = {
  token: string;
};

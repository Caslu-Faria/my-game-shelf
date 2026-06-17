export type SteamGame = {
  appId: number;
  name: string;
  playtimeMinutes: number;
  iconHash: string;
};

type SteamApiResponse = {
  response?: {
    game_count?: number;
    games?: Array<{
      appid: number;
      name: string;
      playtime_forever: number;
      img_icon_url: string;
    }>;
  };
};

export function steamCoverUrl(appId: number): string {
  return `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`;
}

const REQUEST_TIMEOUT_MS = 10_000;

export async function fetchSteamGames(steamId: string): Promise<SteamGame[]> {
  const apiKey = process.env.STEAM_API_KEY;
  if (!apiKey) {
    throw new Error("STEAM_API_KEY is not configured.");
  }

  const url = new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/");
  url.searchParams.set("key", apiKey);
  url.searchParams.set("steamid", steamId);
  url.searchParams.set("include_appinfo", "1");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url.toString(), { signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Steam API request timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`Steam API returned status ${response.status}.`);
  }

  const body = (await response.json()) as SteamApiResponse;

  if (!body.response?.games) {
    return [];
  }

  return body.response.games.map((game) => ({
    appId: game.appid,
    name: game.name,
    playtimeMinutes: game.playtime_forever,
    iconHash: game.img_icon_url
  }));
}

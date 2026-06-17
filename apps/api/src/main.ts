import { createApiServer } from "./modules/library/libraryRoutes.ts";
import {
  handleSteamImport,
  handleSteamLogin,
  handleSteamLoginTicket,
  handleSteamCallback,
  handleSteamStatus
} from "./modules/integrations/steam/steamRoutes.ts";
import { handleRegister, handleLogin } from "./modules/auth/authRoutes.ts";

if (!process.env.JWT_SECRET) {
  console.error("Fatal: JWT_SECRET environment variable is required.");
  process.exit(1);
}

if (!process.env.STEAM_API_KEY || !process.env.API_PUBLIC_URL || !process.env.WEB_APP_URL) {
  console.warn("Steam integration is not fully configured (STEAM_API_KEY/API_PUBLIC_URL/WEB_APP_URL).");
}

const port = Number(process.env.PORT ?? 3001);
const server = createApiServer({
  handleSteamImport,
  handleSteamLoginTicket,
  handleSteamLogin,
  handleSteamCallback,
  handleSteamStatus,
  handleRegister,
  handleLogin
});

server.listen(port, () => {
  console.log(`my-game-shelf api listening on http://localhost:${port}`);
});

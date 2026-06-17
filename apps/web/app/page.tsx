"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";

import {
  userGameStatusLabels,
  userGameStatuses,
  type CreateLibraryGameRequest,
  type LibraryGameDto,
  type LibraryStatusDto,
  type SteamImportResponse,
  type SteamLoginTicketResponse,
  type SteamStatusResponse,
  type UpdateLibraryGameRequest
} from "@my-game-shelf/contracts";

type FormState = {
  title: string;
  platform: string;
  coverUrl: string;
  status: LibraryStatusDto;
  hoursPlayed: string;
  completionPercentage: string;
  notes: string;
};

type ApiState = "checking" | "connected" | "unauthenticated" | "error";
type SteamLinkState = "unknown" | "checking" | "unlinked" | "linked";
type SteamSyncState = "idle" | "syncing" | "success" | "error";
type SteamBanner = { kind: "success" | "error"; message: string };

const TOKEN_KEY = "mgs_token";
const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "");

const emptyForm: FormState = {
  title: "",
  platform: "",
  coverUrl: "",
  status: "backlog",
  hoursPlayed: "0",
  completionPercentage: "0",
  notes: ""
};

function toFormState(game: LibraryGameDto): FormState {
  return {
    title: game.title,
    platform: game.platform,
    coverUrl: game.coverUrl ?? "",
    status: game.status,
    hoursPlayed: String(game.hoursPlayed),
    completionPercentage: String(game.completionPercentage),
    notes: game.notes
  };
}

function toPayload(form: FormState): CreateLibraryGameRequest {
  return {
    title: form.title,
    platform: form.platform,
    coverUrl: form.coverUrl,
    status: form.status,
    hoursPlayed: Number(form.hoursPlayed),
    completionPercentage: Number(form.completionPercentage),
    notes: form.notes
  };
}

async function requestJson<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers
    }
  });

  if (response.status === 401) {
    throw new Error("UNAUTHORIZED");
  }

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}.`);
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}

async function postAuth(path: string, email: string, password: string): Promise<string> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });

  const body = (await response.json()) as { token?: string; error?: string };

  if (!response.ok || !body.token) {
    throw new Error(body.error ?? "Authentication failed.");
  }

  return body.token;
}

export default function HomePage() {
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [games, setGames] = useState<LibraryGameDto[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | LibraryStatusDto>("all");
  const [apiState, setApiState] = useState<ApiState>("checking");

  const [steamLinkState, setSteamLinkState] = useState<SteamLinkState>("unknown");
  const [steamSyncState, setSteamSyncState] = useState<SteamSyncState>("idle");
  const [steamBanner, setSteamBanner] = useState<SteamBanner | null>(null);

  // Hydrate token from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    if (stored) {
      setToken(stored);
    } else {
      setApiState("unauthenticated");
    }
  }, []);

  // Surface the result of the Steam OpenID redirect once, then clean the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const steamParam = params.get("steam");

    if (steamParam === "linked") {
      setSteamBanner({ kind: "success", message: "Steam account linked successfully." });
    } else if (steamParam === "error") {
      const reason = params.get("reason") ?? "unknown_error";
      setSteamBanner({ kind: "error", message: `Steam linking failed (${reason}).` });
    }

    if (steamParam) {
      params.delete("steam");
      params.delete("reason");
      const next = params.toString();
      window.history.replaceState({}, "", next ? `?${next}` : window.location.pathname);
    }
  }, []);

  // Load games whenever token changes
  useEffect(() => {
    if (!token) return;

    let active = true;
    loadGames(token, () => active);

    return () => {
      active = false;
    };
  }, [token]);

  function loadGames(currentToken: string, isActive: () => boolean) {
    requestJson<{ data: LibraryGameDto[] }>("/library/games", currentToken)
      .then((body) => {
        if (!isActive()) return;
        setGames(body.data);
        setApiState("connected");
      })
      .catch((err) => {
        if (!isActive()) return;
        if (err instanceof Error && err.message === "UNAUTHORIZED") {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setApiState("unauthenticated");
        } else {
          setApiState("error");
        }
      });
  }

  // Check Steam link status whenever token changes -- failures here are isolated
  // from apiState/games so a Steam outage never blocks the shelf.
  useEffect(() => {
    if (!token) return;

    let active = true;
    setSteamLinkState("checking");

    requestJson<SteamStatusResponse>("/integrations/steam/status", token)
      .then((status) => {
        if (!active) return;
        setSteamLinkState(status.linked ? "linked" : "unlinked");
      })
      .catch(() => {
        if (!active) return;
        setSteamLinkState("unknown");
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleConnectSteam() {
    if (!token) return;

    try {
      const { loginUrl } = await requestJson<SteamLoginTicketResponse>("/integrations/steam/login-ticket", token, {
        method: "POST"
      });
      window.location.href = loginUrl;
    } catch (err) {
      setSteamBanner({
        kind: "error",
        message: err instanceof Error ? err.message : "Could not start Steam login."
      });
    }
  }

  async function handleSyncSteam() {
    if (!token) return;

    setSteamSyncState("syncing");
    setSteamBanner(null);

    try {
      const result = await requestJson<SteamImportResponse>("/integrations/steam/import", token, {
        method: "POST"
      });
      setSteamSyncState("success");
      setSteamBanner({
        kind: "success",
        message: `Synced from Steam: ${result.imported} imported, ${result.skipped} already in your library.`
      });
      loadGames(token, () => true);
    } catch (err) {
      setSteamSyncState("error");
      setSteamBanner({
        kind: "error",
        message: err instanceof Error ? err.message : "Steam sync failed."
      });
    }
  }

  const filteredGames = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return games.filter((game) => {
      const matchesStatus = statusFilter === "all" || game.status === statusFilter;
      const matchesQuery =
        !normalizedQuery ||
        game.title.toLowerCase().includes(normalizedQuery) ||
        game.platform.toLowerCase().includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }, [games, query, statusFilter]);

  const totals = useMemo(() => {
    const statusTotals = Object.fromEntries(userGameStatuses.map((s) => [s, 0])) as Record<LibraryStatusDto, number>;
    for (const game of games) statusTotals[game.status] += 1;
    return {
      games: games.length,
      hours: games.reduce((sum, game) => sum + game.hoursPlayed, 0),
      completed: statusTotals.finalizado,
      playing: statusTotals.jogando
    };
  }, [games]);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");

    try {
      const path = authMode === "register" ? "/auth/register" : "/auth/login";
      const newToken = await postAuth(path, authEmail, authPassword);
      localStorage.setItem(TOKEN_KEY, newToken);
      setToken(newToken);
      setApiState("checking");
      setAuthEmail("");
      setAuthPassword("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
    }
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setGames([]);
    setApiState("unauthenticated");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;

    const payload = toPayload(form);
    if (!payload.title.trim()) return;

    if (editingId) {
      const body = await requestJson<{ data: LibraryGameDto }>(`/library/games/${editingId}`, token, {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
      setGames((current) => current.map((game) => (game.id === editingId ? body.data : game)));
    } else {
      const body = await requestJson<{ data: LibraryGameDto }>("/library/games", token, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setGames((current) => [body.data, ...current]);
    }

    setForm(emptyForm);
    setEditingId(null);
  }

  function handleEdit(game: LibraryGameDto) {
    setEditingId(game.id);
    setForm(toFormState(game));
  }

  async function handleDelete(id: string) {
    if (!token) return;
    await requestJson<null>(`/library/games/${id}`, token, { method: "DELETE" });
    setGames((current) => current.filter((game) => game.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setForm(emptyForm);
    }
  }

  if (apiState === "unauthenticated" || (!token && apiState !== "checking")) {
    return (
      <main className="app-shell">
        <section className="library-header" aria-labelledby="library-title">
          <div>
            <p className="eyebrow">My Game Shelf</p>
            <h1 id="library-title">Sign in</h1>
          </div>
        </section>

        <form className="game-form" style={{ maxWidth: 400 }} onSubmit={handleAuth}>
          <div className="form-header">
            <h2>{authMode === "login" ? "Log in" : "Create account"}</h2>
          </div>

          <label>
            Email
            <input
              type="email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder={authMode === "register" ? "At least 8 characters" : ""}
              required
            />
          </label>

          {authError ? <p style={{ color: "var(--color-danger, #e53e3e)" }}>{authError}</p> : null}

          <button type="submit" className="button button-primary">
            {authMode === "login" ? "Log in" : "Create account"}
          </button>

          <button
            type="button"
            className="button button-ghost"
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setAuthError("");
            }}
          >
            {authMode === "login" ? "No account? Register" : "Have an account? Log in"}
          </button>
        </form>
      </main>
    );
  }

  if (apiState === "checking") {
    return (
      <main className="app-shell">
        <section className="library-header" aria-labelledby="library-title">
          <div>
            <p className="eyebrow">My Game Shelf</p>
            <h1 id="library-title">Library</h1>
          </div>
          <div className="sync-pill sync-pill--checking">Loading…</div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="library-header" aria-labelledby="library-title">
        <div>
          <p className="eyebrow">My Game Shelf</p>
          <h1 id="library-title">Library</h1>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <div className={`sync-pill sync-pill--${apiState}`}>
            {apiState === "connected" ? "Connected" : "Error"}
          </div>
          {steamLinkState === "linked" ? (
            <button
              type="button"
              className="button button-ghost"
              onClick={handleSyncSteam}
              disabled={steamSyncState === "syncing"}
            >
              {steamSyncState === "syncing" ? "Syncing…" : "Sync Steam"}
            </button>
          ) : steamLinkState === "unlinked" ? (
            <button type="button" className="button button-ghost" onClick={handleConnectSteam}>
              Connect Steam
            </button>
          ) : null}
          <button type="button" className="button button-ghost" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </section>

      {steamBanner ? (
        <section
          role="status"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "0.75rem 1rem",
            borderRadius: "0.5rem",
            background: steamBanner.kind === "success" ? "var(--color-success-bg, #e6fffa)" : "var(--color-danger-bg, #fff5f5)",
            color: steamBanner.kind === "success" ? "var(--color-success, #2f855a)" : "var(--color-danger, #e53e3e)"
          }}
        >
          <span>{steamBanner.message}</span>
          <button type="button" className="button button-ghost" onClick={() => setSteamBanner(null)}>
            Dismiss
          </button>
        </section>
      ) : null}

      <section className="stats-grid" aria-label="Library totals">
        <div className="stat-box">
          <span>Total games</span>
          <strong>{totals.games}</strong>
        </div>
        <div className="stat-box">
          <span>Playing</span>
          <strong>{totals.playing}</strong>
        </div>
        <div className="stat-box">
          <span>Completed</span>
          <strong>{totals.completed}</strong>
        </div>
        <div className="stat-box">
          <span>Hours logged</span>
          <strong>{totals.hours.toFixed(1)}</strong>
        </div>
      </section>

      <section className="library-layout">
        <form className="game-form" onSubmit={handleSubmit}>
          <div className="form-header">
            <h2>{editingId ? "Edit game" : "Add game"}</h2>
            {editingId ? (
              <button
                type="button"
                className="button button-ghost"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>

          <label>
            Title
            <input
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              placeholder="Outer Wilds"
              required
            />
          </label>

          <label>
            Platform
            <input
              value={form.platform}
              onChange={(event) => setForm((current) => ({ ...current, platform: event.target.value }))}
              placeholder="PC, Switch, PS5"
            />
          </label>

          <label>
            Cover URL
            <input
              value={form.coverUrl}
              onChange={(event) => setForm((current) => ({ ...current, coverUrl: event.target.value }))}
              placeholder="https://..."
            />
          </label>

          <label>
            Status
            <select
              value={form.status}
              onChange={(event) =>
                setForm((current) => ({ ...current, status: event.target.value as LibraryStatusDto }))
              }
            >
              {userGameStatuses.map((status) => (
                <option key={status} value={status}>
                  {userGameStatusLabels[status]}
                </option>
              ))}
            </select>
          </label>

          <div className="field-row">
            <label>
              Hours
              <input
                type="number"
                min="0"
                step="0.5"
                value={form.hoursPlayed}
                onChange={(event) => setForm((current) => ({ ...current, hoursPlayed: event.target.value }))}
              />
            </label>
            <label>
              Progress
              <input
                type="number"
                min="0"
                max="100"
                value={form.completionPercentage}
                onChange={(event) =>
                  setForm((current) => ({ ...current, completionPercentage: event.target.value }))
                }
              />
            </label>
          </div>

          <label>
            Notes
            <textarea
              value={form.notes}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              rows={4}
              placeholder="Current goal, save location, or backlog reason"
            />
          </label>

          <button type="submit" className="button button-primary">
            {editingId ? "Save changes" : "Add to library"}
          </button>
        </form>

        <section className="game-list-section" aria-labelledby="games-title">
          <div className="list-toolbar">
            <h2 id="games-title">Shelf</h2>
            <div className="filters">
              <input
                aria-label="Search games"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
              />
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as "all" | LibraryStatusDto)}
              >
                <option value="all">All statuses</option>
                {userGameStatuses.map((status) => (
                  <option key={status} value={status}>
                    {userGameStatusLabels[status]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="game-grid">
            {filteredGames.map((game) => (
              <article className="game-card" key={game.id}>
                <div
                  className={`cover-frame${game.coverUrl ? " cover-frame--image" : ""}`}
                  style={game.coverUrl ? { backgroundImage: `url(${game.coverUrl})` } : undefined}
                  aria-hidden="true"
                >
                  {game.coverUrl ? null : <span>{game.title.slice(0, 2).toUpperCase()}</span>}
                </div>
                <div className="game-card-body">
                  <div className="game-title-row">
                    <div>
                      <h3>{game.title}</h3>
                      <p>{game.platform}</p>
                    </div>
                    <span className={`status-chip status-chip--${game.status}`}>{userGameStatusLabels[game.status]}</span>
                  </div>

                  <div className="progress-block">
                    <div>
                      <span>{game.hoursPlayed.toFixed(1)}h</span>
                      <span>{game.completionPercentage}%</span>
                    </div>
                    <progress value={game.completionPercentage} max={100} />
                  </div>

                  {game.notes ? <p className="notes">{game.notes}</p> : null}

                  <div className="card-actions">
                    <button type="button" className="button button-secondary" onClick={() => handleEdit(game)}>
                      Edit
                    </button>
                    <button type="button" className="button button-danger" onClick={() => handleDelete(game.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {filteredGames.length === 0 ? <p className="empty-state">No games match the current filters.</p> : null}
        </section>
      </section>
    </main>
  );
}

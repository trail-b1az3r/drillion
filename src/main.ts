import { DiscordSDK } from "@discord/embedded-app-sdk";
import "./style.css";

const KRILLION_URL = "https://krillion.io/";
const KRILLION_ORIGIN = "https://krillion.io";
const CLIENT_ID = import.meta.env.VITE_DISCORD_CLIENT_ID as string | undefined;
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "");

type DiscordUser = {
  id: string;
  username: string;
  global_name?: string | null;
};

type KrillionResultMessage = {
  source: "krillion";
  type: "daily-result";
  date: string;
  score: number;
  max_score?: number;
  completed: boolean;
  game_id?: string;
};

const root = document.querySelector<HTMLDivElement>("#app")!;

function renderShell() {
  root.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div class="brand"><span class="brand-mark">D</span><span>drillion</span></div>
        <div class="top-actions">
          <span class="connection" id="connection">Connecting to Discord…</span>
          <button class="quiet-button" id="help-button" type="button">About</button>
        </div>
      </header>
      <section class="intro">
        <div>
          <p class="eyebrow">THE DAILY DIVE, IN DISCORD</p>
          <h1>Play Krillion together.</h1>
          <p class="subhead">The real Krillion game, hosted by its creators. Drillion adds a Discord server leaderboard.</p>
        </div>
        <a class="site-link" href="https://krillion.io/" target="_blank" rel="noopener noreferrer">Krillion website ↗</a>
      </section>
      <section class="game-frame" aria-label="Official Krillion game">
        <div class="frame-heading">
          <span>OFFICIAL KRILLION GAME</span>
          <a href="https://krillion.io/" target="_blank" rel="noopener noreferrer">Open in browser ↗</a>
        </div>
        <div class="frame-wrap" id="frame-wrap">
          <iframe
            id="krillion-frame"
            src="https://krillion.io/"
            title="Official Krillion daily game"
            allow="clipboard-read; clipboard-write"
            referrerpolicy="strict-origin-when-cross-origin"
          ></iframe>
          <div class="frame-notice" id="frame-notice" hidden>
            <strong>Krillion could not be displayed here.</strong>
            <p>The Krillion website may disallow embedding in third-party apps. Drillion will not bypass that restriction.</p>
            <a class="primary-button" href="https://krillion.io/" target="_blank" rel="noopener noreferrer">Play on Krillion ↗</a>
          </div>
        </div>
      </section>
      <section class="bottom-grid">
        <article class="panel">
          <div class="panel-title"><span>SERVER DAILY BOARD</span><span class="pill" id="board-state">Waiting for setup</span></div>
          <div id="leaderboard" class="leaderboard"><p class="muted">The server leaderboard will appear here after the Drillion Worker is configured.</p></div>
          <p class="footnote">Scores are server-scoped. Only completed daily results are eligible.</p>
        </article>
        <article class="panel attribution">
          <div class="panel-title"><span>ORIGINAL GAME & CREDIT</span></div>
          <h2>Krillion is made by kp.</h2>
          <p>Drillion is an independent Discord integration. Krillion, its game, questions, branding, and content belong to their respective creator(s).</p>
          <a href="https://krillion.io/" target="_blank" rel="noopener noreferrer">Visit the official Krillion site ↗</a>
          <p class="footnote">Not affiliated with or endorsed by Krillion unless its creator says otherwise. Takedown requests: see the project README.</p>
        </article>
      </section>
      <footer>Drillion is a community wrapper. The game remains on Krillion.</footer>
    </main>
    <dialog id="about-dialog">
      <div class="dialog-content">
        <button class="dialog-close" id="close-dialog" aria-label="Close">×</button>
        <p class="eyebrow">ABOUT DRILLION</p>
        <h2>Krillion, inside Discord.</h2>
        <p>Drillion embeds the official Krillion website when the site permits it. It does not recreate Krillion or claim ownership of its game content.</p>
        <p>Automatic score sharing requires a score event/API supported by Krillion. Drillion only accepts a result from the official Krillion origin when that integration is available.</p>
        <a href="https://krillion.io/" target="_blank" rel="noopener noreferrer">krillion.io ↗</a>
      </div>
    </dialog>
  `;
}

function showFrameFallback() {
  const notice = document.querySelector<HTMLDivElement>("#frame-notice");
  if (notice) notice.hidden = false;
}

// A cross-origin iframe cannot be inspected by its parent. This listener is
// intentionally strict and only accepts a future, explicit Krillion result
// message. Krillion must implement/authorize this postMessage contract first.
function isKrillionResult(value: unknown): value is KrillionResultMessage {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return item.source === "krillion"
    && item.type === "daily-result"
    && typeof item.date === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
    && typeof item.score === "number"
    && Number.isFinite(item.score)
    && item.score >= 0
    && (item.max_score === undefined || (typeof item.max_score === "number" && Number.isFinite(item.max_score) && item.max_score >= item.score))
    && typeof item.completed === "boolean";
}

async function sendResult(result: KrillionResultMessage, user: DiscordUser, guildId: string, channelId: string, accessToken: string) {
  if (!API_BASE) throw new Error("The Drillion Worker URL has not been configured.");
  const response = await fetch(`${API_BASE}/api/scores`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}` },
    credentials: "omit",
    body: JSON.stringify({
      guild_id: guildId,
      channel_id: channelId,
      discord_user_id: user.id,
      discord_username: user.global_name || user.username,
      result
    })
  });
  if (!response.ok) throw new Error(`Score service returned HTTP ${response.status}`);
}

function renderLeaderboard(rows: Array<{ username: string; score: number; rank: number }>) {
  const board = document.querySelector<HTMLDivElement>("#leaderboard");
  if (!board) return;
  if (!rows.length) {
    board.innerHTML = '<p class="muted">No completed scores have been recorded for today.</p>';
    return;
  }
  board.innerHTML = rows.map((row) => `
    <div class="leader-row">
      <span class="rank">${row.rank}</span>
      <span class="player">${escapeHtml(row.username)}</span>
      <strong>${row.score.toLocaleString()}</strong>
    </div>
  `).join("");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]!);
}

async function main() {
  renderShell();

  const about = document.querySelector<HTMLDialogElement>("#about-dialog")!;
  document.querySelector("#help-button")?.addEventListener("click", () => about.showModal());
  document.querySelector("#close-dialog")?.addEventListener("click", () => about.close());

  const frame = document.querySelector<HTMLIFrameElement>("#krillion-frame")!;
  frame.addEventListener("error", showFrameFallback);
  window.setTimeout(() => {
    // Cross-origin frame load events do not reveal whether the remote page
    // successfully rendered, so this is only a non-blocking fallback hint.
    if (!frame.contentWindow) showFrameFallback();
  }, 8000);

  if (!CLIENT_ID) {
    document.querySelector("#connection")!.textContent = "Discord app ID not configured";
    return;
  }

  try {
    const sdk = new DiscordSDK(CLIENT_ID);
    await sdk.ready();

    const { code } = await sdk.commands.authorize({
      client_id: CLIENT_ID,
      response_type: "code",
      state: crypto.randomUUID(),
      prompt: "none",
      scope: ["identify"]
    });

    if (!API_BASE) throw new Error("Worker URL is not configured yet.");
    const tokenResponse = await fetch(`${API_BASE}/api/discord/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "omit",
      body: JSON.stringify({ code })
    });
    if (!tokenResponse.ok) throw new Error("Discord authorization exchange failed.");
    const { access_token } = await tokenResponse.json() as { access_token: string };
    const auth = await sdk.commands.authenticate({ access_token });
    const user = auth.user as DiscordUser;
    const discordAccessToken = auth.access_token;
    document.querySelector("#connection")!.textContent = `Connected as ${user.global_name || user.username}`;

    const guildId = sdk.guildId;
    const channelId = sdk.channelId;
    if (!guildId || !channelId) throw new Error("Launch Drillion from a server channel to use its leaderboard.");

    const boardState = document.querySelector("#board-state")!;
    if (API_BASE) {
      const boardResponse = await fetch(`${API_BASE}/api/leaderboard?guild_id=${encodeURIComponent(guildId)}`, { headers: { authorization: `Bearer ${discordAccessToken}` }, credentials: "omit" });
      if (boardResponse.ok) {
        const data = await boardResponse.json() as { rows?: Array<{ username: string; score: number; rank: number }> };
        renderLeaderboard(data.rows ?? []);
        boardState.textContent = "Live server board";
      } else {
        boardState.textContent = "Worker setup needed";
      }
    }

    window.addEventListener("message", async (event: MessageEvent<unknown>) => {
      if (event.origin !== KRILLION_ORIGIN || event.source !== frame.contentWindow || !isKrillionResult(event.data)) return;
      if (!event.data.completed) return;
      try {
        await sendResult(event.data, user, guildId, channelId, discordAccessToken);
        boardState.textContent = "Score received";
        const refresh = await fetch(`${API_BASE}/api/leaderboard?guild_id=${encodeURIComponent(guildId)}`, { headers: { authorization: `Bearer ${discordAccessToken}` }, credentials: "omit" });
        if (refresh.ok) {
          const data = await refresh.json() as { rows?: Array<{ username: string; score: number; rank: number }> };
          renderLeaderboard(data.rows ?? []);
        }
      } catch (error) {
        console.error("Drillion score submission failed", error);
        boardState.textContent = "Score sync unavailable";
      }
    });
  } catch (error) {
    console.error("Drillion Discord initialization failed", error);
    document.querySelector("#connection")!.textContent = error instanceof Error ? error.message : "Discord connection failed";
  }
}

void main();

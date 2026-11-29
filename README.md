# Drillion

**Drillion** is a Discord Activity wrapper for the original [Krillion](https://krillion.io/) daily game. It is not a remake or an alternative implementation of Krillion.

## What this repository contains

- A Discord Embedded App Activity frontend using the official [Discord Embedded App SDK](https://github.com/discord/embedded-app-sdk).
- An iframe pointing at the official Krillion website.
- Discord identity initialization and a client contract for the separate Drillion API/Cloudflare Worker.
- A server-scoped leaderboard UI.
- A strict, opt-in integration contract for an official Krillion score event.

The Cloudflare Worker/backend is intentionally not included in this repository yet. It will handle Discord OAuth code exchange, score validation, temporary GitHub branch commits, leaderboard responses, and cleanup. Never put a Discord bot token, OAuth client secret, or GitHub token in this frontend.

## Important integration limits

### Krillion embedding

Drillion loads `https://krillion.io/` in an iframe. The Krillion website controls whether this is permitted through its browser security policy (for example, CSP `frame-ancestors` or `X-Frame-Options`). Drillion will not proxy, mirror, scrape, or bypass those restrictions. If Krillion blocks embedding, the creator must provide an approved embed route or authorize a change.

### Automatic scores

A parent page cannot inspect the content/state of a cross-origin iframe. Automatic score forwarding therefore requires Krillion to provide an official API or emit an explicit `postMessage` event to the parent Activity.

The frontend currently listens only for messages from the exact origin `https://krillion.io`, with this proposed event shape:

```ts
{
  source: "krillion",
  type: "daily-result",
  date: "YYYY-MM-DD",
  score: 123,
  max_score?: 200,
  completed: true,
  game_id?: "daily"
}
```

This is a proposed integration contract, **not a claim that Krillion currently emits this event**. It must be agreed to or implemented by Krillion's creator before score collection can work. The Worker must independently validate Discord identity, guild membership/context, dates, score bounds, duplicate submissions, and replay protection; it must not trust client-supplied usernames or guild IDs alone.

## Discord setup

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Enable Activities / the Embedded App feature for the application.
3. Set the Activity URL mapping to the deployed Drillion frontend URL.
4. Configure the Activity's allowed URL origins to include the frontend origin and the approved API origin.
5. Set the OAuth2 redirect/authorization configuration as required by the Discord Embedded App SDK flow.
6. Set `VITE_DISCORD_CLIENT_ID` to the Discord Application ID.
7. Set `VITE_API_BASE_URL` to the deployed Cloudflare Worker URL after the Worker is configured.
8. Build and deploy the frontend (GitHub Pages can host the static Activity).
9. Add the GitHub repository variable `VITE_DISCORD_CLIENT_ID` and, after deploying the Worker, `VITE_API_BASE_URL` under Settings → Secrets and variables → Actions → Variables. The Pages workflow builds the frontend using those variables.
10. Install the app into a test server with the required Activities/application-command installation context.

### Server commands

The command schema is tracked in [discord/commands.json](./discord/commands.json):

- `/drillion setup` — configure the server's daily leaderboard (the Worker must enforce Manage Server permissions).
- `/drillion leaderboard` — show the server's current daily board.
- `/drillion about` — show attribution and integration status.

These commands are definitions only at this stage. The Cloudflare Worker will register and handle them when we configure it; no bot token or command handler is included in the static Activity.

The Discord Developer Portal UI changes periodically; follow the current [Activities documentation](https://discord.com/developers/docs/activities/overview) and [Embedded App SDK reference](https://discord.com/developers/docs/developer-tools/embedded-app-sdk).

## Development

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env
# Fill in VITE_DISCORD_CLIENT_ID and VITE_API_BASE_URL
npm run dev
npm run build
```

The Activity must be served from an HTTPS origin for Discord deployment. Local development should use the Discord-supported local development/tunnel workflow.

## API contract expected from the future Worker

- `POST /api/discord/token` — exchange the short-lived Discord OAuth authorization code server-side and return an access token for SDK authentication.
- `POST /api/scores` — accept an authorized Krillion result and enqueue/process the server-scoped score.
- `GET /api/leaderboard?guild_id=...` — return the current server's daily leaderboard.

The Activity sends the Discord OAuth access token as a Bearer token to the Worker for score and leaderboard requests. The Worker must validate it with Discord (for example, call the current-user endpoint), derive the user ID from the verified token rather than trusting the JSON body, and verify the guild/activity context independently.

The Worker must enforce origin/CORS restrictions, verify Discord OAuth, validate guild context and score data, rate-limit submissions, and remove temporary GitHub data after delivery. Use a GitHub App or narrowly scoped fine-grained token; keep all credentials in Worker secrets.

## Credit, ownership, and takedown

Krillion is the original game and is created by **kp** (as identified by the Krillion FAQ). Official website: **https://krillion.io/**.

Drillion is an independent community integration and is not affiliated with or endorsed by Krillion unless its creator explicitly agrees. Krillion's name, game, questions, answer data, visual design, code, and other content remain the property of their respective owners. This repository contains no copied Krillion game code or question/answer dataset.

**Takedown:** The Krillion creator or rights holder may request removal by opening an issue in this repository or contacting the repository owner through GitHub. On a valid request, the embedding and any Krillion-related integration assets will be disabled/removed immediately, and the deployed Activity will be unpublished. This project does not claim a right to continue using Krillion's service or branding.

## License

The original Drillion wrapper code in this repository is licensed under the MIT License; see [LICENSE](./LICENSE). That license does **not** apply to Krillion or any third-party materials, and does not grant permission to use Krillion's trademarks, site, game, content, or data. The Discord Embedded App SDK is separately licensed by its authors.

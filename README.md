# Snake Multiplayer - Godot + Next.js + Socket.io

A multiplayer snake game (like slither.io) built with:
- **Godot 4.3** - Game engine for the core gameplay
- **Next.js 14** - Web wrapper with authentication
- **Socket.io / WebSocket** - Real-time multiplayer server
- **TypeScript** - Throughout the web stack

## Project Structure

```
spike-godot/
├── godot/               # Godot 4.3 game project
│   ├── scenes/          # Game scenes (.tscn)
│   ├── scripts/         # GDScript files (.gd)
│   └── project.godot    # Godot project config
├── web/                 # Next.js web application
│   ├── app/             # Next.js App Router pages
│   ├── lib/             # Auth and utility functions
│   └── public/game/     # Godot web export destination
├── server/              # Socket.io multiplayer server
│   ├── src/             # TypeScript source
│   └── Dockerfile       # Cloud Run deployment
└── package.json         # Yarn workspaces root
```

## Prerequisites

### Required Software

1. **Node.js 18+** - [Download](https://nodejs.org/)
2. **Yarn** - `npm install -g yarn`
3. **Godot 4.3** - [Download](https://godotengine.org/download)
   - Choose "Godot Engine" (standard version, NOT .NET)
   - This is a portable executable - no installer needed

### Godot Web Export Templates

To export the game for web, you need to install export templates:
1. Open Godot
2. Go to Editor → Manage Export Templates
3. Click "Download and Install"

## Quick Start

### 1. Install Dependencies

```bash
# From project root
yarn install
```

### 2. Set Up Environment Variables

**Web App** (`web/.env.local`):
```bash
# Copy the example and fill in values
cp web/env.example web/.env.local
```

Required variables:
- `AUTH_SECRET` - Generate with `openssl rand -base64 32`
- `JWT_SECRET` - Shared secret for game tokens
- `DISCORD_CLIENT_ID` - From Discord Developer Portal
- `DISCORD_CLIENT_SECRET` - From Discord Developer Portal

**Server** (`server/.env`):
```bash
cp server/env.example server/.env
```

### 3. Run Development Servers

In separate terminals:

```bash
# Terminal 1: Next.js web app
yarn dev

# Terminal 2: Game server
yarn dev:server
```

### 4. Open the Game

Open http://localhost:3000 in your browser.

### 5. Test the Godot Project (Optional)

1. Open Godot 4.3
2. Click "Import" and select `godot/project.godot`
3. Press F5 or click the Play button

## Discord OAuth Setup

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a new application
3. Go to OAuth2 → General
4. Add redirect URL: `http://localhost:3000/api/auth/callback/discord`
5. Copy Client ID and Client Secret to your `.env.local`

## Export Godot Game for Web

### Using Godot Editor (Recommended)

1. Open the Godot project
2. Go to Project → Export
3. Select "Web" preset
4. Click "Export Project"
5. Save to `web/public/game/index.html`

### Using Command Line

```bash
# From project root
cd godot
godot --headless --export-release "Web" ../web/public/game/index.html
```

## Deployment

### Deploy Web App to Vercel

1. Push your code to GitHub
2. Import the repository in [Vercel](https://vercel.com)
3. Set the root directory to `web`
4. Add environment variables in Vercel dashboard
5. Deploy!

Environment variables needed:
- `AUTH_SECRET`
- `JWT_SECRET`
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `NEXT_PUBLIC_GAME_SERVER_URL` (your Cloud Run URL)

### Deploy Server to Google Cloud Run

```bash
# Authenticate with Google Cloud
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# Deploy
cd server
gcloud run deploy snake-server \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --timeout 3600 \
  --set-env-vars "JWT_SECRET=your-secret,CORS_ORIGIN=https://your-app.vercel.app"
```

### Cloud Run Configuration Notes

- **Timeout**: Set to 3600s (max) for WebSocket connections
- **Min instances**: Set to 0 for auto-sleep, 1 for no cold starts
- **WebSocket Wake-up**: Clients should ping `/health` before connecting

## Game Controls

- **Move**: Mouse cursor (snake follows)
- **Boost**: Click or Space (uses up length)

## Architecture

```
┌─────────────────────────────────────────┐
│         Vercel (Next.js)                │
│  • Landing page & auth                  │
│  • Discord OAuth                        │
│  • Embeds Godot game                    │
│  • Generates game JWT tokens            │
└────────────────┬────────────────────────┘
                 │
                 │ REST (auth) + WebSocket (game)
                 ▼
┌─────────────────────────────────────────┐
│       Google Cloud Run                  │
│  • Socket.io server                     │
│  • Game state management                │
│  • JWT validation                       │
│  • HTTP endpoints for wake-up           │
└────────────────┬────────────────────────┘
                 │
                 │ WebSocket
                 ▼
┌─────────────────────────────────────────┐
│         Godot Web Export                │
│  • Game client                          │
│  • WebSocket connection                 │
│  • JavaScript bridge for auth           │
└─────────────────────────────────────────┘
```

## Godot Key Concepts (for TypeScript developers)

| Godot Concept | TypeScript Equivalent |
|---------------|----------------------|
| Scene (.tscn) | React component |
| Node | DOM element |
| Script (.gd) | Component logic |
| Signal | EventEmitter |
| @export | Props |
| _ready() | componentDidMount |
| _process(delta) | requestAnimationFrame |
| _physics_process(delta) | Fixed timestep game loop |

## Development Tips

### Hot Reloading

- **Next.js**: Automatic hot reload
- **Server**: Uses `tsx watch` for auto-restart
- **Godot**: Re-export to `web/public/game/` after changes

### Testing Multiplayer Locally

Open multiple browser tabs/windows to simulate multiple players.

### Debugging WebSocket

The server logs all connections and disconnections. Check the terminal running `yarn dev:server`.

## Troubleshooting

### "SharedArrayBuffer is not defined" in browser

This is a CORS/security issue. The Next.js app is configured to send the required headers, but you may need to:
1. Use HTTPS in production
2. Check browser console for specific errors

### Godot export fails

1. Make sure export templates are installed
2. Check that the export path exists (`web/public/game/`)
3. Try exporting with "Export with Debug" first

### WebSocket connection fails

1. Check that the server is running
2. Verify `NEXT_PUBLIC_GAME_SERVER_URL` is correct
3. Check browser console for CORS errors

## License

MIT

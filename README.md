# POKIE TAG — Setup Guide

## How it works

```
Players ──WebSocket──► server.js ──WebSocket──► Players
```

- `server.js` — the game server (runs on your machine or Render.com)
- `tag-game.html` — the game (open directly in any browser, no install)
- No PeerJS. No third-party relays. No API keys. Completely free.

---

## OPTION A — Play on the same WiFi (LAN)

Good for: friends in the same house/classroom.

### Step 1 — Install Node.js
Download from https://nodejs.org (choose the LTS version). Install it.

### Step 2 — Set up the server

Create a folder called `pokietag` and put `server.js` and `package.json` inside it.

Open a terminal in that folder and run:

```
npm install
node server.js
```

You should see:
```
🎮  Pokie Tag server  →  ws://localhost:3000
```

### Step 3 — Find your local IP address

**Windows:** Open Command Prompt → type `ipconfig` → look for `IPv4 Address` (e.g. `192.168.1.42`)

**Mac:** Open Terminal → type `ipconfig getifaddr en0`

**Linux:** Open Terminal → type `hostname -I`

### Step 4 — Edit tag-game.html

Open `tag-game.html` in a text editor. Find this line near the top of the `<script>`:

```javascript
const SERVER_URL = 'ws://localhost:3000';
```

Change it to your local IP:

```javascript
const SERVER_URL = 'ws://192.168.1.42:3000';
```

(Replace `192.168.1.42` with your actual IP from Step 3)

### Step 5 — Share the file

Send `tag-game.html` to your friends (via USB, AirDrop, Google Drive, etc).  
Everyone opens the file in their browser.  
**The server must stay running** the whole time you play.

---

## OPTION B — Play over the internet (different networks)

Good for: friends in different locations.

Use **Render.com** — 100% free, no credit card required.

### Step 1 — Create a GitHub repository

1. Go to https://github.com and sign up (free)
2. Click **New repository** → name it `pokietag-server`
3. Set it to **Public** → click **Create repository**
4. Upload `server.js` and `package.json` to the repository

### Step 2 — Deploy on Render

1. Go to https://render.com and sign up with your GitHub account (free)
2. Click **New** → **Web Service**
3. Connect your `pokietag-server` repository
4. Fill in the settings:
   - **Name:** `pokietag-server` (or anything you like)
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Instance Type:** `Free`
5. Click **Create Web Service**
6. Wait ~2 minutes for it to deploy
7. Copy your URL — it looks like: `https://pokietag-server-xxxx.onrender.com`

### Step 3 — Edit tag-game.html

Open `tag-game.html` in a text editor. Find:

```javascript
const SERVER_URL = 'ws://localhost:3000';
```

Change it to your Render URL, replacing `https://` with `wss://`:

```javascript
const SERVER_URL = 'wss://pokietag-server-xxxx.onrender.com';
```

### Step 4 — Share the file

Send the updated `tag-game.html` to your friends.  
Everyone opens it in their browser — done!

> ⚠️ **Free tier note:** Render's free tier spins down after 15 minutes of inactivity.
> The first player to connect may wait ~30 seconds for the server to wake up.
> After that it's fast. To avoid this, one player can just visit your Render URL
> in a browser tab before everyone else joins.

---

## How to play

| Action | Key |
|--------|-----|
| Move | Arrow keys or WASD |
| (Mobile) | On-screen D-pad appears automatically |

**Room flow:**
1. One player clicks **Create a Room** → shares the 6-letter code
2. Other players click **Join a Room** → enter the code
3. Host clicks **Start Game** when everyone is in the lobby
4. The random "IT" player must tag everyone else
5. Survive the longest to win!

---

## Troubleshooting

**"Cannot reach the game server"**
- Make sure `node server.js` is running
- Check the `SERVER_URL` in `tag-game.html` matches your IP/URL exactly
- If on LAN: make sure everyone is on the same WiFi network
- If on Render: make sure you used `wss://` not `https://`

**"Room not found"**
- The room code is case-insensitive but must be exactly 6 characters
- Make sure the host's server is still running

**Server works locally but not online**
- Double-check the Render URL is correct (no trailing slash)
- Make sure Render shows "Live" status in the dashboard

**Players can't see each other move**
- The host's computer runs the game physics — make sure the host has a stable connection
- Try a wired connection instead of WiFi for the host

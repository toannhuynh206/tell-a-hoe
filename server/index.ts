import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import { Server } from 'socket.io'
import { TEAM_COUNT } from '../src/game/constants.ts'
import { DEV_PARTY_PORT, PARTY_PORT, PHONE_PATH, REMOTE_PATH } from '../src/shared/protocol.ts'
import { lanAddress } from './network.ts'
import { attachParty, type PartyServer } from './party.ts'

const isDev = process.env.NODE_ENV === 'development'
const port = Number(process.env.PORT ?? (isDev ? DEV_PARTY_PORT : PARTY_PORT))
/** The port phones open in their browser: Vite's in development, this server's otherwise. */
const publicPort = Number(process.env.PUBLIC_PORT ?? port)

const distDir = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')
// Pages are always re-checked so a refresh never runs an old build; hashed assets can be cached forever.
const serveApp = existsSync(distDir)
  ? sirv(distDir, {
      single: true,
      etag: true,
      setHeaders: (res, pathname) =>
        res.setHeader('Cache-Control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'),
    })
  : null

const http = createServer((req, res) => {
  if (serveApp) {
    serveApp(req, res)
    return
  }
  res.writeHead(404, { 'content-type': 'text/plain' })
  res.end(isDev ? 'In development, open the Vite URL instead.' : 'No build found. Run "npm run build" first.')
})

// Phones on the Wi-Fi load the page from another origin in development, so allow any origin.
// Host privileges are checked separately (loopback only), not by CORS.
const io: PartyServer = new Server(http, { cors: { origin: true }, maxHttpBufferSize: 64 * 1024 })

const lanIp = lanAddress()
const origin = `http://${lanIp}:${publicPort}`
const joinUrl = `${origin}${PHONE_PATH}`
const remoteUrlFor = (key: string) => `${origin}${REMOTE_PATH}?key=${key}`
const teamIds = Array.from({ length: TEAM_COUNT }, (_, i) => `team-${i + 1}`)

attachParty(io, { joinUrl, remoteUrlFor, teamIds })

http.on('error', (error: NodeJS.ErrnoException) => {
  const hint = error.code === 'EADDRINUSE' ? ` Port ${port} is busy; stop the other process or set PORT.` : ''
  console.error(`Party server failed to start.${hint}`, error.message)
  process.exit(1)
})

http.listen(port, '0.0.0.0', () => {
  const hostUrl = `http://localhost:${publicPort}`
  console.info(
    [
      '',
      '  Tell a Hoe to Tell a Hoe: party server running',
      `  Host screen (open on this laptop):  ${hostUrl}`,
      `  Phones join at (same Wi-Fi):        ${joinUrl}`,
      lanIp === 'localhost' ? '  No Wi-Fi address found; phones will not be able to connect.' : '',
      '',
    ].join('\n'),
  )
})

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { teamStyle } from '../game/teams'
import type { Team } from '../game/types'
import type { PartyStatus } from '../party/useHostParty'
import { PRACTICE_PATH } from '../shared/protocol'
import './JoinPanel.css'

interface Props {
  readonly status: PartyStatus
  readonly problem: string | null
  readonly joinUrl: string | null
  readonly teams: readonly Team[]
  readonly connectedTeamIds: readonly string[]
  readonly remoteUrl: string | null
  readonly remoteCount: number
  readonly onRotateRemote: () => void
}

const QR_OPTIONS = { margin: 1, width: 360, color: { dark: '#0a2219', light: '#fbfaf7' } }

function useQrCode(url: string | null): string | null {
  const [qr, setQr] = useState<{ url: string; src: string } | null>(null)

  useEffect(() => {
    if (!url) return undefined
    let cancelled = false
    QRCode.toDataURL(url, QR_OPTIONS)
      .then((src) => !cancelled && setQr({ url, src }))
      .catch((error: unknown) => console.warn('Could not draw the join QR code.', error))
    return () => {
      cancelled = true
    }
  }, [url])

  return qr && qr.url === url ? qr.src : null
}

/** A phone-sized window for the remote, for when the host is on a computer instead of a phone. */
const REMOTE_WINDOW = 'popup,width=420,height=860'

function OpenHereButton({ remoteUrl }: { readonly remoteUrl: string | null }) {
  if (!remoteUrl) return null
  return (
    <button type="button" className="button button--small" onClick={() => window.open(remoteUrl, 'host-remote', REMOTE_WINDOW)}>
      Open remote on this computer
    </button>
  )
}

/**
 * The host's own phone remote. Its QR stays hidden until asked for, because whoever scans it
 * can run the game; once a remote connects it hides again.
 */
function HostRemote({ remoteUrl, remoteCount, onRotateRemote }: Pick<Props, 'remoteUrl' | 'remoteCount' | 'onRotateRemote'>) {
  const [showing, setShowing] = useState(false)
  const visible = showing && remoteCount === 0
  const qr = useQrCode(visible ? remoteUrl : null)

  if (remoteCount > 0) {
    return (
      <div className="join__remote">
        <p className="join__remote-status">Host remote connected</p>
        <button type="button" className="button button--small" onClick={onRotateRemote}>
          New remote link
        </button>
      </div>
    )
  }

  if (!visible) {
    return (
      <div className="join__remote">
        <button type="button" className="button button--small" onClick={() => setShowing(true)}>
          Show host remote QR
        </button>
        <OpenHereButton remoteUrl={remoteUrl} />
      </div>
    )
  }

  return (
    <div className="join__remote join__remote--open">
      {qr ? <img className="join__qr join__qr--small" src={qr} alt="QR code for the host remote" /> : <div className="join__qr join__qr--small" />}
      <div>
        <p className="join__remote-status">Host remote</p>
        <p className="join__note">Scan with your own phone only. It controls the game.</p>
        {remoteUrl && <p className="join__remote-url">{remoteUrl.replace(/^https?:\/\//, '')}</p>}
        <OpenHereButton remoteUrl={remoteUrl} />
        <button type="button" className="button button--small" onClick={() => setShowing(false)}>
          Hide
        </button>
      </div>
    </div>
  )
}

/** QR code and link for team captains, with who has joined so far. */
export function JoinPanel({ status, problem, joinUrl, teams, connectedTeamIds, remoteUrl, remoteCount, onRotateRemote }: Props) {
  const qr = useQrCode(status === 'online' ? joinUrl : null)

  if (status !== 'online' || !joinUrl) {
    return (
      <section className="join join--unavailable" aria-label="Join from phones">
        <p>{status === 'connecting' ? 'Connecting to the party server…' : problem}</p>
      </section>
    )
  }

  return (
    <section className="join" aria-label="Join from phones">
      {qr ? <img className="join__qr" src={qr} alt={`QR code for ${joinUrl}`} /> : <div className="join__qr" />}
      <div className="join__text">
        <p className="join__title">Team captains, join on your phone</p>
        <p className="join__url">{joinUrl.replace(/^https?:\/\//, '')}</p>
        <p className="join__note">Same Wi-Fi as this laptop. One phone per team.</p>
        <ul className="join__teams" aria-label="Phones connected">
          {teams.map((team, i) => {
            const connected = connectedTeamIds.includes(team.id)
            return (
              <li key={team.id} className={`join__team ${connected ? 'join__team--on' : ''}`} style={teamStyle(i)}>
                {team.name}: {connected ? 'phone connected' : 'waiting'}
              </li>
            )
          })}
        </ul>
        <HostRemote remoteUrl={remoteUrl} remoteCount={remoteCount} onRotateRemote={onRotateRemote} />
        <a className="join__practice" href={PRACTICE_PATH} target="_blank" rel="noreferrer">
          Testing alone? Open practice phones
        </a>
      </div>
    </section>
  )
}

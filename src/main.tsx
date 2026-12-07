import '@fontsource/shrikhand'
import '@fontsource/young-serif'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { setSoundEnabled } from './audio/engine'
import { PhoneApp } from './phone/PhoneApp'
import { PracticePhones } from './phone/PracticePhones'
import { RemoteApp } from './remote/RemoteApp'
import { PHONE_PATH, PRACTICE_PATH, REMOTE_PATH } from './shared/protocol'
import './styles/tokens.css'
import './index.css'

const isTvPath = (path: string) => ![PHONE_PATH, REMOTE_PATH, PRACTICE_PATH].some((p) => path.startsWith(p))

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element in index.html')

/** One build, four screens: the TV, team phones (/play), the host's remote (/remote), and practice phones (/practice). */
/** Only the TV makes sound: phones, the remote and practice phones never do. */
function pageFor(path: string) {
  if (!isTvPath(path)) setSoundEnabled(false)
  if (path.startsWith(REMOTE_PATH)) return <RemoteApp />
  if (path.startsWith(PRACTICE_PATH)) return <PracticePhones />
  if (path.startsWith(PHONE_PATH)) return <PhoneApp />
  return <App />
}

createRoot(root).render(<StrictMode>{pageFor(window.location.pathname)}</StrictMode>)

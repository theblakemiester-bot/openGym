// "Google Sheet sync" in Settings (web app only): connect this browser to the sync script in your
// Google Sheet (docs/dev/APPS_SCRIPT_SYNC.md). The address and a one-time code are all it needs.
import { useState } from 'react'
import { t } from '../lib/i18n.js'
import { Section, Row, Button, TextField } from './ui.jsx'
import { connectScriptServer, disconnectScriptServer } from '../lib/api.js'

function savedConnection() {
  try { return JSON.parse(localStorage.getItem('gym_script_server') || 'null') } catch { return null }
}

export default function SheetSync() {
  const [saved, setSaved] = useState(savedConnection)
  const [base, setBase] = useState(saved?.base || '')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const connect = async () => {
    setBusy(true); setError('')
    try {
      await connectScriptServer(base.trim(), code)
      setSaved(savedConnection())
      setCode('')
    } catch (e) {
      setError(e?.message || t('Could not connect'))
    } finally { setBusy(false) }
  }
  const disconnect = () => {
    disconnectScriptServer()
    setSaved(null)
    setError('')
  }

  return (
    <Section title={t('Google Sheet sync')} footer={t('Keeps your data in your Google Sheet, so it is the same on every visit. Paste the script address and a fresh pairing code from the script.')}>
      {saved ? (
        <Row title={t('Connected')} subtitle={saved.user?.name ? t('Signed in as {0}', saved.user.name) : ''}>
          <Button size="sm" onClick={disconnect}>{t('Disconnect')}</Button>
        </Row>
      ) : (
        <>
          <div className="small dim" style={{ marginTop: 8 }}>{t('Script address')}</div>
          <TextField value={base} onChange={e => setBase(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" />
          <div className="small dim" style={{ marginTop: 8 }}>{t('Pairing code')}</div>
          <TextField value={code} onChange={e => setCode(e.target.value)} autoCapitalize="characters" />
          {error && <div className="small" style={{ color: 'var(--red)', margin: '8px 0' }}>{error}</div>}
          <Row>
            <Button variant="primary" disabled={busy || !base.trim() || !code.trim()} onClick={connect}>{busy ? t('Connecting…') : t('Connect')}</Button>
          </Row>
        </>
      )}
    </Section>
  )
}

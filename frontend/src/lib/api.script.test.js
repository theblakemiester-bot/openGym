// The Google Apps Script sync server (see api() in api.js): every call is one text/plain POST
// carrying { path, method, token, body }, and the answer's `status` is the HTTP status.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { api, setRemoteAuth, isScriptServer } from './api.js'

const SCRIPT = 'https://script.google.com/macros/s/TEST/exec'

describe('isScriptServer', () => {
  it('recognises Apps Script web apps and nothing else', () => {
    expect(isScriptServer(SCRIPT)).toBe(true)
    expect(isScriptServer('https://gym.example.com')).toBe(false)
    expect(isScriptServer('not a url')).toBe(false)
  })
})

describe('api() through the sync script', () => {
  let calls
  beforeEach(() => {
    calls = []
    setRemoteAuth(SCRIPT, 'tok123')
  })
  afterEach(() => {
    setRemoteAuth('', null)
    vi.unstubAllGlobals()
  })
  const stub = answer => vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))

  it('sends a simple POST with the token in the body, no Authorization header', async () => {
    stub({ rev: 1, wid: 'w1' })
    const out = await api('/api/data', { method: 'PUT', body: JSON.stringify({ state: { a: 1 }, baseRev: 0 }) })
    expect(out).toEqual({ rev: 1, wid: 'w1' })
    expect(calls[0].url).toBe(SCRIPT)
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.headers['Content-Type']).toBe('text/plain;charset=utf-8')
    expect(calls[0].init.headers.Authorization).toBeUndefined()
    expect(JSON.parse(calls[0].init.body)).toEqual({ path: '/api/data', method: 'PUT', token: 'tok123', body: { state: { a: 1 }, baseRev: 0 } })
  })

  it('turns an in-body 409 into an error the store can read', async () => {
    stub({ status: 409, error: 'conflict', rev: 5, state: { a: 2 } })
    await expect(api('/api/data', { method: 'PUT', body: JSON.stringify({ state: {}, baseRev: 3 }) }))
      .rejects.toMatchObject({ status: 409, data: { rev: 5, state: { a: 2 } } })
  })

  it('a GET still goes through as a POST with method GET', async () => {
    stub({ state: {}, rev: 0 })
    await api('/api/data')
    expect(JSON.parse(calls[0].init.body)).toMatchObject({ path: '/api/data', method: 'GET' })
  })
})

describe('pairing through the sync script', () => {
  afterEach(() => { setRemoteAuth('', null); vi.unstubAllGlobals() })
  it('redeems a code in one simple POST and keeps the token', async () => {
    const store = new Map()
    vi.stubGlobal('localStorage', { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) })
    const seen = []
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      seen.push(JSON.parse(init.body))
      return new Response(JSON.stringify({ token: 'T', user: { id: 'me', name: 'Blake' } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    const { connectScriptServer } = await import('./api.js')
    const user = await connectScriptServer(SCRIPT, ' abc123 ')
    expect(user).toEqual({ id: 'me', name: 'Blake' })
    expect(seen[0]).toMatchObject({ path: '/api/pair/redeem', body: { code: 'abc123' } })
    expect(JSON.parse(store.get('gym_script_server'))).toMatchObject({ base: SCRIPT, token: 'T' })
  })
})

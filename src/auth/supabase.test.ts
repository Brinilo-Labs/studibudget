import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  localStorage.clear()
  window.history.replaceState({}, '', '/')
  vi.resetModules()
})

describe('Supabase-Client', { tags: ['negativ'] }, () => {
  it.each([
    ['ohne Adresse', '', 'anon'],
    ['ohne Schlüssel', 'http://127.0.0.1:54321', ''],
    ['ohne beides', '', ''],
  ])('%s gibt es keinen Client (App meldet «Server nicht konfiguriert»)', async (_n, url, key) => {
    vi.stubEnv('VITE_SUPABASE_URL', url)
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', key)
    const { supabase } = await import('./supabase')
    expect(supabase).toBeNull()
  })
  it('mit Adresse und Schlüssel gibt es einen Client', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key')
    const { supabase } = await import('./supabase')
    expect(supabase).not.toBeNull()
  })

  it.each([
    ['recovery', 'Passwort vergessen', true],
    ['signup', 'E-Mail bestätigen', false],
  ])(
    'Link «%s» (%s) wird erkannt, auch wenn er vor dem ersten Zeichnen eingelöst ist (Regression #235): %s',
    async (art, _name, erwartet) => {
      vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
      vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key')
      const teil = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
      const jwt = `${teil({ alg: 'HS256', typ: 'JWT' })}.${teil({ sub: 'u', exp: 4102444800 })}.eA`
      vi.stubGlobal('fetch', async () =>
        Response.json({
          access_token: jwt,
          refresh_token: 'r',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: 4102444800,
          user: { id: 'u', email: 'anna@example.com' },
        }),
      )
      const verifier = art === 'recovery' ? 'verifier/recovery' : 'verifier'
      localStorage.setItem('sb-127-auth-token-code-verifier', JSON.stringify(verifier))
      window.history.replaceState({}, '', '/studibudget/?code=abc')

      // Jeder Fall lädt das Modul neu; supabase-js warnt dann vor mehreren Clients.
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { supabase, isRecoverySession } = await import('./supabase')
      const { data } = await supabase!.auth.getSession()
      expect(data.session?.user.email).toBe('anna@example.com')
      expect(isRecoverySession()).toBe(erwartet)
      for (const [text] of warn.mock.calls) expect(text).toContain('Multiple GoTrueClient')
    },
  )
})

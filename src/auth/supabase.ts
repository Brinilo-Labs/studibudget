import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null, wenn der Server nicht konfiguriert ist (siehe .env.example). */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        // PKCE: Links aus E-Mails kommen mit ?code=… zurück und passen damit zum Hash-Routing.
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
      })
    : null

let recovery = false
// Der Client löst den Link aus der Mail schon beim Laden der Seite ein. Wer erst nach dem ersten Zeichnen zuhört, verpasst
// das Ereignis, wenn der Server schneller ist; deshalb hört die App hier zu, sobald es den Client gibt.
supabase?.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') recovery = true
  else if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') recovery = false
})

/** Stammt die Sitzung aus dem Link «Passwort vergessen»? Verlässlich, sobald `getSession` geantwortet hat. */
export const isRecoverySession = () => recovery

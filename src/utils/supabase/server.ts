import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database'

function getCredentials() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL. Please define it in your .env.local file.'
    )
  }

  if (!supabaseKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY). Please define it in your .env.local file.'
    )
  }

  return { supabaseUrl, supabaseKey }
}

/**
 * Creates a Supabase client for Server Components, Route Handlers, and Server Actions.
 * Strongly typed with the generated Database schema.
 * Supports passing an explicit cookieStore or awaiting cookies() automatically.
 */
export function createClient(
  cookieStore: Awaited<ReturnType<typeof cookies>>
): ReturnType<typeof createServerClient<Database>>
export function createClient(): Promise<ReturnType<typeof createServerClient<Database>>>
export function createClient(
  cookieStore?: Awaited<ReturnType<typeof cookies>>
) {
  const { supabaseUrl, supabaseKey } = getCredentials()

  if (cookieStore) {
    return createServerClient<Database>(supabaseUrl, supabaseKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Server Component ignore
          }
        },
      },
    })
  }

  return (async () => {
    const store = await cookies()
    return createServerClient<Database>(supabaseUrl, supabaseKey, {
      cookies: {
        getAll() {
          return store.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              store.set(name, value, options)
            )
          } catch {
            // Server Component ignore
          }
        },
      },
    })
  })()
}

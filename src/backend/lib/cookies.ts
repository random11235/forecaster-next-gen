// The backend's two cookies (#543; spec #399's "Sign-in" and "Sessions"): `__Host-oauth`, holding sign-in's `state`
// and PKCE verifier for 10 minutes, and `__Host-session`, the user ID and the session's secret. `__Host-` makes the
// browser keep each to this origin alone, over HTTPS, at `Path=/`.

export const OAUTH_COOKIE = '__Host-oauth'
export const SESSION_COOKIE = '__Host-session'

/** The value of cookie `name` that `request` carries, if any. */
export function cookieOf(request: Request, name: string): string | undefined {
  for (const pair of (request.headers.get('Cookie') ?? '').split(';')) {
    const [key, ...value] = pair.trim().split('=')
    if (key === name) return value.join('=')
  }
  return undefined
}

/** The `SameSite` attribute each value gives: `lax` still sends the cookie with a top-level visit from another site, `strict` never. */
const SAME_SITE = { lax: 'Lax', strict: 'Strict' } as const

/** The `Set-Cookie` header setting `name` to `value` for `maxAgeSeconds`, sent with requests from other sites as `sameSite` says. */
export function setCookie(name: string, value: string, maxAgeSeconds: number, sameSite: keyof typeof SAME_SITE): [string, string] {
  return ['Set-Cookie', `${name}=${value}; Max-Age=${maxAgeSeconds}; Path=/; Secure; HttpOnly; SameSite=${SAME_SITE[sameSite]}`]
}

/** The `Set-Cookie` header deleting `name`. */
export const clearCookie = (name: string): [string, string] => ['Set-Cookie', `${name}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`]

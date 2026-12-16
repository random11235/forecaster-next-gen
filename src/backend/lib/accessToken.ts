// The access token a proxied read sends GitHub (#545): the one place the proxy asks for it, so that refreshing an
// expired one (#546) changes only this call.
import type { BackendContext } from './context.js'
import type { SignedIn } from './sessions.js'

/** The signed-in user's access token, or none when they must sign in again. */
export async function accessTokenOf(_context: BackendContext, session: SignedIn): Promise<string | undefined> {
  return session.tokens.accessToken
}

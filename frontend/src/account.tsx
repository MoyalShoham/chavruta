import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { User } from './types'

interface Account {
  user: User | null
  /** reads the account again: its plan and how many free questions are left */
  refresh: () => void
  /** someone reading without an account, on a server that allows it */
  guest?: boolean
  /** counts the sign-ins and sign-outs: what is personal is read again when it changes */
  session?: number
  /** the session was found to have ended, by no press of theirs: whoever is at the screen now may be
   * someone else, so what is personal is hidden until they sign in (Personal) */
  away?: boolean
  /** opens the sign-in over the screen as it is */
  signIn?: () => void
  /** this server lets anyone open an account ... */
  canSignUp?: boolean
  /** ... who has the invite code */
  needsCode?: boolean
  /** a new anatomy is part of a subscription */
  billing?: boolean
  /** opening an account takes consent (ClosedStatus.legal) */
  legal?: boolean
}

export const AccountContext = createContext<Account>({ user: null, refresh: () => undefined })

export const useAccount = () => useContext(AccountContext)

/** Calls `forget` when the person who was signed in is not any more (they left, or someone else signed
 * in over the same screen), so that nothing of theirs stays on it, not for one frame. */
export function useForget(forget: () => void) {
  const id = useContext(AccountContext).user?.id
  const was = useRef(id)
  useLayoutEffect(() => {
    if (was.current !== undefined && was.current !== id) forget()
    was.current = id
  }, [id])
}

/** What belongs to an account, inside a screen that is open to everyone. It is hidden and not taken away
 * while they are signed out by the clock: what they were writing is there again when they are back. */
export function Personal({ children }: { children: ReactNode }) {
  return (
    <div className="personal" hidden={!!useAccount().away}>
      {children}
    </div>
  )
}

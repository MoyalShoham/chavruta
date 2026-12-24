import { createContext, useContext, useEffect, useRef } from 'react'
import type { User } from './types'

interface Account {
  user: User | null
  /** reads the account again: its plan and how many free questions are left */
  refresh: () => void
  /** someone reading without an account, on a server that allows it */
  guest?: boolean
  /** counts the sign-ins and sign-outs: what is personal is read again when it changes */
  session?: number
  /** opens the sign-in over the screen as it is; `after` runs once the same person is back in */
  signIn?: (after?: () => void) => void
  /** this server lets anyone open an account ... */
  canSignUp?: boolean
  /** ... who has the invite code */
  needsCode?: boolean
  /** a new anatomy is part of a subscription */
  billing?: boolean
}

export const AccountContext = createContext<Account>({ user: null, refresh: () => undefined })

export const useAccount = () => useContext(AccountContext)

/** Calls `forget` when the person who was signed in is not any more (they left, or someone else signed
 * in over the same screen), so that nothing of theirs stays on it. */
export function useForget(forget: () => void) {
  const id = useContext(AccountContext).user?.id
  const was = useRef(id)
  useEffect(() => {
    if (was.current !== undefined && was.current !== id) forget()
    was.current = id
  }, [id])
}

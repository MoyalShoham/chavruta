import { createContext, useContext } from 'react'
import type { User } from './types'

interface Account {
  user: User | null
  /** reads the account again: its plan and how many free questions are left */
  refresh: () => void
}

export const AccountContext = createContext<Account>({ user: null, refresh: () => undefined })

export const useAccount = () => useContext(AccountContext)

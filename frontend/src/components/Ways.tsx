import { BookOpenText, Cog, MessageCircleQuestionMark } from 'lucide-react'
import { useI18n } from '../i18n'

/** The daf the "see a sugya as a machine" card opens: the first hand-written anatomy. */
const MACHINE_DAF = 'Berakhot 37b'

/** The three ways in: ask, learn a daf, see a sugya as a machine. A guest sees the machine first,
 * because it is ready and needs no account. */
export function Ways({
  onAsk,
  onOpen,
  machineFirst = false,
}: {
  /** given the button that was pressed */
  onAsk: (button: HTMLElement) => void
  onOpen: (ref: string, at?: number, play?: boolean) => void
  machineFirst?: boolean
}) {
  const { t } = useI18n()
  const ask = (
    <button key="ask" type="button" className="way" onClick={(e) => onAsk(e.currentTarget)}>
      <MessageCircleQuestionMark size={22} aria-hidden="true" />
      <strong>{t('wayAsk')}</strong>
      <span>{t('wayAskText')}</span>
    </button>
  )
  const daf = (
    <button key="daf" type="button" className="way" onClick={() => onOpen('Berakhot 2a')}>
      <BookOpenText size={22} aria-hidden="true" />
      <strong>{t('wayDaf')}</strong>
      <span>{t('wayDafText')}</span>
    </button>
  )
  const machine = (
    <button
      key="machine"
      type="button"
      className="way way-machine"
      onClick={() => onOpen(MACHINE_DAF, 0, true)}
    >
      <Cog size={22} aria-hidden="true" />
      <strong>{t('wayMachine')}</strong>
      <span>{t('wayMachineText')}</span>
    </button>
  )
  return (
    <section className="ways" aria-label={t('waysTitle')}>
      {machineFirst ? [machine, daf, ask] : [ask, daf, machine]}
    </section>
  )
}

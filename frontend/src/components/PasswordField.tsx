import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'
import { useI18n } from '../i18n'

/** A password box with a way to see what was typed, which spares a second box to repeat it in. */
export function PasswordField({
  label,
  value,
  onChange,
  kind,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  /** `new` for one being chosen, so a password manager offers to make and keep it */
  kind: 'current' | 'new'
}) {
  const { t } = useI18n()
  const id = useId()
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOff : Eye
  return (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <span className="password-box">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={kind === 'new' ? 'new-password' : 'current-password'}
          minLength={kind === 'new' ? 10 : undefined}
          maxLength={200}
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <button
          type="button"
          className="icon-btn"
          aria-label={t('showPassword')}
          title={t('showPassword')}
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}

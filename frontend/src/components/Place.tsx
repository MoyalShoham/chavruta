import { useI18n } from '../i18n'
import { placeLabel } from '../places'

/** A reference as its reader says it: "ברכות ל״ז ע״ב, שורה 5" in Hebrew, "Berakhot 37b:5" in English. */
export function Place({ of }: { of: string }) {
  const { lang } = useI18n()
  return <bdi>{placeLabel(of, lang)}</bdi>
}

import { useEffect, useState } from 'react'
import { api, post } from '../api'
import type { OpenReport } from '../anatomy/types'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import type { CorpusOverview } from '../types'
import { CATEGORY_HE } from '../ui'
import { ErrorNotice } from './ErrorNotice'
import { Reports } from './Review'

/** What learners reported in the written anatomies, over all the amudim: where the admin starts. */
function OpenReports({ onOpen }: { onOpen: (ref: string, step?: number) => void }) {
  const { t } = useI18n()
  const [reports, setReports] = useState<(OpenReport & { ref: string })[] | null>(null)
  const { failed, attempt } = useAttempt()
  const load = () =>
    attempt(() => api<(OpenReport & { ref: string })[]>('/api/anatomy/reports').then(setReports))
  useEffect(load, [])
  return (
    <section>
      <h2>{t('reports')}</h2>
      {failed && (
        <ErrorNotice lead={t('reportsUnread')} error={failed.error} onRetry={failed.again} />
      )}
      {reports?.length === 0 && <p className="muted">{t('noReports')}</p>}
      {reports && reports.length > 0 && (
        <Reports
          reports={reports}
          onOpen={(r) => r.ref && onOpen(r.ref, r.step ?? 0)}
          onResolved={load}
        />
      )}
    </section>
  )
}

export function Corpus({ onOpen }: { onOpen: (ref: string, step?: number) => void }) {
  const { t, lang } = useI18n()
  const [data, setData] = useState<CorpusOverview | null>(null)
  const { failed, attempt } = useAttempt()
  const load = () => api<CorpusOverview>('/api/corpus').then(setData)
  useEffect(() => {
    attempt(load)
  }, [])
  if (failed) return <ErrorNotice error={failed.error} onRetry={failed.again} />
  if (!data) return <p className="muted">…</p>
  return (
    <div className="corpus">
      <OpenReports onOpen={onOpen} />
      <div className="corpus-head">
        <span>
          {data.library.chunks.toLocaleString()} {t('chunks')} · {data.works.length} {t('works')}
        </span>
        <label>
          {t('strictness')}:{' '}
          <select
            value={data.strictness}
            onChange={(e) =>
              attempt(() =>
                post('/api/corpus/strictness', { strictness: e.target.value }).then(load),
              )
            }
          >
            <option value="strict">{t('strict')}</option>
            <option value="balanced">{t('balanced')}</option>
            <option value="lenient">{t('lenient')}</option>
          </select>
        </label>
        <span>
          {t('llmMode')}: <code>{data.llm_mode}</code>
        </span>
      </div>
      <p className="muted">{t('licenseNote')}</p>
      <table>
        <thead>
          <tr>
            <th>{t('works')}</th>
            <th>{t('chunks')}</th>
            <th>{t('embedded')}</th>
            <th>{t('versions')}</th>
            <th>{t('enabled')}</th>
          </tr>
        </thead>
        <tbody>
          {data.works.map((w) => (
            <tr key={w.id} className={w.enabled ? '' : 'disabled'}>
              <td>
                <strong>{lang === 'he' ? w.he_title : w.title}</strong>
                <div className="muted small">
                  {lang === 'he' ? (CATEGORY_HE[w.category] ?? w.category) : w.category}
                </div>
              </td>
              <td>
                {Object.entries(w.chunks)
                  .map(([l, n]) => `${l}: ${n}`)
                  .join(' · ')}
              </td>
              <td>{w.embedded}</td>
              <td>
                <ul className="versions">
                  {w.versions.map((v) => (
                    <li key={v.language + v.title} className={v.included ? 'included' : 'skipped'}>
                      <span className="badge">{v.included ? t('included') : t('skipped')}</span>{' '}
                      <bdi>{v.title}</bdi>{' '}
                      <span className="muted">
                        ({v.language}, {v.license})
                      </span>
                      {v.reason && <div className="muted small">{v.reason}</div>}
                    </li>
                  ))}
                </ul>
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={w.enabled}
                  aria-label={`${t('enabled')} ${lang === 'he' ? w.he_title : w.title}`}
                  onChange={(e) =>
                    attempt(() =>
                      post(`/api/corpus/works/${w.id}/enabled`, {
                        enabled: e.target.checked,
                      }).then(load),
                    )
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

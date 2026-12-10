import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PrintIcon } from '../../components/icons'
import { Button, ErrorMessage } from '../../components/ui'
import { currency, formatShortDate, parseLocalDate, todayISO } from '../../lib/format'
import { elementToPdf, loadScript, printUnsupported, shareFile } from '../../lib/pdf'
import { formatHours } from '../../lib/schedule'
import { supabase } from '../../lib/supabase'
import { toast } from '../../lib/toast'
import { must, useQuery } from '../../lib/useQuery'
import { quoteTotals } from '../Quotes/quotes'
import { useJobVisits } from './JobBoard'
import { CLOSED_JOB_STATUSES, JOB_STATUSES, normalizeJobStatus } from './jobStatus'

const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
const OPEN_STAGES = JOB_STATUSES.filter((s) => !CLOSED_JOB_STATUSES.includes(s.value)).map((s) => s.value)
const COMPLETE_RANGES = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All' },
]

/** Every quote's totals, grouped per job: the latest main quote and its options. */
function useJobQuotes() {
  return useQuery('job-report-quotes', async () => {
    const rows = must(
      await supabase
        .from('quotes')
        .select(
          'id, job_id, parent_quote_id, title, status, multiplier, labor_days, day_rate, proposal_date, created_at, updated_at, items:quote_items(quantity, unit_price, item_type)',
        ),
    )
    const byJob = {}
    const mains = rows
      .filter((q) => !q.parent_quote_id && q.job_id)
      .sort((a, b) => (b.updated_at || b.created_at).localeCompare(a.updated_at || a.created_at))
    for (const q of mains) {
      if (byJob[q.job_id]) continue // the most recently worked-on quote is the one that counts
      const options = rows.filter((o) => o.parent_quote_id === q.id)
      byJob[q.job_id] = {
        main: quoteTotals(q, q.items || []).total,
        options: options.reduce((sum, o) => sum + quoteTotals(o, o.items || []).total, 0),
        optionCount: options.length,
        proposalDate: q.proposal_date || (q.created_at || '').slice(0, 10),
      }
    }
    return byJob
  })
}

const dayMs = 24 * 60 * 60 * 1000
function daysSince(iso) {
  if (!iso) return null
  const start = new Date(iso)
  const today = parseLocalDate(todayISO())
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  return Math.max(0, Math.round((today - startDay) / dayMs))
}

const fileDate = () => {
  const [y, m, d] = todayISO().split('-')
  return `${m}.${d}.${y.slice(2)}`
}

/**
 * The job board as a report: one table per stage with a pipeline summary on
 * top. Prints landscape (or builds a PDF in the iPhone app) and exports to
 * an Excel spreadsheet with the same rows.
 */
export default function JobReport({ jobs }) {
  const [stages, setStages] = useState(OPEN_STAGES)
  const [showClosed, setShowClosed] = useState(false)
  const [completeRange, setCompleteRange] = useState('30')
  const [busy, setBusy] = useState(null)
  const docRef = useRef(null)
  const { data: visits, error: visitsError } = useJobVisits()
  const { data: quotes, error: quotesError } = useJobQuotes()

  const groups = useMemo(() => {
    const shown = JOB_STATUSES.filter((s) => stages.includes(s.value) || (showClosed && CLOSED_JOB_STATUSES.includes(s.value)))
    const cutoff = completeRange === 'all' ? null : Number(completeRange)
    return shown.map((s) => {
      const rows = jobs
        .filter((j) => normalizeJobStatus(j.status) === s.value)
        .map((j) => {
          const q = quotes?.[j.id]
          const v = visits?.[j.id]
          return {
            job: j,
            stage: s.label,
            days: daysSince(j.status_changed_at || j.updated_at || j.created_at),
            main: q?.main ?? null,
            options: q?.optionCount ? q.options : null,
            proposalDate: q?.proposalDate || null,
            next: v?.next || null,
            last: v?.last || null,
            hours: v?.hours || 0,
          }
        })
        .filter((r) => s.value !== 'complete' || cutoff === null || (r.days ?? 0) <= cutoff)
      if (s.value === 'scheduled') rows.sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999'))
      else rows.sort((a, b) => (b.days ?? 0) - (a.days ?? 0)) // longest waiting first
      const sum = (key) => rows.reduce((t, r) => t + (r[key] || 0), 0)
      return { ...s, rows, main: sum('main'), options: sum('options') }
    })
  }, [jobs, quotes, visits, stages, showClosed, completeRange])

  const allRows = groups.flatMap((g) => g.rows)
  const totals = { jobs: allRows.length, main: groups.reduce((t, g) => t + g.main, 0), options: groups.reduce((t, g) => t + g.options, 0) }
  const ranLabel = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })

  function toggleStage(value) {
    setStages((list) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]))
  }

  async function handlePrint() {
    if (!printUnsupported()) return window.print()
    const el = docRef.current
    if (!el) return
    setBusy('pdf')
    try {
      const blob = await elementToPdf(el, { width: 1000, orientation: 'landscape' })
      await shareFile(blob, `Job Board Report_${fileDate()}.pdf`, 'application/pdf')
    } catch (err) {
      toast(err.message || "Couldn't make the PDF", 'error')
    } finally {
      setBusy(null)
    }
  }

  async function handleExport() {
    setBusy('xlsx')
    try {
      if (!window.XLSX) await loadScript(XLSX_URL)
      const XLSX = window.XLSX
      const asDate = (iso) => (iso ? parseLocalDate(iso.slice(0, 10)) : null)
      const header = [
        'Stage',
        'Job',
        'Client',
        'Site address',
        'Days in stage',
        'Proposal date',
        'Quote total',
        'Options total',
        'Next visit',
        'Last visit',
        'Hours worked',
        'Notes',
      ]
      const body = allRows.map((r) => [
        r.stage,
        r.job.job_name,
        r.job.client?.client_name || '',
        r.job.site_address || '',
        r.days ?? '',
        asDate(r.proposalDate),
        r.main ?? '',
        r.options ?? '',
        asDate(r.next),
        asDate(r.last),
        r.hours ? Math.round(r.hours * 100) / 100 : '',
        r.job.notes || '',
      ])
      const jobsSheet = XLSX.utils.aoa_to_sheet([header, ...body], { cellDates: true, dateNF: 'mm/dd/yyyy' })
      jobsSheet['!cols'] = [16, 28, 24, 34, 8, 12, 12, 12, 12, 12, 8, 50].map((wch) => ({ wch }))
      jobsSheet['!autofilter'] = { ref: `A1:L${body.length + 1}` }
      for (let r = 2; r <= body.length + 1; r++) {
        for (const c of ['G', 'H']) if (jobsSheet[`${c}${r}`]) jobsSheet[`${c}${r}`].z = '$#,##0.00'
        for (const c of ['F', 'I', 'J']) if (jobsSheet[`${c}${r}`]) jobsSheet[`${c}${r}`].z = 'mm/dd/yyyy'
      }
      const summary = [
        ['Stage', 'Jobs', 'Quote total', 'Options total'],
        ...groups.map((g) => [g.label, g.rows.length, g.main, g.options]),
        ['Total', totals.jobs, totals.main, totals.options],
      ]
      const summarySheet = XLSX.utils.aoa_to_sheet(summary)
      summarySheet['!cols'] = [24, 8, 14, 14].map((wch) => ({ wch }))
      for (let r = 2; r <= summary.length; r++) for (const c of ['C', 'D']) summarySheet[`${c}${r}`].z = '$#,##0.00'
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary')
      XLSX.utils.book_append_sheet(wb, jobsSheet, 'Jobs')
      const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
      const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      await shareFile(new Blob([data], { type }), `Job Board Report_${fileDate()}.xlsx`, type)
    } catch (err) {
      toast(err.message || "Couldn't make the spreadsheet", 'error')
    } finally {
      setBusy(null)
    }
  }

  const money = (n) => (n === null || n === undefined ? '—' : currency(n))
  const loadingData = !quotes || !visits

  return (
    <div className="lg:relative lg:left-1/2 lg:w-[calc(100vw-3rem)] lg:max-w-[96rem] lg:-translate-x-1/2 print:static print:w-auto print:max-w-none print:translate-x-0">
      {/* Landscape paper while this report is on screen */}
      <style>{'@media print { @page { size: letter landscape; margin: 0.5in; } }'}</style>

      <div className="space-y-3 print:hidden">
        <ErrorMessage error={quotesError || visitsError} />
        <div className="flex flex-wrap gap-2" aria-label="Stages to include">
          {JOB_STATUSES.filter((s) => !CLOSED_JOB_STATUSES.includes(s.value)).map((s) => {
            const on = stages.includes(s.value)
            return (
              <button
                key={s.value}
                type="button"
                aria-pressed={on}
                onClick={() => toggleStage(s.value)}
                className={`min-h-10 rounded-full border px-3 text-sm font-semibold ${
                  on ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                {s.label}
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label className="flex min-h-10 items-center gap-2">
            <input type="checkbox" className="size-5 accent-blue-700" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
            Include lost / declined
          </label>
          {stages.includes('complete') && (
            <label className="flex min-h-10 items-center gap-2">
              Completed jobs
              <select
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-2"
                value={completeRange}
                onChange={(e) => setCompleteRange(e.target.value)}
              >
                {COMPLETE_RANGES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="flex gap-3">
          <Button className="flex-1" onClick={handlePrint} disabled={busy !== null || loadingData}>
            <PrintIcon className="size-5" /> {busy === 'pdf' ? 'Making PDF…' : printUnsupported() ? 'Make PDF' : 'Print / Save PDF'}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={handleExport} disabled={busy !== null || loadingData}>
            {busy === 'xlsx' ? 'Making spreadsheet…' : 'Export to Excel'}
          </Button>
        </div>
      </div>

      <article
        ref={docRef}
        className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-6 print:mt-0 print:border-0 print:p-0 print:text-[11px]"
      >
        <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-slate-900 pb-2">
          <div>
            <h2 className="text-lg font-bold">Job Board Report</h2>
            <div className="text-sm text-slate-600">Custom Weatherstrip, Inc.</div>
          </div>
          <div className="text-right text-xs text-slate-600">Run {ranLabel}</div>
        </header>

        {loadingData ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading quotes and visits…</p>
        ) : (
          <>
            {/* Pipeline summary */}
            <section className="mt-3">
              <table className="w-full max-w-xl text-sm">
                <thead>
                  <tr className="border-b border-slate-300 text-left text-xs text-slate-500 uppercase">
                    <th className="py-1 pr-3 font-semibold">Stage</th>
                    <th className="py-1 pr-3 text-right font-semibold">Jobs</th>
                    <th className="py-1 pr-3 text-right font-semibold">Quote total</th>
                    <th className="py-1 text-right font-semibold">Options</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.value} className="border-b border-slate-100">
                      <td className="py-1 pr-3">{g.label}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{g.rows.length}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{currency(g.main)}</td>
                      <td className="py-1 text-right tabular-nums text-slate-600">{g.options ? currency(g.options) : '—'}</td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td className="py-1 pr-3">Total</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{totals.jobs}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{currency(totals.main)}</td>
                    <td className="py-1 text-right tabular-nums">{totals.options ? currency(totals.options) : '—'}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            {groups.map((g) => (
              <section key={g.value} className="mt-5 break-inside-avoid-page">
                <h3 className="flex items-baseline justify-between border-b border-slate-400 pb-1 text-sm font-bold">
                  <span>
                    {g.label} <span className="font-normal text-slate-500">· {g.rows.length} {g.rows.length === 1 ? 'job' : 'jobs'}</span>
                  </span>
                  <span className="tabular-nums">{currency(g.main)}</span>
                </h3>
                {g.rows.length === 0 ? (
                  <p className="py-2 text-xs text-slate-400">No jobs</p>
                ) : (
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full min-w-[56rem] text-xs print:min-w-0">
                      <thead>
                        <tr className="text-left text-[10px] text-slate-500 uppercase">
                          <th className="py-1 pr-2 font-semibold">Job / client</th>
                          <th className="py-1 pr-2 font-semibold">Site address</th>
                          <th className="py-1 pr-2 text-right font-semibold">Days</th>
                          <th className="py-1 pr-2 font-semibold">Proposal</th>
                          <th className="py-1 pr-2 text-right font-semibold">Quote</th>
                          <th className="py-1 pr-2 text-right font-semibold">Options</th>
                          <th className="py-1 pr-2 font-semibold">Next visit</th>
                          <th className="py-1 pr-2 text-right font-semibold">Hours</th>
                          <th className="py-1 font-semibold">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.rows.map((r) => (
                          <tr key={r.job.id} className="border-t border-slate-100 align-top">
                            <td className="py-1 pr-2">
                              <Link to={`/jobs/${r.job.id}`} className="font-semibold text-blue-800 print:text-slate-900">
                                {r.job.job_name}
                              </Link>
                              {r.job.client?.client_name && r.job.client.client_name !== r.job.job_name && (
                                <div className="text-slate-500">{r.job.client.client_name}</div>
                              )}
                            </td>
                            <td className="py-1 pr-2 text-slate-600">{r.job.site_address || '—'}</td>
                            <td className={`py-1 pr-2 text-right tabular-nums ${r.days >= 14 && g.value !== 'complete' ? 'font-bold text-red-700' : ''}`}>
                              {r.days ?? '—'}
                            </td>
                            <td className="py-1 pr-2 whitespace-nowrap">{r.proposalDate ? formatShortDate(r.proposalDate) : '—'}</td>
                            <td className="py-1 pr-2 text-right tabular-nums">{money(r.main)}</td>
                            <td className="py-1 pr-2 text-right tabular-nums text-slate-600">{r.options === null ? '—' : currency(r.options)}</td>
                            <td className="py-1 pr-2 whitespace-nowrap">{r.next ? formatShortDate(r.next) : '—'}</td>
                            <td className="py-1 pr-2 text-right whitespace-nowrap tabular-nums">{r.hours ? formatHours(r.hours) : '—'}</td>
                            <td className="py-1 text-slate-600">
                              <span className="line-clamp-2 print:line-clamp-none">{r.job.notes || ''}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
            <p className="mt-4 text-[10px] text-slate-500">
              Days = days in the current stage. Quote = the job's main quote total (materials, markup, labor); options are priced
              separately. Red = 14 or more days in an open stage.
            </p>
          </>
        )}
      </article>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import PromptForm from '../components/PromptForm'
import template from '../workflows/anima-base-template.json'
import type {
  AnimaFormValues,
  AnimaOverrides,
  ComfyImage,
  BatchJob,
} from '../types'
import { ANIMA_BASIC_BINDINGS } from '../types'
import { extractDefaults } from '../lib/prompt-utils'
import { getWorkflowOptionsFn, submitPromptFn, checkPromptStatusFn } from '../server/comfy'

const defaults = extractDefaults(template, ANIMA_BASIC_BINDINGS) as AnimaFormValues

export const Route = createFileRoute('/build-prompt')({
  loader: () => getWorkflowOptionsFn(),
  component: RouteComponent,
})

function RouteComponent() {
  const [jobs, setJobs] = useState<BatchJob[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const { baseUrl, ...options } = Route.useLoaderData()

  async function handleQueue(runs: AnimaOverrides[]) {
    setJobs([])
    setSubmitting(true)
    setStatus(`Queuing ${runs.length} job${runs.length === 1 ? '' : 's'}…`)
    try {
      const queued: BatchJob[] = []
      for (const run of runs) {
        const { prompt_id } = await submitPromptFn({ data: run })
        queued.push({
          promptId: prompt_id,
          overrides: run,
          state: 'pending',
          images: [],
        })
        setJobs([...queued])
      }
      setStatus(`Queued ${queued.length} job${queued.length === 1 ? '' : 's'}`)
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSubmitting(false)
    }
  }

  const pendingKey = jobs
    .filter((j) => j.state === 'pending')
    .map((j) => j.promptId)
    .join(',')

  useEffect(() => {
    if (!pendingKey) return
    let cancelled = false
    const pendingIds = pendingKey.split(',')

    const interval = setInterval(async () => {
      try {
        const checks = await Promise.all(
          pendingIds.map(async (id) => ({
            id,
            result: await checkPromptStatusFn({ data: id }),
          })),
        )
        if (cancelled) return

        const updates = new Map(
          checks
            .filter(({ result }) => result.state !== 'pending')
            .map(({ id, result }) => [id, result]),
        )
        if (updates.size === 0) return

        setJobs((prev) =>
          prev.map((job) => {
            const hit = updates.get(job.promptId)
            return hit ? { ...job, state: hit.state, images: hit.images } : job
          }),
        )
      } catch (err) {
        if (!cancelled) {
          setStatus(`Poll error: ${err instanceof Error ? err.message : String(err)}`)
          clearInterval(interval)
        }
      }
    }, 1500)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [pendingKey])

  const doneCount = jobs.filter((j) => j.state === 'done').length

  return (
    <>
      <main className="page-wrap px-4 py-12">
        <PromptForm
          defaults={defaults}
          options={options}
          submitting={submitting}
          status={status}
          onSubmit={handleQueue}
        />
        <div>
          {jobs.length > 0 && (
            <div className="p-6 space-y-4">
              <p className="text-sm font-medium">
                Completed {doneCount} / {jobs.length}
              </p>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {jobs.map((job) => (
                  <div key={job.promptId} className="border rounded-lg p-3 space-y-2">
                    <div className="text-xs font-mono truncate">
                      {job.overrides.model ?? defaults.model}
                    </div>
                    <div className="text-xs font-mono truncate">
                      {job.overrides.model ?? defaults.model}
                    </div>
                    <div className="text-xs text-slate-500 font-mono truncate">
                      {job.overrides.sampler ?? defaults.sampler} / {job.overrides.scheduler ?? defaults.scheduler}
                    </div>

                    {job.state === 'pending' && (
                      <div className="text-xs text-slate-500">Generating…</div>
                    )}
                    {job.state === 'error' && (
                      <div className="text-xs text-red-600">Execution error</div>
                    )}

                    {job.images.map((img) => {
                      const params = new URLSearchParams({
                        filename: img.filename,
                        subfolder: img.subfolder,
                        type: img.type,
                      })
                      return (
                        <img
                          key={`${img.subfolder}/${img.filename}`}
                          src={new URL(`/view?${params}`, baseUrl).toString()}
                          alt={img.filename}
                          className="rounded border max-w-full"
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main >
    </>
  )
}


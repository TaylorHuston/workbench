import { useState, useEffect, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import template from '../workflows/00-anima-basic-template-test.json'
import type {
  AnimaFormValues,
  AnimaOverrides,
  ComfyNode,
  ComfyPrompt,
  FieldBinding,
} from '../types'
import { ANIMA_BASIC_BINDINGS } from '../types'

const defaults = extractDefaults(template, ANIMA_BASIC_BINDINGS) as AnimaFormValues

function findNodeByTitle(prompt: ComfyPrompt, title: string): [string, ComfyNode] {
  const matches = Object.entries(prompt).filter(([, node]) => node._meta?.title === title)
  if (matches.length === 0) throw new Error(`Workflow node not found: "${title}"`)
  if (matches.length > 1) throw new Error(`Duplicate workflow node title: "${title}"`)
  return matches[0]
}

// 1) Read the template's built-in values to pre-fill your form
export function extractDefaults<B extends Record<string, FieldBinding>>(
  template: ComfyPrompt,
  bindings: B,
): Record<keyof B, unknown> {
  const defaults = {} as Record<keyof B, unknown>
  for (const [field, { title, inputKey }] of Object.entries(bindings)) {
    const [, node] = findNodeByTitle(template, title)
    const val = node.inputs[inputKey]
    if (Array.isArray(val)) {
      throw new Error(`Binding "${field}" points to a wired link on "${title}.${inputKey}"`)
    }
    defaults[field as keyof B] = val
  }
  return defaults
}

// 2) Produce a new runnable prompt without mutating the base template
export function applyOverrides<B extends Record<string, FieldBinding>>(
  template: ComfyPrompt,
  bindings: B,
  overrides: Partial<Record<keyof B, unknown>>,
): ComfyPrompt {
  const next = structuredClone(template)
  for (const [field, value] of Object.entries(overrides)) {
    if (value === undefined) continue
    const binding = bindings[field as keyof B]
    if (!binding) throw new Error(`Unknown override field: "${field}"`)

    const [, node] = findNodeByTitle(next, binding.title)
    if (Array.isArray(node.inputs[binding.inputKey])) {
      throw new Error(`Refusing to overwrite linked input "${binding.title}.${binding.inputKey}"`)
    }
    node.inputs[binding.inputKey] = value
  }
  return next
}

const getWorkflowOptionsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const apiUrl = process.env.COMFYUI_API_URL
  if (!apiUrl) throw new Error('COMFYUI_API_URL is not set')

  const [unetRes, ksamplerRes] = await Promise.all([
    fetch(new URL('/object_info/UNETLoader', apiUrl)),
    fetch(new URL('/object_info/KSampler', apiUrl)),
  ])
  if (!unetRes.ok) throw new Error(`UNETLoader returned HTTP ${unetRes.status}`)
  if (!ksamplerRes.ok) throw new Error(`KSampler returned HTTP ${ksamplerRes.status}`)

  const [unetData, ksamplerData] = await Promise.all([unetRes.json(), ksamplerRes.json()])

  return {
    models: (unetData?.UNETLoader?.input?.required?.unet_name?.[0] ?? []) as string[],
    samplers: (ksamplerData?.KSampler?.input?.required?.sampler_name?.[0] ?? []) as string[],
    schedulers: (ksamplerData?.KSampler?.input?.required?.scheduler?.[0] ?? []) as string[],
  }
})

const submitPromptFn = createServerFn({ method: 'POST' })
  .validator((overrides: AnimaOverrides) => {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new Error('Expected an overrides object')
    }
    return overrides
  })
  .handler(async ({ data: overrides }) => {
    const apiUrl = process.env.COMFYUI_API_URL
    if (!apiUrl) throw new Error('COMFYUI_API_URL is not set')

    const prompt = applyOverrides(template, ANIMA_BASIC_BINDINGS, overrides)

    const response = await fetch(new URL('/prompt', apiUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    })

    if (!response.ok) {
      throw new Error(`ComfyUI returned HTTP ${response.status}: ${await response.text()}`)
    }
    return response.json() as Promise<{ prompt_id: string }>
  })

type ComfyImage = { filename: string; subfolder: string; type: string }

const checkPromptStatusFn = createServerFn({ method: 'GET' })
  .validator((data: string) => {
    if (!data || typeof data !== 'string') throw new Error('Expected a prompt ID string')
    return data
  })
  .handler(async ({ data: promptId }) => {
    const apiUrl = process.env.COMFYUI_API_URL
    if (!apiUrl) throw new Error('COMFYUI_API_URL is not set')

    const res = await fetch(new URL(`/history/${encodeURIComponent(promptId)}`, apiUrl))
    if (!res.ok) {
      throw new Error(`ComfyUI returned HTTP ${res.status}: ${await res.text()}`)
    }

    const history = (await res.json()) as Record<
      string,
      {
        status?: { status_str?: string }
        outputs?: Record<string, { images?: ComfyImage[] }>
      }
    >
    const entry = history[promptId]
    if (!entry) return { state: 'pending' as const, images: [] as ComfyImage[] }

    const images = Object.values(entry.outputs ?? {}).flatMap((out) => out.images ?? [])
    const state = entry.status?.status_str === 'error' ? ('error' as const) : ('done' as const)
    return { state, images }
  })

export const Route = createFileRoute('/build-prompt')({
  loader: () => getWorkflowOptionsFn(),
  component: RouteComponent,
})

function RouteComponent() {
  const [form, setForm] = useState<AnimaFormValues>(defaults)
  const [status, setStatus] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [promptId, setPromptId] = useState<string | null>(null)
  const { models, samplers, schedulers } = Route.useLoaderData()
  const [images, setImages] = useState<ComfyImage[]>([])

  function update<K extends keyof AnimaFormValues>(key: K, value: AnimaFormValues[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  // Compute only what changed from the template
  const overrides: AnimaOverrides = Object.fromEntries(
    (Object.keys(form) as (keyof AnimaFormValues)[])
      .filter((k) => form[k] !== defaults[k])
      .map((k) => [k, form[k]]),
  )

  useEffect(() => {
    if (!promptId) return
    let cancelled = false

    const interval = setInterval(async () => {
      try {
        const result = await checkPromptStatusFn({ data: promptId })
        if (cancelled) return
        if (result.state === 'done') {
          setImages(result.images)
          setStatus(`Done (${result.images.length} image${result.images.length === 1 ? '' : 's'})`)
          clearInterval(interval)
        } else if (result.state === 'error') {
          setStatus('ComfyUI reported an execution error')
          clearInterval(interval)
        }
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
  }, [promptId])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setImages([])
    setPromptId(null)
    setSubmitting(true)
    setStatus(null)
    try {
      const { prompt_id } = await submitPromptFn({ data: overrides })
      setPromptId(prompt_id)
      setStatus(`Queued: ${prompt_id}`)

      const statusCheck = await checkPromptStatusFn({ data: prompt_id })
      console.log('Status check:', statusCheck)
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl p-6">
        <label className="block">
          <span>Positive Prompt</span>
          <textarea
            rows={5}
            value={form.positive}
            onChange={(e) => update('positive', e.target.value)}
            className="w-full border rounded p-2"
          />
        </label>

        <label className="block">
          <span>Negative Prompt</span>
          <textarea
            rows={5}
            value={form.negative}
            onChange={(e) => update('negative', e.target.value)}
            className="w-full border rounded p-2"
          />
        </label>

        <div className="grid grid-cols-3 gap-4">
          <label className="block">
            <span>Model</span>
            <select
              value={form.model}
              onChange={(e) => update('model', e.target.value)}
              className="w-full border rounded p-2"
            >
              {models.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span>Sampler</span>
            <select
              value={form.sampler}
              onChange={(e) => update('sampler', e.target.value)}
              className="w-full border rounded p-2"
            >
              {samplers.map((sampler) => (
                <option key={sampler} value={sampler}>
                  {sampler}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span>Scheduler</span>
            <select
              value={form.scheduler}
              onChange={(e) => update('scheduler', e.target.value)}
              className="w-full border rounded p-2"
            >
              {schedulers.map((scheduler) => (
                <option key={scheduler} value={scheduler}>
                  {scheduler}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span>Seed</span>
            <input
              type="number"
              value={form.seed}
              onChange={(e) => update('seed', Number(e.target.value))}
              className="w-full border rounded p-2"
            />
          </label>

          <label className="block">
            <span>Steps</span>
            <input
              type="number"
              value={form.steps}
              onChange={(e) => update('steps', Number(e.target.value))}
              className="w-full border rounded p-2"
            />
          </label>

          <label className="block">
            <span>CFG</span>
            <input
              type="number"
              step="0.5"
              value={form.cfg}
              onChange={(e) => update('cfg', Number(e.target.value))}
              className="w-full border rounded p-2"
            />
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={submitting} className="rounded-lg bg-indigo-600 px-4 py-2 text-white">
            {submitting ? 'Queuing…' : 'Queue workflow'}
          </button>
          <button type="button" onClick={() => setForm(defaults)} className="rounded-lg border px-3 py-2">
            Reset defaults
          </button>
        </div>

        {status && <p className="text-sm">{status}</p>}

        <pre className="text-xs bg-slate-900 text-slate-100 p-3 rounded overflow-auto">
          {JSON.stringify(overrides, null, 2)}
        </pre>
      </form>

      <div>
        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-4 p-6">
            {images.map((img) => {
              const params = new URLSearchParams({
                filename: img.filename,
                subfolder: img.subfolder,
                type: img.type,
              })
              return (
                <img
                  key={`${img.subfolder}/${img.filename}`}
                  src={`https://aitopatom-49ac.tailc6a6f4.ts.net:8444/view?${params}`}
                  alt={img.filename}
                  className="rounded-lg border max-w-full"
                />
              )
            })}
          </div>
        )}


      </div>
    </>
  )
}


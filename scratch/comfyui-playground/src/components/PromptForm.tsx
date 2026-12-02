import { useState, type SubmitEvent } from 'react'
import type { AnimaFormValues, AnimaOverrides } from '../types'


type PromptFormProps = {
  defaults: AnimaFormValues
  options: { models: string[]; samplers: string[]; schedulers: string[] }
  submitting: boolean
  status: string | null
  onSubmit: (overrides: AnimaOverrides) => void
}

export default function PromptForm({
  defaults,
  options: { models, samplers, schedulers },
  submitting,
  status,
  onSubmit,
}: PromptFormProps) {
  const [form, setForm] = useState<AnimaFormValues>(defaults)

  function update<K extends keyof AnimaFormValues>(key: K, value: AnimaFormValues[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const overrides: AnimaOverrides = Object.fromEntries(
    (Object.keys(form) as (keyof AnimaFormValues)[])
      .filter((k) => form[k] !== defaults[k])
      .map((k) => [k, form[k]]),
  )

  function handleSubmit(e: SubmitEvent) {
    e.preventDefault()
    onSubmit(overrides)
  }
  return (
    <form onSubmit={handleSubmit} className="w-full">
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

      <label className="block">
        <span>File Name</span>
        <textarea
          rows={1}
          value={form.fileName}
          onChange={(e) => update('fileName', e.target.value)}
          className="w-full border rounded p-2"
        />
      </label>

      <label className="block">
        <span>Output Directory</span>
        <textarea
          rows={1}
          value={form.outputDir}
          onChange={(e) => update('outputDir', e.target.value)}
          className="w-full border rounded p-2"
        />
      </label>

      <label className="block">
        <span>Immich Tags</span>
        <textarea
          rows={5}
          value={form.immichTags}
          onChange={(e) => update('immichTags', e.target.value)}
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

        <label className="block">
          <span>Width</span>
          <input
            type="number"
            step="1"
            value={form.width}
            onChange={(e) => update('width', Number(e.target.value))}
            className="w-full border rounded p-2"
          />
        </label>

        <label className="block">
          <span>Height</span>
          <input
            type="number"
            step="1"
            value={form.height}
            onChange={(e) => update('height', Number(e.target.value))}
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
  )
}
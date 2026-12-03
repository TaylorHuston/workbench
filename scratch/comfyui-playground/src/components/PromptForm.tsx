import { useState, type SubmitEvent } from 'react'
import type { AnimaFormValues, AnimaOverrides } from '../types'
import { expandBatch } from '#/lib/prompt-utils'


type PromptFormProps = {
  defaults: AnimaFormValues
  options: { models: string[]; samplers: string[]; schedulers: string[] }
  submitting: boolean
  status: string | null
  onSubmit: (runs: AnimaOverrides[]) => void
}

export default function PromptForm({
  defaults,
  options: { models, samplers, schedulers },
  submitting,
  status,
  onSubmit,
}: PromptFormProps) {
  const [form, setForm] = useState<AnimaFormValues>(defaults)
  const [selectedModels, setSelectedModels] = useState<string[]>([defaults.model])
  const [selectedSamplers, setSelectedSamplers] = useState<string[]>([defaults.sampler])
  const [selectedSchedulers, setSelectedSchedulers] = useState<string[]>([defaults.scheduler])

  function update<K extends keyof AnimaFormValues>(key: K, value: AnimaFormValues[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }


  function toggleModel(model: string) {
    setSelectedModels((prev) =>
      prev.includes(model) ? prev.filter((m) => m !== model) : [...prev, model],
    )
  }

  const overrides: AnimaOverrides = Object.fromEntries(
    (Object.keys(form) as (keyof AnimaFormValues)[])
      .filter((k) => form[k] !== defaults[k])
      .map((k) => [k, form[k]]),
  )



  const hasAllAxes =
    selectedModels.length > 0 &&
    selectedSamplers.length > 0 &&
    selectedSchedulers.length > 0

  const runs = hasAllAxes
    ? expandBatch(overrides, {
      model: selectedModels,       // outer loop -> loads each UNet once
      sampler: selectedSamplers,
      scheduler: selectedSchedulers,
    })
    : []
  function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (runs.length === 0) return
    onSubmit(runs)
  }
  return (
    <form onSubmit={handleSubmit} className="w-full">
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
        <span>Immich Tags</span>
        <textarea
          rows={5}
          value={form.immichTags}
          onChange={(e) => update('immichTags', e.target.value)}
          className="w-full border rounded p-2"
        />
      </label>

      <div className="grid grid-cols-3 gap-4">
        <MultiSelectList
          label="Models"
          options={models}
          selected={selectedModels}
          onChange={setSelectedModels}
        />
        <MultiSelectList
          label="Samplers"
          options={samplers}
          selected={selectedSamplers}
          onChange={setSelectedSamplers}
        />
        <MultiSelectList
          label="Schedulers"
          options={schedulers}
          selected={selectedSchedulers}
          onChange={setSelectedSchedulers}
        />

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
        <button
          type="submit"
          disabled={submitting || runs.length === 0}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {submitting ? 'Queuing…' : `Queue ${runs.length} job${runs.length === 1 ? '' : 's'}`}
        </button>

        <button type="button" onClick={() => {
          setForm(defaults)
          setSelectedModels([defaults.model])
          setSelectedSamplers([defaults.sampler])
          setSelectedSchedulers([defaults.scheduler])
        }} className="rounded-lg border px-3 py-2">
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

function MultiSelectList({
  label,
  options,
  selected,
  onChange,
}: {
  label: string
  options: string[]
  selected: string[]
  onChange: (next: string[]) => void
}) {
  function toggle(item: string) {
    onChange(
      selected.includes(item)
        ? selected.filter((v) => v !== item)
        : [...selected, item],
    )
  }

  return (
    <fieldset className="block">
      <div className="flex items-center justify-between mb-1">
        <legend>
          {label} ({selected.length} selected)
        </legend>
        <button
          type="button"
          onClick={() => onChange([])}
          className="text-xs underline"
        >
          Clear
        </button>
      </div>

      <div className="max-h-60 overflow-y-auto border rounded p-2 space-y-1">
        {options.map((opt) => (
          <label key={opt} className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={selected.includes(opt)}
              onChange={() => toggle(opt)}
            />
            <span className="truncate">{opt}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
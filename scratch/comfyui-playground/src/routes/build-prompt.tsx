import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import template from '../workflows/00-anima-basic-template-test.json'
import type { ComfyPrompt, ComfyNode, FieldBinding } from '../types'
import { ANIMA_BASIC_BINDINGS } from '../types'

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

const submitPromptFn = createServerFn({ method: 'POST' })
  .validator((prompt: Record<string, unknown>) => {
    if (typeof prompt !== 'object' || Array.isArray(prompt)) {
      throw new Error('Expected a ComfyUI workflow in API format')
    }
    return prompt
  })
  .handler(async ({ data: prompt }) => {
    const apiUrl = process.env.COMFYUI_API_URL
    if (!apiUrl) {
      throw new Error('COMFYUI_API_URL is not set')
    }

    const overriddenPrompt = applyOverrides(template, ANIMA_BASIC_BINDINGS, {
      seed: 998,
    })

    const response = await fetch(new URL('/prompt', apiUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: overriddenPrompt }),
    })

    if (!response.ok) {
      throw new Error(`ComfyUI returned HTTP ${response.status}: ${await response.text()}`)
    }

    return response.json()
  })


export const Route = createFileRoute('/build-prompt')({
  component: RouteComponent,
})


function RouteComponent() {

  return (
    <>
      <button
        type="button"
        className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        onClick={async () => {
          try {
            const { prompt_id } = await submitPromptFn({ data: template, })
            alert(`Queued prompt: ${prompt_id}`)
          } catch (error) {
            alert(`Could not queue workflow: ${error}`)
          }
        }}
      >
        Queue workflow
      </button>


    </>
  )
}


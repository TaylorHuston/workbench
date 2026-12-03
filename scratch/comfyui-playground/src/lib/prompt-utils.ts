import type { ComfyNode, ComfyPrompt, FieldBinding } from '../types'

function findNodeByTitle(
  prompt: ComfyPrompt,
  title: string,
): [string, ComfyNode] {
  const matches = Object.entries(prompt).filter(
    ([, node]) => node._meta?.title === title,
  )
  if (matches.length === 0)
    throw new Error(`Workflow node not found: "${title}"`)
  if (matches.length > 1)
    throw new Error(`Duplicate workflow node title: "${title}"`)
  return matches[0]
}

export function expandBatch<T extends Record<string, unknown>>(
  base: T,
  vary: { [K in keyof T]?: readonly T[K][] },
): T[] {
  let runs: T[] = [{ ...base }]
  for (const [key, values] of Object.entries(vary)) {
    if (!values || values.length === 0) continue
    runs = runs.flatMap((run) => values.map((v) => ({ ...run, [key]: v })))
  }
  return runs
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
      throw new Error(
        `Binding "${field}" points to a wired link on "${title}.${inputKey}"`,
      )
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
      throw new Error(
        `Refusing to overwrite linked input "${binding.title}.${binding.inputKey}"`,
      )
    }
    node.inputs[binding.inputKey] = value
  }
  return next
}

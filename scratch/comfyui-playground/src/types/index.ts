export type ComfyNode = {
  class_type: string
  inputs: Record<string, unknown>
  _meta?: { title?: string }
}

export type ComfyPrompt = Record<string, ComfyNode>

export type FieldBinding = {
  title: string // matches node._meta.title (e.g. "$model_name")
  inputKey: string // key inside node.inputs (e.g. "unet_name")
}

export const ANIMA_BASIC_BINDINGS = {
  model: { title: '$model_name', inputKey: 'unet_name' },
  sampler: {
    title: 'Sampler Selector (Image Saver)',
    inputKey: 'sampler_name',
  },
  scheduler: {
    title: 'Scheduler Selector (Image Saver)',
    inputKey: 'scheduler',
  },
  steps: { title: 'STEPS — EDIT ONCE', inputKey: 'int' },
  cfg: { title: 'CFG — EDIT ONCE', inputKey: 'cfg' },
  seed: { title: 'Seed', inputKey: 'value' },
  batch: { title: 'Batch', inputKey: 'value' },
  width: { title: 'IMAGE WIDTH — EDIT ONCE', inputKey: 'size' },
  height: { title: 'IMAGE HEIGHT — EDIT ONCE', inputKey: 'size' },
  positive: {
    title: 'POSITIVE PROMPT — universal prefix + per-run text',
    inputKey: 'string_b',
  },
  negative: {
    title: 'NEGATIVE PROMPT — universal prefix + per-run text',
    inputKey: 'string_b',
  },
  immichTags: {
    title: 'IMMICH TAGS — current run + universal',
    inputKey: 'string_a',
  },
  outputDir: { title: 'OUTPUT FOLDER PATTERN — EDIT ONCE', inputKey: 'string' },
} as const satisfies Record<string, FieldBinding>

export type AnimaFormValues = {
  model: string
  sampler: string
  scheduler: string
  steps: number
  cfg: number
  seed: number
  batch: number
  width: number
  height: number
  positive: string
  negative: string
  immichTags: string
  outputDir: string
}

export type AnimaOverrides = Partial<AnimaFormValues>

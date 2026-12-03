export type ComfyNode = {
  class_type: string
  inputs: Record<string, unknown>
  _meta?: { title?: string }
}

export type ComfyPrompt = Record<string, ComfyNode>

export type ComfyImage = { filename: string; subfolder: string; type: string }

export type FieldBinding = {
  title: string // matches node._meta.title (e.g. "$model_name")
  inputKey: string // key inside node.inputs (e.g. "unet_name")
}

export const ANIMA_BASIC_BINDINGS = {
  model: { title: '$model_name', inputKey: 'unet_name' },
  sampler: { title: '$sampler', inputKey: 'sampler_name' },
  scheduler: { title: '$scheduler', inputKey: 'scheduler' },
  steps: { title: '$steps', inputKey: 'int' },
  cfg: { title: '$cfg', inputKey: 'cfg' },
  seed: { title: '$seed', inputKey: 'value' },
  batch: { title: '$batch', inputKey: 'value' },
  width: { title: '$width', inputKey: 'size' },
  height: { title: '$height', inputKey: 'size' },
  positive: { title: '$positive', inputKey: 'string_b' },
  negative: { title: '$negative', inputKey: 'string_b' },
  immichTags: { title: '$tags', inputKey: 'string' },
  outputDir: { title: '$destination_pattern', inputKey: 'string' },
  fileName: { title: '$filename_pattern', inputKey: 'string' },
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
  fileName: string
}

export type AnimaOverrides = Partial<AnimaFormValues>

export type BatchJob = {
  promptId: string
  overrides: AnimaOverrides
  state: 'pending' | 'done' | 'error'
  images: ComfyImage[]
}

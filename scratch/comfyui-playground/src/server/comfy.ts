import { createServerFn } from '@tanstack/react-start'
import template from '../workflows/anima-base-template.json'
import type { AnimaOverrides, ComfyImage } from '../types'
import { ANIMA_BASIC_BINDINGS } from '../types'
import { applyOverrides } from '../lib/prompt-utils'

export const getBaseUrl = () => {
  const apiUrl = process.env.COMFYUI_API_URL
  if (!apiUrl) throw new Error('COMFYUI_API_URL is not set')
  return apiUrl
}

export const getWorkflowOptionsFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const apiUrl = getBaseUrl()

    const [unetRes, ksamplerRes] = await Promise.all([
      fetch(new URL('/object_info/UNETLoader', apiUrl)),
      fetch(new URL('/object_info/KSampler', apiUrl)),
    ])
    if (!unetRes.ok)
      throw new Error(`UNETLoader returned HTTP ${unetRes.status}`)
    if (!ksamplerRes.ok)
      throw new Error(`KSampler returned HTTP ${ksamplerRes.status}`)

    const [unetData, ksamplerData] = await Promise.all([
      unetRes.json(),
      ksamplerRes.json(),
    ])

    return {
      baseUrl: apiUrl,
      models: (unetData?.UNETLoader?.input?.required?.unet_name?.[0] ??
        []) as string[],
      samplers: (ksamplerData?.KSampler?.input?.required?.sampler_name?.[0] ??
        []) as string[],
      schedulers: (ksamplerData?.KSampler?.input?.required?.scheduler?.[0] ??
        []) as string[],
    }
  },
)

export const submitPromptFn = createServerFn({ method: 'POST' })
  .validator((overrides: AnimaOverrides) => {
    if (
      !overrides ||
      typeof overrides !== 'object' ||
      Array.isArray(overrides)
    ) {
      throw new Error('Expected an overrides object')
    }
    return overrides
  })
  .handler(async ({ data: overrides }) => {
    const apiUrl = getBaseUrl()

    const normalized: AnimaOverrides = {
      ...overrides,
      ...(overrides.positive !== undefined && {
        positive: overrides.positive.trim(),
      }),
      ...(overrides.negative !== undefined && {
        negative: overrides.negative.trim(),
      }),
    }

    const prompt = applyOverrides(template, ANIMA_BASIC_BINDINGS, normalized)

    const response = await fetch(new URL('/prompt', apiUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    })

    if (!response.ok) {
      throw new Error(
        `ComfyUI returned HTTP ${response.status}: ${await response.text()}`,
      )
    }
    return response.json() as Promise<{ prompt_id: string }>
  })

export const checkPromptStatusFn = createServerFn({ method: 'GET' })
  .validator((data: string) => {
    if (!data || typeof data !== 'string')
      throw new Error('Expected a prompt ID string')
    return data
  })
  .handler(async ({ data: promptId }) => {
    const apiUrl = getBaseUrl()

    const res = await fetch(
      new URL(`/history/${encodeURIComponent(promptId)}`, apiUrl),
    )
    if (!res.ok) {
      throw new Error(
        `ComfyUI returned HTTP ${res.status}: ${await res.text()}`,
      )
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

    const images = Object.values(entry.outputs ?? {}).flatMap(
      (out) => out.images ?? [],
    )
    const state =
      entry.status?.status_str === 'error'
        ? ('error' as const)
        : ('done' as const)
    return { state, images }
  })

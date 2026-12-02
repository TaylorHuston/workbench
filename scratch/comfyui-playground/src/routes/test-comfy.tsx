import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import workflow from '../workflows/00-anima-basic-template.json'

const fetchSystemStatsFn = createServerFn().handler(async () => {
  const apiUrl = process.env.COMFYUI_API_URL
  if (!apiUrl) {
    throw new Error('COMFYUI_API_URL is not set')
  }

  const response = await fetch(new URL('/system_stats', apiUrl))
  if (!response.ok) {
    throw new Error(`ComfyUI returned HTTP ${response.status}`)
  }

  return response.json()
})

const fetchModelFoldersFn = createServerFn().handler(async () => {
  const apiUrl = process.env.COMFYUI_API_URL
  if (!apiUrl) {
    throw new Error('COMFYUI_API_URL is not set')
  }

  const response = await fetch(new URL('/models/diffusion_models', apiUrl))
  if (!response.ok) {
    throw new Error(`ComfyUI returned HTTP ${response.status}`)
  }

  return response.json()
})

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

    const response = await fetch(new URL('/prompt', apiUrl), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    })

    if (!response.ok) {
      throw new Error(`ComfyUI returned HTTP ${response.status}: ${await response.text()}`)
    }

    return response.json()
  })


export const Route = createFileRoute('/test-comfy')({
  component: RouteComponent,
  loader: async () => {
    const [systemStats, modelFolders] = await Promise.all([
      fetchSystemStatsFn(),
      fetchModelFoldersFn(),
    ])

    return { systemStats, modelFolders }
  },
})

function RouteComponent() {
  const { systemStats, modelFolders } = Route.useLoaderData()

  return (
    <>
      <div>System Stats: {JSON.stringify(systemStats)}</div>
      <div>Model Folders: {JSON.stringify(modelFolders)}</div>
      <br />
      <button
        type="button"
        className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        onClick={async () => {
          try {
            const { prompt_id } = await submitPromptFn({ data: workflow })
            console.log('Queued prompt:', prompt_id)
          } catch (error) {
            console.error('Could not queue workflow:', error)
          }
        }}
      >
        Queue workflow
      </button>


    </>
  )
}


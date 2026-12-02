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

const fetchModelFoldersFn = createServerFn({ method: 'GET' }).handler(async () => {
  const apiUrl = process.env.COMFYUI_API_URL
  if (!apiUrl) {
    throw new Error('COMFYUI_API_URL is not set')
  }

  const response = await fetch(new URL('/object_info/UNETLoader', apiUrl))
  if (!response.ok) {
    throw new Error(`ComfyUI returned HTTP ${response.status}`)
  }
  const data = await response.json()
  const models = data?.UNETLoader?.input?.required?.unet_name[0]

  models.forEach((model: string) => {
    console.log('Model:', model)
  })

  return { ...data, models }
})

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
    const [systemStats, modelFolders, workflowOptions] = await Promise.all([
      fetchSystemStatsFn(),
      fetchModelFoldersFn(),
      getWorkflowOptionsFn(),
    ])

    return { systemStats, modelFolders, workflowOptions }
  },
})

function RouteComponent() {
  const { systemStats, modelFolders, workflowOptions } = Route.useLoaderData()

  return (
    <>
      <div>System Stats: {JSON.stringify(systemStats)}</div>
      {/* <div>Model Folders: {JSON.stringify(modelFolders)}</div> */}
      <div>Workflow Options:
        <div>Models:</div>
        {workflowOptions.models.map((model) => (
          <div key={model}>{model}</div>
        ))}
        <div>Samplers:</div>
        {workflowOptions.samplers.map((sampler) => (
          <div key={sampler}>{sampler}</div>
        ))}
        <div>Schedulers:</div>
        {workflowOptions.schedulers.map((scheduler) => (
          <div key={scheduler}>{scheduler}</div>
        ))}
      </div>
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


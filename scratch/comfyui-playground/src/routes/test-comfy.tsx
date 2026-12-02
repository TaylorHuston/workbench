import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'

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
    </>
  )
}


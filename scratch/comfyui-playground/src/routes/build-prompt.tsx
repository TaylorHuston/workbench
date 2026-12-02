import { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import PromptForm from '../components/PromptForm'
import template from '../workflows/anima-base-template.json'
import type {
  AnimaFormValues,
  AnimaOverrides,
  ComfyImage,
} from '../types'
import { ANIMA_BASIC_BINDINGS } from '../types'
import { extractDefaults } from '../lib/prompt-utils'
import { getWorkflowOptionsFn, submitPromptFn, checkPromptStatusFn } from '../server/comfy'

const defaults = extractDefaults(template, ANIMA_BASIC_BINDINGS) as AnimaFormValues

export const Route = createFileRoute('/build-prompt')({
  loader: () => getWorkflowOptionsFn(),
  component: RouteComponent,
})

function RouteComponent() {
  const [status, setStatus] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [promptId, setPromptId] = useState<string | null>(null)
  const { baseUrl, ...options } = Route.useLoaderData()
  const [images, setImages] = useState<ComfyImage[]>([])

  useEffect(() => {
    if (!promptId) return
    let cancelled = false

    const interval = setInterval(async () => {
      try {
        const result = await checkPromptStatusFn({ data: promptId })
        if (cancelled) return
        if (result.state === 'done') {
          setImages(result.images)
          setStatus(`Done (${result.images.length} image${result.images.length === 1 ? '' : 's'})`)
          clearInterval(interval)
        } else if (result.state === 'error') {
          setStatus('ComfyUI reported an execution error')
          clearInterval(interval)
        }
      } catch (err) {
        if (!cancelled) {
          setStatus(`Poll error: ${err instanceof Error ? err.message : String(err)}`)
          clearInterval(interval)
        }
      }
    }, 1500)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [promptId])

  async function handleQueue(overrides: AnimaOverrides) {
    setImages([])
    setPromptId(null)
    setSubmitting(true)
    setStatus(null)
    try {
      const { prompt_id } = await submitPromptFn({ data: overrides })
      setPromptId(prompt_id)
      setStatus(`Queued: ${prompt_id}`)

      const statusCheck = await checkPromptStatusFn({ data: prompt_id })
      console.log('Status check:', statusCheck)
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PromptForm
        defaults={defaults}
        options={options}
        submitting={submitting}
        status={status}
        onSubmit={handleQueue}
      />

      <div>
        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-4 p-6">
            {images.map((img) => {
              const params = new URLSearchParams({
                filename: img.filename,
                subfolder: img.subfolder,
                type: img.type,
              })
              return (
                <img
                  key={`${img.subfolder}/${img.filename}`}
                  src={new URL(`/view?${params}`, baseUrl).toString()}
                  alt={img.filename}
                  className="rounded-lg border max-w-full"
                />
              )
            })}
          </div>
        )}


      </div>
    </>
  )
}


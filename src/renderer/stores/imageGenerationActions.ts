import { BaseError } from '@shared/models/errors'
import { getModel } from '@shared/providers'
import type { ImageGeneration, ImageGenerationModel } from '@shared/types'
import { createModelDependencies } from '@/adapters'
import { getLogger } from '@/lib/utils'
import platform from '@/platform'
import storage from '@/storage'
import { StorageKeyGenerator } from '@/storage/StoreStorage'
import {
  addGeneratedImage,
  createRecord,
  IMAGE_GEN_LIST_QUERY_KEY,
  IMAGE_GEN_QUERY_KEY,
  imageGenerationStore,
  updateRecord,
} from './imageGenerationStore'
import { queryClient } from './queryClient'
import { settingsStore } from './settingsStore'

const log = getLogger('image-generation-actions')
let currentAbortController: AbortController | null = null

function getErrorRecordUpdate(
  error: unknown
): Pick<ImageGeneration, 'status' | 'error' | 'errorCode' | 'errorItemUuid'> {
  const normalizedError = error instanceof Error ? error : new Error(`${error}`)
  return {
    status: 'error',
    error: normalizedError.message,
    errorCode: error instanceof BaseError ? error.code : undefined,
    errorItemUuid: undefined,
  }
}

export interface GenerateImageParams {
  prompt: string
  referenceImages: string[]
  model: ImageGenerationModel
  dalleStyle?: 'vivid' | 'natural'
  imageGenerateNum?: number
  aspectRatio?: string
  parentIds?: string[]
}

export function isGenerating(): boolean {
  return imageGenerationStore.getState().currentGeneratingId !== null
}

export async function createAndGenerate(params: GenerateImageParams): Promise<string> {
  const store = imageGenerationStore.getState()
  const normalizedParams = params.aspectRatio === 'auto' ? { ...params, aspectRatio: undefined } : params

  if (store.currentGeneratingId !== null) {
    throw new Error('Another image is being generated. Please wait.')
  }

  const record = await createRecord({
    prompt: normalizedParams.prompt,
    referenceImages: normalizedParams.referenceImages,
    model: normalizedParams.model,
    dalleStyle: normalizedParams.dalleStyle,
    imageGenerateNum: normalizedParams.imageGenerateNum,
    parentIds: normalizedParams.parentIds,
    aspectRatio: normalizedParams.aspectRatio,
  })

  store.setCurrentGeneratingId(record.id)
  store.setCurrentRecordId(record.id)
  queryClient.setQueryData([IMAGE_GEN_QUERY_KEY, record.id], record)

  void generateImagesDirect(record.id, normalizedParams).finally(() => {
    imageGenerationStore.getState().setCurrentGeneratingId(null)
    queryClient.invalidateQueries({ queryKey: [IMAGE_GEN_LIST_QUERY_KEY] })
  })

  return record.id
}

async function generateImagesDirect(recordId: string, params: GenerateImageParams): Promise<void> {
  const num = params.imageGenerateNum || 1
  currentAbortController = new AbortController()
  const signal = currentAbortController.signal

  try {
    let currentRecord = await updateRecord(recordId, { status: 'generating' })
    if (currentRecord) {
      queryClient.setQueryData([IMAGE_GEN_QUERY_KEY, recordId], currentRecord)
    }

    const dependencies = await createModelDependencies()
    const globalSettings = settingsStore.getState().getSettings()
    const configs = await platform.getConfig()
    const model = getModel(
      { provider: params.model.provider, modelId: params.model.modelId },
      globalSettings,
      configs,
      dependencies
    )

    const images: { imageUrl: string }[] = []
    for (const keyOrUrl of params.referenceImages) {
      if (keyOrUrl.startsWith('http://') || keyOrUrl.startsWith('https://')) {
        images.push({ imageUrl: keyOrUrl })
        continue
      }
      const imageData = await dependencies.storage.getImage(keyOrUrl)
      if (imageData) images.push({ imageUrl: imageData })
    }

    const resultDataUrls = await model.paint(
      {
        prompt: params.prompt,
        images: images.length > 0 ? images : undefined,
        num,
        aspectRatio: params.aspectRatio,
      },
      signal,
      async (picBase64: string) => {
        const storageKey = StorageKeyGenerator.picture(`image-gen:${recordId}`)
        await storage.setBlob(storageKey, picBase64)
        const updated = await addGeneratedImage(recordId, storageKey)
        if (updated) queryClient.setQueryData([IMAGE_GEN_QUERY_KEY, recordId], updated)
      }
    )

    if (resultDataUrls.length > 0) {
      const record = await platform.getImageGenerationStorage().getById(recordId)
      const existingCount = record?.generatedImages.length || 0
      for (let index = existingCount; index < resultDataUrls.length; index++) {
        const storageKey = StorageKeyGenerator.picture(`image-gen:${recordId}`)
        await storage.setBlob(storageKey, resultDataUrls[index])
        await addGeneratedImage(recordId, storageKey)
      }
      currentRecord = await updateRecord(recordId, {
        status: resultDataUrls.length < num ? 'error' : 'done',
        error: resultDataUrls.length < num ? 'Some images failed to generate' : undefined,
      })
    } else {
      currentRecord = await updateRecord(recordId, {
        status: 'error',
        error: 'All images failed to generate',
      })
    }

    if (currentRecord) queryClient.setQueryData([IMAGE_GEN_QUERY_KEY, recordId], currentRecord)
    log.debug('Direct image generation completed:', recordId, 'images:', resultDataUrls.length)
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      log.debug('Direct image generation aborted:', recordId)
      return
    }
    log.error('Direct image generation failed:', error)
    const updatedRecord = await updateRecord(recordId, getErrorRecordUpdate(error))
    if (updatedRecord) queryClient.setQueryData([IMAGE_GEN_QUERY_KEY, updatedRecord.id], updatedRecord)
  } finally {
    currentAbortController = null
  }
}

export function cancelGeneration(): void {
  const store = imageGenerationStore.getState()
  if (!store.currentGeneratingId) return
  currentAbortController?.abort()
  currentAbortController = null
  store.setCurrentGeneratingId(null)
  queryClient.invalidateQueries({ queryKey: [IMAGE_GEN_LIST_QUERY_KEY] })
}

export async function loadRecord(recordId: string): Promise<ImageGeneration | null> {
  const record = await platform.getImageGenerationStorage().getById(recordId)
  if (record) imageGenerationStore.getState().setCurrentRecordId(record.id)
  return record
}

export function clearCurrentRecord(): void {
  imageGenerationStore.getState().setCurrentRecordId(null)
}

export async function resumeGeneration(recordId: string): Promise<void> {
  return retryGeneration(recordId)
}

export async function retryGeneration(recordId: string): Promise<void> {
  const store = imageGenerationStore.getState()
  if (store.currentGeneratingId !== null) {
    throw new Error('Another image is being generated. Please wait.')
  }

  const record = await platform.getImageGenerationStorage().getById(recordId)
  if (!record) throw new Error('Record not found')

  await updateRecord(recordId, {
    taskId: undefined,
    generatedImages: [],
    status: 'pending',
    error: undefined,
    errorCode: undefined,
    errorItemUuid: undefined,
  })
  store.setCurrentGeneratingId(recordId)

  const params: GenerateImageParams = {
    prompt: record.prompt,
    referenceImages: record.referenceImages,
    model: record.model,
    dalleStyle: record.dalleStyle,
    imageGenerateNum: record.imageGenerateNum,
    aspectRatio: record.aspectRatio,
  }
  void generateImagesDirect(recordId, params).finally(() => {
    imageGenerationStore.getState().setCurrentGeneratingId(null)
    queryClient.invalidateQueries({ queryKey: [IMAGE_GEN_LIST_QUERY_KEY] })
  })
}

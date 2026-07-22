import { ModelProviderEnum, ModelProviderType, type ProviderModelInfo } from '@shared/types'
import { useMemo } from 'react'
import { useSettingsStore } from '@/stores/settingsStore'
import { useProviders } from './useProviders'

export interface ImageModelOption {
  modelId: string
  displayName: string
}

export interface ImageModelGroup {
  label: string
  providerId: string
  isCustom?: boolean
  models: ImageModelOption[]
}

function modelToOption(model: ProviderModelInfo): ImageModelOption {
  return {
    modelId: model.modelId,
    displayName: model.nickname || model.modelId,
  }
}

function mergeImageModels(
  providerModels: ProviderModelInfo[],
  configuredModels: ProviderModelInfo[]
): ImageModelOption[] {
  const modelsById = new Map<string, ImageModelOption>()
  for (const model of [...providerModels, ...configuredModels]) {
    if (model.type === 'image') {
      modelsById.set(model.modelId, modelToOption(model))
    }
  }
  return [...modelsById.values()]
}

export function useImageModelGroups(): ImageModelGroup[] {
  const { providers } = useProviders()
  const providerSettingsMap = useSettingsStore((state) => state.providers)

  return useMemo(() => {
    const groups: ImageModelGroup[] = []
    const imageProviders = providers.filter(
      (provider) =>
        provider.id === ModelProviderEnum.OpenAI ||
        provider.id === ModelProviderEnum.Gemini ||
        (provider.isCustom && provider.type === ModelProviderType.Gemini)
    )

    for (const provider of imageProviders) {
      const configuredModels = providerSettingsMap?.[provider.id]?.models || []
      const models = mergeImageModels(provider.models || [], configuredModels)
      if (models.length > 0) {
        groups.push({
          label: provider.name,
          providerId: provider.id,
          isCustom: provider.isCustom,
          models,
        })
      }
    }

    return groups
  }, [providers, providerSettingsMap])
}

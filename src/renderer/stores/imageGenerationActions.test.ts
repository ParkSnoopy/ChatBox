import { beforeEach, describe, expect, it, vi } from 'vitest'

const createRecordMock = vi.fn()
const updateRecordMock = vi.fn()
const addGeneratedImageMock = vi.fn()
const setQueryDataMock = vi.fn()
const invalidateQueriesMock = vi.fn()
const getImageMock = vi.fn()
const setCurrentGeneratingIdMock = vi.fn()
const setCurrentRecordIdMock = vi.fn()
const paintMock = vi.fn()

vi.mock('@shared/providers', () => ({
  getModel: vi.fn(() => ({ paint: paintMock })),
}))

vi.mock('@/adapters', () => ({
  createModelDependencies: vi.fn(async () => ({
    storage: { getImage: getImageMock },
  })),
}))

vi.mock('@/packages/remote', () => ({
  submitImageGeneration: vi.fn(),
  pollTaskUntilComplete: vi.fn(),
  pollImageTask: vi.fn(),
}))

vi.mock('./imageGenerationStore', () => ({
  IMAGE_GEN_LIST_QUERY_KEY: 'image-gen-list',
  IMAGE_GEN_QUERY_KEY: 'image-gen',
  createRecord: createRecordMock,
  updateRecord: updateRecordMock,
  addGeneratedImage: addGeneratedImageMock,
  imageGenerationStore: {
    getState: () => ({
      currentGeneratingId: null,
      currentRecordId: null,
      setCurrentGeneratingId: setCurrentGeneratingIdMock,
      setCurrentRecordId: setCurrentRecordIdMock,
    }),
  },
}))

vi.mock('./queryClient', () => ({
  queryClient: {
    setQueryData: setQueryDataMock,
    invalidateQueries: invalidateQueriesMock,
  },
}))

vi.mock('./settingsStore', () => ({
  settingsStore: {
    getState: () => ({
      getSettings: () => ({ providers: {} }),
    }),
  },
}))

vi.mock('@/lib/utils', () => ({
  getLogger: () => ({
    debug: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('@/platform', () => ({
  default: {
    getConfig: vi.fn(async () => ({ uuid: 'test-uuid' })),
    getImageGenerationStorage: vi.fn(() => ({
      getById: vi.fn(async () => ({ generatedImages: [] })),
    })),
  },
}))

vi.mock('@/storage', () => ({
  default: { setBlob: vi.fn() },
}))

vi.mock('@/storage/StoreStorage', () => ({
  StorageKeyGenerator: { picture: vi.fn(() => 'generated-image-key') },
}))

describe('imageGenerationActions BYOK path', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    createRecordMock.mockResolvedValue({ id: 'record-1' })
    updateRecordMock.mockImplementation(async (id: string, patch: Record<string, unknown>) => ({ id, ...patch }))
    getImageMock.mockResolvedValue('data:image/png;base64,AAAA')
    paintMock.mockResolvedValue(['data:image/png;base64,BBBB'])
    addGeneratedImageMock.mockResolvedValue({ id: 'record-1', generatedImages: ['generated-image-key'] })
  })

  it('sends URL and stored reference images to the configured provider', async () => {
    const { createAndGenerate } = await import('./imageGenerationActions')

    await createAndGenerate({
      prompt: 'make a variation',
      referenceImages: ['https://example.com/reference.png', 'storage-key-1'],
      model: { provider: 'openai', modelId: 'gpt-image-1' },
      imageGenerateNum: 1,
    })

    await vi.waitFor(() => expect(paintMock).toHaveBeenCalledTimes(1))
    expect(paintMock).toHaveBeenCalledWith(
      expect.objectContaining({
        images: [{ imageUrl: 'https://example.com/reference.png' }, { imageUrl: 'data:image/png;base64,AAAA' }],
      }),
      expect.any(AbortSignal),
      expect.any(Function)
    )
  })

  it('stores structured provider error codes', async () => {
    const { BaseError } = await import('@shared/models/errors')
    class StructuredImageGenerationError extends BaseError {
      public code = 20004
    }
    paintMock.mockRejectedValueOnce(new StructuredImageGenerationError('provider rejected request'))

    const { createAndGenerate } = await import('./imageGenerationActions')
    await createAndGenerate({
      prompt: 'make an image',
      referenceImages: [],
      model: { provider: 'openai', modelId: 'gpt-image-1' },
      imageGenerateNum: 1,
    })

    await vi.waitFor(() => {
      expect(updateRecordMock).toHaveBeenCalledWith(
        'record-1',
        expect.objectContaining({
          status: 'error',
          error: 'provider rejected request',
          errorCode: 20004,
        })
      )
    })
  })
})

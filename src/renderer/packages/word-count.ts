import { countWord as sharedCountWord } from '../../shared/utils/word_count'

/**
 * Renderer layer wrapper for countWord with local error handling.
 */
export function countWord(data: string): number {
  try {
    return sharedCountWord(data)
  } catch (e) {
    return -1
  }
}

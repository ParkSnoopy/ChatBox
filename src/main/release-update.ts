const LATEST_RELEASE_REF_URL = 'https://api.github.com/repos/ParkSnoopy/ChatBox/git/ref/tags/latest'
const COMMIT_HASH_PATTERN = /^[0-9a-f]{40}$/i

type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export async function getLatestReleaseCommit(fetcher: Fetcher = fetch): Promise<string> {
  const response = await fetcher(LATEST_RELEASE_REF_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    throw new Error(`GitHub latest tag request failed with status ${response.status}`)
  }

  const data = (await response.json()) as { object?: { sha?: unknown; type?: unknown } }
  if (data.object?.type !== 'commit' || typeof data.object.sha !== 'string' || !COMMIT_HASH_PATTERN.test(data.object.sha)) {
    throw new Error('GitHub latest tag did not contain a valid commit hash')
  }
  return data.object.sha.toLowerCase()
}

export function isDifferentReleaseCommit(currentCommit: string, latestCommit: string): boolean {
  return currentCommit.toLowerCase() !== latestCommit.toLowerCase()
}

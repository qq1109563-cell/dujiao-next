export interface RetryOptions {
  retries?: number
  delayMs?: number
}

export async function retryAsync<T>(operation: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const retries = Math.max(0, Math.trunc(options.retries ?? 1))
  const delayMs = Math.max(0, Math.trunc(options.delayMs ?? 0))
  let attempt = 0
  while (true) {
    try {
      return await operation()
    } catch (error) {
      if (attempt >= retries) throw error
      attempt += 1
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}

// Native controls remain usable when the gallery is opened directly from disk.
export async function copyText(value: string, success = 'Copied'): Promise<string> {
  try {
    await navigator.clipboard.writeText(value)
    return success
  } catch {
    return value
  }
}

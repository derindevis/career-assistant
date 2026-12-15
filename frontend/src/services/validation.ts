export function validateCredentials(username: string, password: string): string | null {
  const trimmed = username.trim()
  if (trimmed.length < 3 || trimmed.length > 48) return 'Username must be 3–48 characters long.'
  if (!/^[A-Za-z0-9_.-]+$/.test(trimmed)) return 'Username may only contain letters, numbers, dots, underscores, and hyphens.'
  if (password.length < 8) return 'Password must be at least 8 characters long.'
  if (password.length > 128) return 'Password must be 128 characters or fewer.'
  if (password.toLowerCase() === trimmed.toLowerCase()) return 'Password must not match your username.'
  return null
}

export function parseSkillGaps(text: string): string[] {
  const gaps: string[] = []
  const seen = new Set<string>()
  for (const part of text.split(',')) {
    const gap = part.trim()
    if (!gap || seen.has(gap.toLowerCase())) continue
    seen.add(gap.toLowerCase())
    gaps.push(gap)
    if (gaps.length === 20) break
  }
  return gaps
}

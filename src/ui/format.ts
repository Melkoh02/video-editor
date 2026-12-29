export function formatTime(seconds: number, precise = true): string {
  const hundredths = Math.floor(seconds * 100 + 0.001)
  const minutes = Math.floor(hundredths / 6000)
  const rest = String(Math.floor(hundredths / 100) % 60).padStart(2, '0')
  const clock = `${minutes}:${rest}`
  return precise ? `${clock}.${String(hundredths % 100).padStart(2, '0')}` : clock
}

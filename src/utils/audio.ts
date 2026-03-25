export async function decodeFile(f: File): Promise<AudioBuffer> {
  const ab = await f.arrayBuffer()
  const Ctx = (window.AudioContext || (window as any).webkitAudioContext)
  const ctx = new Ctx()
  const buf = await ctx.decodeAudioData(ab.slice(0))
  await ctx.close()
  return buf
}
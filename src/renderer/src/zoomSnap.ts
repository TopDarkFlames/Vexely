import type { Viewport } from '@xyflow/react'

// A roda multiplica o zoom e pula o 100% (0,9 → 1,03…); ao cruzar o 1, para exatamente nele.
// No zoom ancorado no cursor, x e y variam linearmente com a escala, então interpolar
// mantém o mesmo ponto sob o cursor sem precisar saber onde ele está.
export function snapToOne(prev: Viewport, next: Viewport): Viewport | null {
  if ((prev.zoom - 1) * (next.zoom - 1) >= 0) return null
  const t = (1 - prev.zoom) / (next.zoom - prev.zoom)
  return { x: prev.x + (next.x - prev.x) * t, y: prev.y + (next.y - prev.y) * t, zoom: 1 }
}

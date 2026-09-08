import Phaser from 'phaser'

export interface Player {
  id: string
  name: string
}

let current: Player | null = null

export function setPlayer(p: Player) {
  current = p
}

export function getPlayer(): Player {
  if (!current) throw new Error('Player accessed before sign-in completed')
  return current
}

/** A stable, visually distinct color per player id — used to tell avatars apart. */
export function colorForPlayer(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  const hue = hash % 360
  return Phaser.Display.Color.HSVToRGB(hue / 360, 0.65, 0.95).color
}

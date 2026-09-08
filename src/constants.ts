export const TILE = 32
export const PLAYER_SPEED = 140

// Brand palette (bado.world)
export const COLORS = {
  bg: 0x0d0f14,
  floorWood: 0xc9a876,
  floorWoodDark: 0xb4926a,
  wall: 0x4a4e5a,
  wallDark: 0x393c46,
  door: 0x8a5a3b,
  doorKnob: 0xd8c27a,
  grass: 0x5b9a5f,
  grassDark: 0x4f8a53,
  path: 0xd6c79a,
  pathDark: 0xc9b986,
  tree: 0x2f5d34,
  trunk: 0x6b4a30,
  board: 0xf3f3ef,
  boardFrame: 0x8a5a3b,
  desk: 0x9a6b3f,
  player: 0xe8613c,
  playerAccent: 0xffe7b3,
  ui: 0xffffff
} as const

export type Facing = 'up' | 'down' | 'left' | 'right'

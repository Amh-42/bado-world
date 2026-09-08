export const MAP_W = 20
export const MAP_H = 14

export type TileChar =
  | '#' // wall / obstacle (indoor)
  | '.' // floor (indoor) / grass (outdoor)
  | 'D' // door: overlap triggers a scene transition
  | 'R' // rug (indoor, walkable decor)
  | 'K' // desk (indoor, blocking prop)
  | 'H' // hotspot: whiteboard / interactive object (blocking, "Press E")
  | 'P' // path (outdoor, walkable decor)
  | 'T' // tree (outdoor, blocking prop)

export interface HotspotDef {
  x: number
  y: number
  prompt: string
  message: string
}

/** Builds a bordered room, 20x14, with a single door gap at the bottom-center. */
export function makeRoomMap(props: { x: number; y: number; char: TileChar }[]): string[] {
  const rows: string[][] = []
  for (let y = 0; y < MAP_H; y++) {
    const row: string[] = []
    for (let x = 0; x < MAP_W; x++) {
      const border = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1
      row.push(border ? '#' : '.')
    }
    rows.push(row)
  }
  const doorX = Math.floor(MAP_W / 2)
  rows[MAP_H - 1][doorX] = 'D'
  rows[MAP_H - 1][doorX - 1] = 'D'
  for (const p of props) rows[p.y][p.x] = p.char
  return rows.map((r) => r.join(''))
}

/**
 * Builds an outdoor strip, 20x14. `left`/`right` open the side borders so the
 * player can walk off-screen into the neighbouring outdoor scene; a door gap
 * sits at the top, leading into this area's paired room.
 */
export function makeOutsideMap(opts: {
  openLeft: boolean
  openRight: boolean
  trees: { x: number; y: number }[]
}): string[] {
  const rows: string[][] = []
  for (let y = 0; y < MAP_H; y++) {
    const row: string[] = []
    for (let x = 0; x < MAP_W; x++) {
      const topBottom = y === 0 || y === MAP_H - 1
      const leftEdge = x === 0 && !opts.openLeft
      const rightEdge = x === MAP_W - 1 && !opts.openRight
      row.push(topBottom || leftEdge || rightEdge ? '#' : '.')
    }
    rows.push(row)
  }
  const doorX = Math.floor(MAP_W / 2)
  rows[0][doorX] = 'D'
  rows[0][doorX - 1] = 'D'
  // A path leading from the door down into the plaza.
  for (let y = 1; y < MAP_H - 1; y++) {
    rows[y][doorX] = rows[y][doorX] === '.' ? 'P' : rows[y][doorX]
    rows[y][doorX - 1] = rows[y][doorX - 1] === '.' ? 'P' : rows[y][doorX - 1]
  }
  for (const t of opts.trees) rows[t.y][t.x] = 'T'
  return rows.map((r) => r.join(''))
}

/**
 * Authoritative world for the lab page. Pure TypeScript (no DOM, no Phaser), so
 * the browser worker and the node tests run exactly the same rules. Units are
 * tiles. Clients only send intent; positions, the door and who hears whom are
 * decided here. "Voice" is simulated: a volume number, never real audio.
 */

export const TICK_HZ = 15
export const MAP_W = 48
export const MAP_H = 30
export const VIEW_RADIUS = 8
export const HEAR_RADIUS = 5
export const SPEED = 4.4 // tiles per second
export const ROOM = { x1: 30, y1: 8, x2: 39, y2: 15 } // wall tiles
export const DOOR_ROWS = [11, 12] // gap in the room's left wall
export const MAX_BOTS = 500

const RADIUS = 0.3
const DOOR_PERIOD = TICK_HZ * 12

export type Zone = 'plaza' | 'room'
export type Kind = 'human' | 'bot' | 'meeting'

export interface Entity {
  id: number
  kind: Kind
  x: number
  y: number
  dx: number
  dy: number
  talking: boolean
}

export interface Snapshot {
  tick: number
  you: { id: number; x: number; y: number; zone: Zone; talking: boolean }
  doorClosed: boolean
  /** Other entities within VIEW_RADIUS: [id, x, y, 1 if human] */
  near: [number, number, number, number][]
  /** The only voices this client is subscribed to: [id, volume 0..1, zone] */
  audio: [number, number, Zone][]
  refused: number
}

export type ClientMessage =
  | { type: 'input'; dx: number; dy: number }
  | { type: 'talk'; on: boolean }
  | { type: 'door'; closed: boolean }
  | { type: 'bots'; count: number }
  | { type: 'subscribe'; id: number } // no honest client needs this; always refused
  | { type: 'alive' } // keeps a background tab from being dropped as stale
  | { type: 'leave' }

export function zoneOf(e: { x: number; y: number }): Zone {
  return e.x >= ROOM.x1 + 1 && e.x < ROOM.x2 && e.y >= ROOM.y1 + 1 && e.y < ROOM.y2 ? 'room' : 'plaza'
}

export function isWall(col: number, row: number, doorClosed: boolean): boolean {
  if (col <= 0 || row <= 0 || col >= MAP_W - 1 || row >= MAP_H - 1) return true
  const { x1, y1, x2, y2 } = ROOM
  if (col < x1 || col > x2 || row < y1 || row > y2) return false
  if (col === x1 && DOOR_ROWS.includes(row)) return doorClosed
  return col === x1 || col === x2 || row === y1 || row === y2
}

function blocked(x: number, y: number, doorClosed: boolean) {
  return [-RADIUS, RADIUS].some((ox) =>
    [-RADIUS, RADIUS].some((oy) => isWall(Math.floor(x + ox), Math.floor(y + oy), doorClosed))
  )
}

export function createWorld(random: () => number = Math.random) {
  const entities = new Map<number, Entity>()
  const refused = new Map<number, number>()
  let nextId = 1
  let tick = 0
  let doorClosed = false

  function add(kind: Kind, x: number, y: number) {
    const e: Entity = { id: nextId++, kind, x, y, dx: 0, dy: 0, talking: kind === 'human' }
    entities.set(e.id, e)
    return e
  }

  // Three stationary "colleagues" so the room always has something to hear.
  add('meeting', 32.5, 10.5)
  add('meeting', 33.5, 12)
  add('meeting', 32.5, 13.5)

  const humans = () => [...entities.values()].filter((e) => e.kind === 'human')
  /** Closing always works: whoever is in the doorway is moved clear, so nobody can hold the door open. */
  function setDoor(closed: boolean) {
    doorClosed = closed
    if (!closed) return
    for (const e of entities.values()) {
      const inGap = e.y + RADIUS >= DOOR_ROWS[0] && e.y - RADIUS < DOOR_ROWS[DOOR_ROWS.length - 1] + 1
      if (!inGap || e.x + RADIUS < ROOM.x1 || e.x - RADIUS >= ROOM.x1 + 1) continue
      e.x = zoneOf(e) === 'room' ? ROOM.x1 + 1 + RADIUS : ROOM.x1 - RADIUS - 0.01
    }
  }

  function setBots(count: number) {
    const want = Math.max(0, Math.min(MAX_BOTS, Math.floor(count) || 0))
    const bots = [...entities.values()].filter((e) => e.kind === 'bot')
    for (const b of bots.slice(want)) entities.delete(b.id)
    for (let i = bots.length; i < want; ) {
      const x = 1.5 + random() * (MAP_W - 3)
      const y = 1.5 + random() * (MAP_H - 3)
      if (blocked(x, y, true) || zoneOf({ x, y }) === 'room') continue
      add('bot', x, y)
      i++
    }
  }

  function remove(id: number) {
    entities.delete(id)
    refused.delete(id)
  }

  function handle(id: number, msg: ClientMessage) {
    const e = entities.get(id)
    if (!e || e.kind !== 'human') return
    if (msg.type === 'input') {
      // Direction only, clamped to length 1: a client cannot move faster or teleport.
      const dx = Number.isFinite(msg.dx) ? msg.dx : 0
      const dy = Number.isFinite(msg.dy) ? msg.dy : 0
      const len = Math.max(1, Math.hypot(dx, dy))
      e.dx = dx / len
      e.dy = dy / len
    } else if (msg.type === 'talk') {
      e.talking = !!msg.on
    } else if (msg.type === 'door') {
      // Only someone inside the room controls its door.
      if (zoneOf(e) === 'room') setDoor(!!msg.closed)
      else refused.set(id, (refused.get(id) ?? 0) + 1)
    } else if (msg.type === 'bots') {
      setBots(msg.count)
    } else if (msg.type === 'subscribe') {
      refused.set(id, (refused.get(id) ?? 0) + 1)
    } else if (msg.type === 'leave') {
      remove(id)
    }
  }

  function move(e: Entity) {
    const step = SPEED / TICK_HZ
    const nx = e.x + e.dx * step
    const ny = e.y + e.dy * step
    let hit = false
    if (!blocked(nx, e.y, doorClosed)) e.x = nx
    else hit = true
    if (!blocked(e.x, ny, doorClosed)) e.y = ny
    else hit = true
    return hit
  }

  /** Advance one tick and build a filtered snapshot for every entity (bots included, so load is honest). */
  function step() {
    tick++
    // With no person inside, a scripted host opens and closes the door for the demo.
    if (tick % DOOR_PERIOD === 0 && !humans().some((h) => zoneOf(h) === 'room')) setDoor(!doorClosed)

    for (const e of entities.values()) {
      if (e.kind === 'bot') {
        const t = tick / TICK_HZ + e.id * 1.7
        e.talking = t % 8 < 3
        const turn = (e.dx === 0 && e.dy === 0) || random() < 0.02
        if (turn) {
          const a = random() * Math.PI * 2
          e.dx = Math.cos(a) * 0.6
          e.dy = Math.sin(a) * 0.6
        }
        if (move(e)) e.dx = e.dy = 0
      } else if (e.kind === 'meeting') {
        e.talking = (tick / TICK_HZ + e.id * 2) % 6 < 4
      } else {
        move(e)
      }
    }

    // Spatial grid with VIEW_RADIUS cells: only the 3x3 neighbourhood is scanned.
    const grid = new Map<number, Entity[]>()
    const cell = (cx: number, cy: number) => cy * 1000 + cx
    for (const e of entities.values()) {
      const key = cell(Math.floor(e.x / VIEW_RADIUS), Math.floor(e.y / VIEW_RADIUS))
      const list = grid.get(key)
      if (list) list.push(e)
      else grid.set(key, [e])
    }

    const snapshots = new Map<number, string>()
    for (const me of entities.values()) {
      const zone = zoneOf(me)
      const snap: Snapshot = {
        tick,
        you: { id: me.id, x: me.x, y: me.y, zone, talking: me.talking },
        doorClosed,
        near: [],
        audio: [],
        refused: refused.get(me.id) ?? 0,
      }
      const cx = Math.floor(me.x / VIEW_RADIUS)
      const cy = Math.floor(me.y / VIEW_RADIUS)
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (const other of grid.get(cell(gx, gy)) ?? []) {
            if (other === me) continue
            const d = Math.hypot(other.x - me.x, other.y - me.y)
            if (d > VIEW_RADIUS) continue
            snap.near.push([other.id, +other.x.toFixed(2), +other.y.toFixed(2), other.kind === 'human' ? 1 : 0])
            // Server-side subscription: a closed door means no voice data crosses it.
            const theirs = zoneOf(other)
            if (!other.talking || d >= HEAR_RADIUS || (doorClosed && theirs !== zone)) continue
            const volume = Math.min(1, (HEAR_RADIUS - d) / (HEAR_RADIUS - 1))
            snap.audio.push([other.id, +volume.toFixed(2), theirs])
          }
        }
      }
      snapshots.set(me.id, JSON.stringify(snap))
    }
    return snapshots
  }

  return {
    join: () => add('human', 26.5 - (humans().length % 4), 11.9).id,
    remove,
    handle,
    step,
    setBots,
    entities,
    get doorClosed() {
      return doorClosed
    },
  }
}

/** Fixed-rate loop that schedules against the clock, so timer drift does not lower the tick rate. */
export function startLoop(fn: () => void, hz: number = TICK_HZ) {
  const period = 1000 / hz
  let next = performance.now() + period
  let timer: ReturnType<typeof setTimeout>
  const run = () => {
    fn()
    // After a long stall, skip the missed ticks instead of bursting.
    next = Math.max(next + period, performance.now())
    timer = setTimeout(run, next - performance.now())
  }
  timer = setTimeout(run, period)
  return () => clearTimeout(timer)
}

import { makeRoomMap, makeOutsideMap, MAP_W, MAP_H, HotspotDef } from './maps'
import { TILE, Facing } from './constants'

export interface DoorLink {
  toScene: string
  spawnCol: number
  spawnRow: number
  facing: Facing
}

export interface EdgeLink {
  toScene: string
  spawnCol: number
  spawnRow: number
}

export interface SceneDef {
  key: string
  title: string
  kind: 'room' | 'outside'
  tileMap: string[]
  hotspots: HotspotDef[]
  door: DoorLink
  left?: EdgeLink
  right?: EdgeLink
}

const doorCol = Math.floor(MAP_W / 2) - 1
const midRow = Math.floor(MAP_H / 2)

// ---- Rooms (indoor, 3 "working environments") ----------------------------

const lobbyMap = makeRoomMap([
  { x: 3, y: 3, char: 'K' },
  { x: 4, y: 3, char: 'K' },
  { x: 16, y: 10, char: 'R' },
  { x: 15, y: 10, char: 'R' },
  { x: 15, y: 9, char: 'R' },
  { x: 16, y: 9, char: 'R' },
])

const focusMap = makeRoomMap([
  { x: 9, y: 6, char: 'K' },
  { x: 10, y: 6, char: 'K' },
])

const teamPodMap = makeRoomMap([
  { x: 5, y: 2, char: 'H' },
  { x: 6, y: 2, char: 'H' },
  { x: 13, y: 2, char: 'H' },
  { x: 14, y: 2, char: 'H' },
])

// ---- Outside (3 connected outdoor strips) ---------------------------------

const courtyardMap = makeOutsideMap({
  openLeft: false,
  openRight: true,
  trees: [
    { x: 3, y: 3 }, { x: 3, y: 10 }, { x: 16, y: 3 }, { x: 16, y: 10 },
    { x: 2, y: 6 }, { x: 2, y: 7 },
  ],
})

const gardenPathMap = makeOutsideMap({
  openLeft: true,
  openRight: true,
  trees: [
    { x: 4, y: 4 }, { x: 15, y: 4 }, { x: 4, y: 9 }, { x: 15, y: 9 },
  ],
})

const plazaMap = makeOutsideMap({
  openLeft: true,
  openRight: false,
  trees: [
    { x: 3, y: 3 }, { x: 16, y: 3 }, { x: 3, y: 10 }, { x: 16, y: 10 },
    { x: 17, y: 6 }, { x: 17, y: 7 },
  ],
})

export const SCENES: Record<string, SceneDef> = {
  'room-lobby': {
    key: 'room-lobby',
    title: 'The Lobby',
    kind: 'room',
    tileMap: lobbyMap,
    hotspots: [],
    door: { toScene: 'out-courtyard', spawnCol: doorCol, spawnRow: 1, facing: 'down' },
  },
  'out-courtyard': {
    key: 'out-courtyard',
    title: 'Courtyard',
    kind: 'outside',
    tileMap: courtyardMap,
    hotspots: [],
    door: { toScene: 'room-lobby', spawnCol: doorCol, spawnRow: MAP_H - 2, facing: 'up' },
    right: { toScene: 'out-gardenpath', spawnCol: 1, spawnRow: midRow },
  },

  'room-focus': {
    key: 'room-focus',
    title: 'Focus Booth',
    kind: 'room',
    tileMap: focusMap,
    hotspots: [
      {
        x: 9,
        y: 5,
        prompt: 'Press E to sit',
        message: 'Quiet zone: proximity audio is muffled in here — heads-down time.',
      },
    ],
    door: { toScene: 'out-gardenpath', spawnCol: doorCol, spawnRow: 1, facing: 'down' },
  },
  'out-gardenpath': {
    key: 'out-gardenpath',
    title: 'Garden Path',
    kind: 'outside',
    tileMap: gardenPathMap,
    hotspots: [],
    door: { toScene: 'room-focus', spawnCol: doorCol, spawnRow: MAP_H - 2, facing: 'up' },
    left: { toScene: 'out-courtyard', spawnCol: MAP_W - 2, spawnRow: midRow },
    right: { toScene: 'out-plaza', spawnCol: 1, spawnRow: midRow },
  },

  'room-teampod': {
    key: 'room-teampod',
    title: 'Team Pod',
    kind: 'room',
    tileMap: teamPodMap,
    hotspots: [
      {
        x: 5,
        y: 3,
        prompt: 'Press E to inspect',
        message: 'Whiteboard: "Ship the Phase 1 demo — 3 rooms, 3 outdoor shots."',
      },
      {
        x: 13,
        y: 3,
        prompt: 'Press E to inspect',
        message: 'Sprint board: Networking MVP is next (Colyseus + WebSockets).',
      },
    ],
    door: { toScene: 'out-plaza', spawnCol: doorCol, spawnRow: 1, facing: 'down' },
  },
  'out-plaza': {
    key: 'out-plaza',
    title: 'Plaza',
    kind: 'outside',
    tileMap: plazaMap,
    hotspots: [],
    door: { toScene: 'room-teampod', spawnCol: doorCol, spawnRow: MAP_H - 2, facing: 'up' },
    left: { toScene: 'out-gardenpath', spawnCol: MAP_W - 2, spawnRow: midRow },
  },
}

export function tileToWorld(col: number, row: number) {
  return { x: col * TILE + TILE / 2, y: row * TILE + TILE / 2 }
}

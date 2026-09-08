import PartySocket from 'partysocket'
import type { Facing } from './constants'
import type { Player } from './session'

export interface RemotePeer {
  id: string
  name: string
  x: number
  y: number
  facing: Facing
}

type ServerMessage =
  | { type: 'roster'; peers: RemotePeer[] }
  | { type: 'update'; peer: RemotePeer }
  | { type: 'leave'; id: string }

const PARTYKIT_HOST = import.meta.env.VITE_PARTYKIT_HOST ?? '127.0.0.1:1999'
const SEND_INTERVAL_MS = 90

/** One PartySocket connection scoped to a single bado.world scene ("room"). */
export class RoomConnection {
  private socket: PartySocket
  private lastSentAt = 0
  private lastSent: { x: number; y: number; facing: Facing } | null = null

  onRoster: (peers: RemotePeer[]) => void = () => {}
  onPeerUpdate: (peer: RemotePeer) => void = () => {}
  onPeerLeave: (id: string) => void = () => {}

  constructor(room: string, player: Player, initial: { x: number; y: number; facing: Facing }) {
    this.socket = new PartySocket({ host: PARTYKIT_HOST, room })

    this.socket.addEventListener('open', () => {
      this.socket.send(JSON.stringify({ type: 'hello', id: player.id, name: player.name, ...initial }))
    })

    this.socket.addEventListener('message', (evt: MessageEvent<string>) => {
      let msg: ServerMessage
      try {
        msg = JSON.parse(evt.data)
      } catch {
        return
      }
      if (msg.type === 'roster') this.onRoster(msg.peers)
      else if (msg.type === 'update') this.onPeerUpdate(msg.peer)
      else if (msg.type === 'leave') this.onPeerLeave(msg.id)
    })
  }

  /** Call every frame; internally throttled and deduped. */
  sendPosition(x: number, y: number, facing: Facing) {
    const now = performance.now()
    if (now - this.lastSentAt < SEND_INTERVAL_MS) return
    if (this.lastSent && this.lastSent.x === x && this.lastSent.y === y && this.lastSent.facing === facing) return
    this.lastSentAt = now
    this.lastSent = { x, y, facing }
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: 'update', x, y, facing }))
    }
  }

  close() {
    this.socket.close()
  }
}

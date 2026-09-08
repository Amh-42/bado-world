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
// Must be comfortably shorter than the server's STALE_MS (13s) so a normal
// network hiccup never gets mistaken for a disconnect.
const HEARTBEAT_MS = 5000

/** One PartySocket connection scoped to a single bado.world scene ("room"). */
export class RoomConnection {
  private socket: PartySocket
  private player: Player
  private current: { x: number; y: number; facing: Facing }
  private lastSentAt = 0
  private lastSent: { x: number; y: number; facing: Facing } | null = null
  private heartbeat: ReturnType<typeof setInterval>

  onRoster: (peers: RemotePeer[]) => void = () => {}
  onPeerUpdate: (peer: RemotePeer) => void = () => {}
  onPeerLeave: (id: string) => void = () => {}

  constructor(room: string, player: Player, initial: { x: number; y: number; facing: Facing }) {
    this.player = player
    this.current = initial
    this.socket = new PartySocket({ host: PARTYKIT_HOST, room })

    this.socket.addEventListener('open', () => this.announce())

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

    // A full "hello" on a timer, independent of movement, so a peer that was
    // pruned as stale (server saw no traffic for a while) is reclaimed on the
    // very next tick instead of staying gone until the next scene transition.
    this.heartbeat = setInterval(() => this.announce(), HEARTBEAT_MS)
  }

  private announce() {
    if (this.socket.readyState !== WebSocket.OPEN) return
    this.socket.send(
      JSON.stringify({ type: 'hello', id: this.player.id, name: this.player.name, ...this.current })
    )
    this.lastSentAt = performance.now()
    this.lastSent = { ...this.current }
  }

  /** Call every frame; internally throttled and deduped. */
  sendPosition(x: number, y: number, facing: Facing) {
    this.current = { x, y, facing }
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
    clearInterval(this.heartbeat)
    this.socket.close()
  }
}

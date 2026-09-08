import type * as Party from 'partykit/server'

/**
 * One PartyKit room per bado.world scene (room name === scene key, e.g.
 * "room-lobby" or "out-plaza"), so only players standing in the same scene
 * see each other. State lives in memory for the room's lifetime only —
 * there is no persistence here, by design (see wiki/projects/personal/bado-world.md).
 */

interface PeerState {
  id: string
  name: string
  x: number
  y: number
  facing: 'up' | 'down' | 'left' | 'right'
}

type ClientMessage =
  | { type: 'hello'; id: string; name: string; x: number; y: number; facing: PeerState['facing'] }
  | { type: 'update'; x: number; y: number; facing: PeerState['facing'] }

type ServerMessage =
  | { type: 'roster'; peers: PeerState[] }
  | { type: 'update'; peer: PeerState }
  | { type: 'leave'; id: string }

export default class BadoWorldRoom implements Party.Server {
  peers = new Map<string, PeerState>() // keyed by connection.id

  constructor(readonly room: Party.Room) {}

  onConnect(connection: Party.Connection) {
    const roster: ServerMessage = { type: 'roster', peers: [...this.peers.values()] }
    connection.send(JSON.stringify(roster))
  }

  onMessage(raw: string, sender: Party.Connection) {
    let msg: ClientMessage
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }

    if (msg.type === 'hello') {
      const peer: PeerState = {
        id: sender.id,
        name: (msg.name || 'Guest').slice(0, 24),
        x: msg.x,
        y: msg.y,
        facing: msg.facing,
      }
      this.peers.set(sender.id, peer)
      const update: ServerMessage = { type: 'update', peer }
      this.room.broadcast(JSON.stringify(update), [sender.id])
      return
    }

    if (msg.type === 'update') {
      const existing = this.peers.get(sender.id)
      if (!existing) return
      existing.x = msg.x
      existing.y = msg.y
      existing.facing = msg.facing
      const update: ServerMessage = { type: 'update', peer: existing }
      this.room.broadcast(JSON.stringify(update), [sender.id])
    }
  }

  onClose(connection: Party.Connection) {
    this.peers.delete(connection.id)
    const leave: ServerMessage = { type: 'leave', id: connection.id }
    this.room.broadcast(JSON.stringify(leave))
  }
}

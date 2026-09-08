import type * as Party from 'partykit/server'

/**
 * One PartyKit room per bado.world scene (room name === scene key, e.g.
 * "room-lobby" or "out-plaza"), so only players standing in the same scene
 * see each other. State lives in memory for the room's lifetime only —
 * there is no persistence here, by design (see wiki/projects/personal/bado-world.md).
 *
 * Peers are keyed by the player's **account id**, not the ephemeral WebSocket
 * connection id — a page reload reclaims the same slot instead of leaving a
 * frozen duplicate behind. A peer is considered gone once it hasn't sent
 * anything (a movement update, or the periodic heartbeat "hello" the client
 * sends even while idle) for STALE_MS — this is what clears out a connection
 * that never sent a clean close frame (an abruptly killed process, or a
 * backgrounded tab whose JS timers got throttled to a stop).
 */

const STALE_MS = 13_000

interface PeerState {
  id: string
  name: string
  x: number
  y: number
  facing: 'up' | 'down' | 'left' | 'right'
  lastSeen: number
}

type PublicPeer = Omit<PeerState, 'lastSeen'>

type ClientMessage =
  | { type: 'hello'; id: string; name: string; x: number; y: number; facing: PeerState['facing'] }
  | { type: 'update'; x: number; y: number; facing: PeerState['facing'] }

type ServerMessage =
  | { type: 'roster'; peers: PublicPeer[] }
  | { type: 'update'; peer: PublicPeer }
  | { type: 'leave'; id: string }

function toPublic(p: PeerState): PublicPeer {
  const { lastSeen: _lastSeen, ...pub } = p
  return pub
}

export default class BadoWorldRoom implements Party.Server {
  peers = new Map<string, PeerState>() // accountId -> state
  connections = new Map<string, string>() // connectionId -> accountId

  constructor(readonly room: Party.Room) {}

  private pruneStale() {
    const now = Date.now()
    for (const [accountId, peer] of this.peers) {
      // `!peer.lastSeen` also catches entries from a previous server version that
      // predates this field (the room's in-memory state outlives a code deploy).
      if (!peer.lastSeen || now - peer.lastSeen > STALE_MS) {
        this.peers.delete(accountId)
        this.room.broadcast(JSON.stringify({ type: 'leave', id: accountId } satisfies ServerMessage))
      }
    }
  }

  onConnect(connection: Party.Connection) {
    this.pruneStale()
    const roster: ServerMessage = { type: 'roster', peers: [...this.peers.values()].map(toPublic) }
    connection.send(JSON.stringify(roster))
  }

  onMessage(raw: string, sender: Party.Connection) {
    this.pruneStale()

    let msg: ClientMessage
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }

    if (msg.type === 'hello') {
      const accountId = msg.id
      const peer: PeerState = {
        id: accountId,
        name: (msg.name || 'Guest').slice(0, 24),
        x: msg.x,
        y: msg.y,
        facing: msg.facing,
        lastSeen: Date.now(),
      }
      this.peers.set(accountId, peer)
      this.connections.set(sender.id, accountId)
      const update: ServerMessage = { type: 'update', peer: toPublic(peer) }
      this.room.broadcast(JSON.stringify(update), [sender.id])
      return
    }

    if (msg.type === 'update') {
      const accountId = this.connections.get(sender.id)
      if (!accountId) return
      const existing = this.peers.get(accountId)
      if (!existing) return
      existing.x = msg.x
      existing.y = msg.y
      existing.facing = msg.facing
      existing.lastSeen = Date.now()
      const update: ServerMessage = { type: 'update', peer: toPublic(existing) }
      this.room.broadcast(JSON.stringify(update), [sender.id])
    }
  }

  onClose(connection: Party.Connection) {
    const accountId = this.connections.get(connection.id)
    this.connections.delete(connection.id)
    if (accountId && this.peers.has(accountId)) {
      this.peers.delete(accountId)
      const leave: ServerMessage = { type: 'leave', id: accountId }
      this.room.broadcast(JSON.stringify(leave))
    }
  }
}

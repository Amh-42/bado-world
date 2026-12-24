/**
 * The simulated "server": one authoritative world in a worker. As a SharedWorker,
 * every tab of the lab page joins the same world; otherwise it serves one tab.
 * Nothing here touches the network.
 */
import { createWorld, startLoop, TICK_HZ, type ClientMessage } from './sim'

export interface LoadStats {
  hz: number
  p95Ms: number
  entities: number
  kBps: number
}

export type ServerMessage = { type: 'snapshot'; data: string } | ({ type: 'stats' } & LoadStats)

interface Port {
  postMessage(msg: ServerMessage): void
  onmessage: ((evt: MessageEvent<ClientMessage>) => void) | null
}

const STALE_MS = 15_000
const world = createWorld()
const clients = new Map<Port, { id: number; lastSeen: number; bytes: number }>()

function connect(port: Port) {
  port.onmessage = ({ data }) => {
    let client = clients.get(port)
    if (data.type === 'leave') {
      if (client) world.remove(client.id)
      clients.delete(port)
      return
    }
    if (!client) clients.set(port, (client = { id: world.join(), lastSeen: 0, bytes: 0 }))
    client.lastSeen = performance.now()
    world.handle(client.id, data)
  }
}

let durations: number[] = []
let windowStart = performance.now()

startLoop(() => {
  const started = performance.now()
  const snapshots = world.step()
  for (const [port, client] of clients) {
    if (started - client.lastSeen > STALE_MS) {
      world.remove(client.id)
      clients.delete(port)
      continue
    }
    const data = snapshots.get(client.id)
    if (!data) continue
    client.bytes += data.length
    port.postMessage({ type: 'snapshot', data })
  }
  durations.push(performance.now() - started)

  const elapsed = started - windowStart
  if (elapsed < 1000) return
  durations.sort((a, b) => a - b)
  for (const [port, client] of clients) {
    port.postMessage({
      type: 'stats',
      hz: (durations.length * 1000) / elapsed,
      p95Ms: durations[Math.floor(durations.length * 0.95)],
      entities: world.entities.size,
      kBps: client.bytes / 1024 / (elapsed / 1000),
    })
    client.bytes = 0
  }
  durations = []
  windowStart = started
}, TICK_HZ)

const scope = self as unknown as Port & { onconnect: ((e: MessageEvent) => void) | null }
if ('SharedWorkerGlobalScope' in self) scope.onconnect = (e) => connect(e.ports[0] as unknown as Port)
else connect(scope)

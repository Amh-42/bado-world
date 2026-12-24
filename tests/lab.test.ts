import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorld, startLoop, zoneOf, SPEED, TICK_HZ, VIEW_RADIUS, type Snapshot } from '../src/lab/sim.ts'

type World = ReturnType<typeof createWorld>

const run = (world: World, ticks: number, each?: (s: Map<number, string>) => void) => {
  for (let i = 0; i < ticks; i++) {
    const snaps = world.step()
    each?.(snaps)
  }
}
const see = (snaps: Map<number, string>, id: number): Snapshot => JSON.parse(snaps.get(id)!)
const place = (world: World, id: number, x: number, y: number) => Object.assign(world.entities.get(id)!, { x, y })

test('a modified client cannot hear a closed room', () => {
  const world = createWorld()
  const insider = world.join()
  const spy = world.join()
  place(world, insider, 32, 11.9)
  place(world, spy, 29.6, 11.9) // pressed against the doorway

  let heardOpen = 0
  run(world, TICK_HZ * 6, (s) => (heardOpen += see(s, spy).audio.filter((a) => a[2] === 'room').length))
  assert.ok(heardOpen > 0, 'control: with the door open the room is audible')

  world.handle(insider, { type: 'door', closed: true })
  assert.equal(world.doorClosed, true)
  let insiderHeard = 0
  run(world, TICK_HZ * 30, (s) => {
    for (const id of [1, 2, 3, insider]) world.handle(spy, { type: 'subscribe', id })
    world.handle(spy, { type: 'door', closed: false })
    world.handle(spy, { type: 'input', dx: 1000, dy: 0 })
    assert.equal(see(s, spy).audio.filter((a) => a[2] === 'room').length, 0)
    insiderHeard += see(s, insider).audio.length
  })
  assert.equal(world.doorClosed, true)
  assert.equal(zoneOf(world.entities.get(spy)!), 'plaza')
  assert.ok(insiderHeard > 0, 'people inside still hear each other')
})

test('someone standing in the doorway cannot stop the door closing', () => {
  const world = createWorld()
  const insider = world.join()
  const squatter = world.join()
  place(world, insider, 32, 11.9)
  place(world, squatter, 30.5, 11.9)

  world.handle(insider, { type: 'door', closed: true })
  assert.equal(world.doorClosed, true)
  run(world, TICK_HZ * 6, (s) => assert.equal(see(s, squatter).audio.filter((a) => a[2] === 'room').length, 0))
  assert.equal(zoneOf(world.entities.get(squatter)!), 'plaza')
  world.handle(squatter, { type: 'input', dx: -1, dy: 0 })
  run(world, TICK_HZ)
  assert.ok(world.entities.get(squatter)!.x < 29, 'and is not stuck in the wall')
})

test('the server limits speed, whatever the client sends', () => {
  const world = createWorld()
  const id = world.join()
  place(world, id, 10, 20)
  // Twice the legal input, small enough that an unclamped server would really move twice as far.
  world.handle(id, { type: 'input', dx: 2, dy: 0 })
  run(world, TICK_HZ)
  const e = world.entities.get(id)!
  assert.ok(Math.abs(e.x - 10 - SPEED) < 1e-9, `moved ${e.x - 10} tiles in one second`)
  world.handle(id, { type: 'input', dx: NaN, dy: Infinity })
  run(world, 1)
  assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y))
})

test('a client is only sent entities within the view radius', () => {
  const world = createWorld()
  const id = world.join()
  world.setBots(200)
  run(world, 30, (s) => {
    const snap = see(s, id)
    for (const [, x, y] of snap.near) assert.ok(Math.hypot(x - snap.you.x, y - snap.you.y) <= VIEW_RADIUS + 0.02)
    assert.ok(snap.near.length < 200)
  })
})

test('200 bots and 4 people hold the stated tick rate', async (t) => {
  const world = createWorld()
  for (let i = 0; i < 4; i++) world.join()
  world.setBots(200)
  assert.equal(world.entities.size, 207)

  const durations: number[] = []
  const started = performance.now()
  const stop = startLoop(() => {
    const t0 = performance.now()
    world.step()
    durations.push(performance.now() - t0)
  })
  await new Promise((resolve) => setTimeout(resolve, 3000))
  stop()
  const hz = (durations.length * 1000) / (performance.now() - started)
  const p95 = durations.sort((a, b) => a - b)[Math.floor(durations.length * 0.95)]
  t.diagnostic(`${hz.toFixed(2)} Hz, p95 tick work ${p95.toFixed(2)} ms`)
  assert.ok(hz >= TICK_HZ * 0.95, `tick rate ${hz}`)
  assert.ok(p95 < 1000 / TICK_HZ, `p95 ${p95}`)
})

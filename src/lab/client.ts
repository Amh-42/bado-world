import Phaser from 'phaser'
import { TILE, type Facing } from '../constants'
import { generateTextures } from '../textures'
import { MAP_W, MAP_H, ROOM, DOOR_ROWS, TICK_HZ, isWall, type ClientMessage, type Snapshot } from './sim'
import type { LoadStats, ServerMessage } from './server.worker'

const $ = (id: string) => document.getElementById(id)!

function connectServer(onMessage: (msg: ServerMessage) => void): (msg: ClientMessage) => void {
  const receive = (e: MessageEvent<ServerMessage>) => onMessage(e.data)
  if (typeof SharedWorker !== 'undefined') {
    const { port } = new SharedWorker(new URL('./server.worker.ts', import.meta.url), { type: 'module' })
    port.onmessage = receive
    return (msg) => port.postMessage(msg)
  }
  $('mode').textContent = 'This browser has no SharedWorker: one tab, one person.'
  const worker = new Worker(new URL('./server.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = receive
  return (msg) => worker.postMessage(msg)
}

let snap: Snapshot | null = null
const send = connectServer((msg) => {
  if (msg.type === 'snapshot') snap = JSON.parse(msg.data)
  else {
    showStats(msg)
    // Hidden tabs stop animating, but still receive messages: answer to stay in the world.
    send({ type: 'alive' })
  }
})

function showStats(s: LoadStats) {
  $('hz').textContent = `${s.hz.toFixed(1)} Hz (target ${TICK_HZ})`
  $('p95').textContent = `${s.p95Ms.toFixed(1)} ms of ${(1000 / TICK_HZ).toFixed(0)} ms`
  $('total').textContent = String(s.entities)
  $('kbps').textContent = `${s.kBps.toFixed(1)} KB/s`
}

function showVoices(s: Snapshot) {
  $('zone').textContent = s.you.zone === 'room' ? 'Meeting room' : 'Plaza'
  $('door').textContent = s.doorClosed ? 'closed' : 'open'
  $('near').textContent = String(s.near.length)
  $('refused').textContent = String(s.refused)
  $('mic').textContent = s.you.talking ? 'on' : 'muted'
  $('fromRoom').textContent = String(s.audio.filter((a) => a[2] === 'room').length)
  const loudest = [...s.audio].sort((a, b) => b[1] - a[1]).slice(0, 5)
  $('voices').replaceChildren(
    ...(loudest.length ? loudest : [null]).map((a) => {
      const row = document.createElement('div')
      row.className = 'voice'
      if (!a) {
        row.textContent = 'silence'
        return row
      }
      const name = document.createElement('span')
      name.textContent = `#${a[0]} ${a[2] === 'room' ? '(room)' : ''}`
      const bar = document.createElement('meter')
      bar.value = a[1]
      row.append(name, bar)
      return row
    })
  )
}

interface Avatar {
  sprite: Phaser.GameObjects.Sprite
  x: number
  y: number
}

class LabScene extends Phaser.Scene {
  private me!: Avatar
  private others = new Map<number, Avatar>()
  private door: Phaser.GameObjects.Image[] = []
  private rings!: Phaser.GameObjects.Graphics
  private keys!: Record<string, Phaser.Input.Keyboard.Key>
  private lastSentAt = 0
  private lastTick = 0

  create() {
    generateTextures(this)
    for (let row = 0; row < MAP_H; row++) {
      for (let col = 0; col < MAP_W; col++) {
        const inRoom = col >= ROOM.x1 && col <= ROOM.x2 && row >= ROOM.y1 && row <= ROOM.y2
        const tex = isWall(col, row, false) ? 'wall' : inRoom ? 'floor' : 'grass'
        this.add.image((col + 0.5) * TILE, (row + 0.5) * TILE, tex)
      }
    }
    this.door = DOOR_ROWS.map((row) => this.add.image((ROOM.x1 + 0.5) * TILE, (row + 0.5) * TILE, 'door'))
    this.rings = this.add.graphics().setDepth(5)
    this.me = this.avatar(26.5, 11.9, 0xffffff, 20)
    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE).startFollow(this.me.sprite, true, 0.2, 0.2)
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,M') as Record<string, Phaser.Input.Keyboard.Key>
  }

  private avatar(x: number, y: number, tint: number, depth: number): Avatar {
    const sprite = this.add.sprite(x * TILE, y * TILE, 'player-down').setTint(tint).setDepth(depth)
    return { sprite, x, y }
  }

  update(time: number) {
    const k = this.keys
    const dx = Number(k.D.isDown || k.RIGHT.isDown) - Number(k.A.isDown || k.LEFT.isDown)
    const dy = Number(k.S.isDown || k.DOWN.isDown) - Number(k.W.isDown || k.UP.isDown)
    if (time - this.lastSentAt > 1000 / TICK_HZ) {
      this.lastSentAt = time
      send({ type: 'input', dx, dy })
    }
    if (snap) {
      if (Phaser.Input.Keyboard.JustDown(k.E)) send({ type: 'door', closed: !snap.doorClosed })
      if (Phaser.Input.Keyboard.JustDown(k.M)) send({ type: 'talk', on: !snap.you.talking })
      if (snap.tick !== this.lastTick) this.apply(snap)
    }

    this.rings.clear()
    const heard = new Map(snap?.audio.map((a) => [a[0], a[1]]))
    for (const [id, a] of [...this.others, [0, this.me] as const]) {
      a.sprite.x = Phaser.Math.Linear(a.sprite.x, a.x * TILE, 0.3)
      a.sprite.y = Phaser.Math.Linear(a.sprite.y, a.y * TILE, 0.3)
      const volume = heard.get(id)
      if (volume) this.rings.lineStyle(2, 0xffe7b3, volume).strokeCircle(a.sprite.x, a.sprite.y, 17)
    }
    const facing: Facing | null = dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : dy > 0 ? 'down' : null
    if (facing) this.me.sprite.setTexture(`player-${facing}`)
  }

  private apply(s: Snapshot) {
    this.lastTick = s.tick
    this.me.x = s.you.x
    this.me.y = s.you.y
    for (const tile of this.door) tile.setVisible(s.doorClosed)
    const seen = new Set<number>()
    for (const [id, x, y, human] of s.near) {
      seen.add(id)
      let other = this.others.get(id)
      if (!other) {
        other = this.avatar(x, y, human ? 0x7fd4ff : 0xb9a3e3, 10)
        this.others.set(id, other)
      }
      other.x = x
      other.y = y
    }
    // Anyone outside the view radius was not sent, so we no longer draw them.
    for (const [id, a] of this.others) {
      if (seen.has(id)) continue
      a.sprite.destroy()
      this.others.delete(id)
    }
    showVoices(s)
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  pixelArt: true,
  backgroundColor: '#0d0f14',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  scene: LabScene,
})

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-bots]')) {
  button.onclick = () => send({ type: 'bots', count: Number(button.dataset.bots) })
}
// Forged requests a modified client could send. The server refuses them.
$('cheat').onclick = () => {
  for (const id of [1, 2, 3]) send({ type: 'subscribe', id })
  if (snap?.you.zone !== 'room') send({ type: 'door', closed: false })
}
// Buttons must not keep keyboard focus, or movement keys would go to them.
document.addEventListener('click', () => (document.activeElement as HTMLElement | null)?.blur())
// Stop walking when the tab is hidden, as no further key events will arrive.
document.addEventListener('visibilitychange', () => document.hidden && send({ type: 'input', dx: 0, dy: 0 }))
addEventListener('pagehide', () => send({ type: 'leave' }))

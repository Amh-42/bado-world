import Phaser from 'phaser'
import { TILE, PLAYER_SPEED, Facing } from '../constants'
import { SCENES, tileToWorld } from '../world'
import { MAP_W, MAP_H, HotspotDef } from '../maps'
import { getPlayer, colorForPlayer } from '../session'
import { RoomConnection, RemotePeer } from '../multiplayer'

interface RemoteEntry {
  sprite: Phaser.GameObjects.Sprite
  label: Phaser.GameObjects.Text
  targetX: number
  targetY: number
}

const TEXTURE_FOR: Record<string, string | null> = {
  '#': 'wall',
  '.': null, // set per-scene kind below
  D: 'door',
  R: 'rug',
  K: 'desk',
  H: 'board',
  P: 'path',
  T: 'tree',
}

const BLOCKING = new Set(['#', 'K', 'H', 'T'])

interface StartData {
  spawnCol: number
  spawnRow: number
  facing: Facing
}

export class TileScene extends Phaser.Scene {
  private sceneKey: string
  private player!: Phaser.Physics.Arcade.Sprite
  private walls: Phaser.GameObjects.Rectangle[] = []
  private doorZones: { col: number; row: number }[] = []
  private hotspotZones: { def: HotspotDef; zone: Phaser.GameObjects.Zone }[] = []
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys
  private wasd!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>
  private eKey!: Phaser.Input.Keyboard.Key
  private facing: Facing = 'down'
  private transitioning = false
  private promptText!: Phaser.GameObjects.Text
  private messageText!: Phaser.GameObjects.Text
  private activeHotspot: HotspotDef | null = null
  private connection!: RoomConnection
  private remotePlayers = new Map<string, RemoteEntry>()
  private localLabel!: Phaser.GameObjects.Text

  constructor(sceneKey: string) {
    super(sceneKey)
    this.sceneKey = sceneKey
  }

  init(_data: Partial<StartData>) {
    this.transitioning = false
  }

  create(data: Partial<StartData>) {
    const def = SCENES[this.sceneKey]
    const floorTex = def.kind === 'room' ? 'floor' : 'grass'

    this.walls = []
    this.doorZones = []
    this.hotspotZones = []

    for (let row = 0; row < MAP_H; row++) {
      const line = def.tileMap[row]
      for (let col = 0; col < MAP_W; col++) {
        const ch = line[col]
        const { x, y } = tileToWorld(col, row)
        const tex = ch === '.' ? floorTex : TEXTURE_FOR[ch]
        if (tex) this.add.image(x, y, tex)

        if (BLOCKING.has(ch)) {
          const hitbox = this.add.rectangle(x, y, TILE, TILE, 0x000000, 0)
          this.physics.add.existing(hitbox, true) // static body
          this.walls.push(hitbox)
        }
        if (ch === 'D') this.doorZones.push({ col, row })
      }
    }

    const spawnCol = data.spawnCol ?? Math.floor(MAP_W / 2)
    const spawnRow = data.spawnRow ?? Math.floor(MAP_H / 2)
    this.facing = data.facing ?? 'down'
    const spawn = tileToWorld(spawnCol, spawnRow)

    this.player = this.physics.add.sprite(spawn.x, spawn.y, `player-${this.facing}`)
    this.player.setSize(20, 16).setOffset(4, 12)
    this.player.setCollideWorldBounds(true)
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE)
    this.physics.add.collider(this.player, this.walls)

    for (const hs of def.hotspots) {
      const { x, y } = tileToWorld(hs.x, hs.y)
      const zone = this.add.zone(x, y, TILE, TILE)
      this.physics.add.existing(zone, true)
      this.hotspotZones.push({ def: hs, zone })
    }

    this.cameras.main.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE)
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15)
    this.cameras.main.setZoom(1.3)
    this.cameras.main.setSize(this.scale.width, this.scale.height)
    this.cameras.main.fadeIn(280, 13, 15, 20)

    const onResize = (gameSize: Phaser.Structs.Size) => this.cameras.main.setSize(gameSize.width, gameSize.height)
    this.scale.on('resize', onResize)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off('resize', onResize))

    const kb = this.input.keyboard!
    this.cursors = kb.createCursorKeys()
    this.wasd = {
      W: kb.addKey('W'),
      A: kb.addKey('A'),
      S: kb.addKey('S'),
      D: kb.addKey('D'),
    }
    this.eKey = kb.addKey('E')

    this.scene.get('ui').events.emit('location', def.title)

    this.promptText = this.add
      .text(0, 0, '', { fontSize: '11px', color: '#ffffff', fontFamily: 'monospace' })
      .setOrigin(0.5, 0.5)
      .setDepth(50)
      .setVisible(false)

    this.messageText = this.add
      .text(0, 0, '', {
        fontSize: '12px',
        color: '#1c1e24',
        fontFamily: 'monospace',
        backgroundColor: '#f3f3ef',
        padding: { x: 8, y: 6 },
        wordWrap: { width: 220 },
      })
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(60)
      .setVisible(false)

    const player = getPlayer()
    this.localLabel = this.add
      .text(spawn.x, spawn.y - 22, player.name, { fontSize: '9px', color: '#ffffff', fontFamily: 'monospace' })
      .setOrigin(0.5, 1)
      .setDepth(40)

    this.remotePlayers = new Map()
    this.connection = new RoomConnection(this.sceneKey, player, { x: spawn.x, y: spawn.y, facing: this.facing })
    this.connection.onRoster = (peers) => peers.forEach((p) => this.upsertRemote(p))
    this.connection.onPeerUpdate = (p) => this.upsertRemote(p)
    this.connection.onPeerLeave = (id) => this.removeRemote(id)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.connection.close())
  }

  private upsertRemote(peer: RemotePeer) {
    let entry = this.remotePlayers.get(peer.id)
    if (!entry) {
      const sprite = this.add.sprite(peer.x, peer.y, `player-${peer.facing}`).setTint(colorForPlayer(peer.id)).setDepth(10)
      const label = this.add
        .text(peer.x, peer.y - 22, peer.name, { fontSize: '9px', color: '#ffffff', fontFamily: 'monospace' })
        .setOrigin(0.5, 1)
        .setDepth(40)
      entry = { sprite, label, targetX: peer.x, targetY: peer.y }
      this.remotePlayers.set(peer.id, entry)
    }
    entry.targetX = peer.x
    entry.targetY = peer.y
    entry.sprite.setTexture(`player-${peer.facing}`)
  }

  private removeRemote(id: string) {
    const entry = this.remotePlayers.get(id)
    if (!entry) return
    entry.sprite.destroy()
    entry.label.destroy()
    this.remotePlayers.delete(id)
  }

  update(_time: number, delta: number) {
    if (this.transitioning) {
      this.player.setVelocity(0, 0)
      return
    }

    const left = this.cursors.left.isDown || this.wasd.A.isDown
    const right = this.cursors.right.isDown || this.wasd.D.isDown
    const up = this.cursors.up.isDown || this.wasd.W.isDown
    const down = this.cursors.down.isDown || this.wasd.S.isDown

    let vx = 0
    let vy = 0
    if (left) vx -= 1
    if (right) vx += 1
    if (up) vy -= 1
    if (down) vy += 1

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy)
      vx = (vx / len) * PLAYER_SPEED
      vy = (vy / len) * PLAYER_SPEED
      this.facing = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : vy > 0 ? 'down' : 'up'
      this.player.setTexture(`player-${this.facing}`)
    }
    this.player.setVelocity(vx, vy)

    this.checkHotspots()
    this.checkDoors()
    this.checkEdges(delta)

    this.localLabel.setPosition(this.player.x, this.player.y - 22)
    for (const entry of this.remotePlayers.values()) {
      entry.sprite.x = Phaser.Math.Linear(entry.sprite.x, entry.targetX, 0.25)
      entry.sprite.y = Phaser.Math.Linear(entry.sprite.y, entry.targetY, 0.25)
      entry.label.setPosition(entry.sprite.x, entry.sprite.y - 22)
    }
    this.connection.sendPosition(this.player.x, this.player.y, this.facing)
  }

  private checkHotspots() {
    const near = this.hotspotZones.find(({ zone }) =>
      Phaser.Math.Distance.Between(this.player.x, this.player.y, zone.x, zone.y) < TILE * 0.8
    )
    this.activeHotspot = near?.def ?? null

    if (this.activeHotspot) {
      this.promptText.setText(this.activeHotspot.prompt).setPosition(this.player.x, this.player.y - 26).setVisible(true)
      if (Phaser.Input.Keyboard.JustDown(this.eKey)) {
        this.messageText
          .setText(this.activeHotspot.message)
          .setPosition(this.cameras.main.width / 2, this.cameras.main.height - 24)
          .setVisible(true)
        this.time.delayedCall(2600, () => this.messageText.setVisible(false))
      }
    } else {
      this.promptText.setVisible(false)
    }
  }

  private checkDoors() {
    const def = SCENES[this.sceneKey]
    const playerTile = {
      col: Math.floor(this.player.x / TILE),
      row: Math.floor(this.player.y / TILE),
    }
    const onDoor = this.doorZones.some((d) => d.col === playerTile.col && d.row === playerTile.row)
    if (onDoor) this.goTo(def.door.toScene, def.door.spawnCol, def.door.spawnRow, def.door.facing)
  }

  private checkEdges(_delta: number) {
    const def = SCENES[this.sceneKey]
    if (def.kind !== 'outside') return
    if (def.left && this.player.x <= TILE * 0.5) {
      this.goTo(def.left.toScene, def.left.spawnCol, def.left.spawnRow, 'right')
    } else if (def.right && this.player.x >= MAP_W * TILE - TILE * 0.5) {
      this.goTo(def.right.toScene, def.right.spawnCol, def.right.spawnRow, 'left')
    }
  }

  private goTo(target: string, col: number, row: number, facing: Facing) {
    if (this.transitioning) return
    this.transitioning = true
    this.cameras.main.fadeOut(220, 13, 15, 20)
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(target, { spawnCol: col, spawnRow: row, facing })
    })
  }
}

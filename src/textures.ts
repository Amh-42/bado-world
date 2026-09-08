import Phaser from 'phaser'
import { TILE, COLORS } from './constants'

/**
 * All art in this demo is generated at boot time with Phaser's Graphics API.
 * Nothing is downloaded — swap this module for a Tiled/Kenney tileset later
 * (see README) without touching scene or movement logic.
 */
export function generateTextures(scene: Phaser.Scene) {
  const g = scene.add.graphics()

  const tile = (key: string, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    g.clear()
    draw(g)
    g.generateTexture(key, TILE, TILE)
  }

  tile('floor', (g) => {
    g.fillStyle(COLORS.floorWood).fillRect(0, 0, TILE, TILE)
    g.lineStyle(1, COLORS.floorWoodDark, 0.6)
    for (let i = 0; i <= TILE; i += 8) g.lineBetween(i, 0, i, TILE)
  })

  tile('wall', (g) => {
    g.fillStyle(COLORS.wall).fillRect(0, 0, TILE, TILE)
    g.lineStyle(2, COLORS.wallDark, 1)
    g.strokeRect(1, 1, TILE - 2, TILE - 2)
    g.lineBetween(0, TILE / 2, TILE, TILE / 2)
  })

  tile('door', (g) => {
    g.fillStyle(COLORS.door).fillRect(0, 0, TILE, TILE)
    g.lineStyle(2, COLORS.wallDark, 1)
    g.strokeRect(2, 2, TILE - 4, TILE - 4)
    g.fillStyle(COLORS.doorKnob).fillCircle(TILE - 9, TILE / 2, 2.5)
  })

  tile('grass', (g) => {
    g.fillStyle(COLORS.grass).fillRect(0, 0, TILE, TILE)
    g.fillStyle(COLORS.grassDark, 0.5)
    for (let i = 0; i < 6; i++) {
      const x = ((i * 53) % TILE)
      const y = ((i * 29) % TILE)
      g.fillRect(x, y, 3, 3)
    }
  })

  tile('path', (g) => {
    g.fillStyle(COLORS.path).fillRect(0, 0, TILE, TILE)
    g.fillStyle(COLORS.pathDark, 0.5)
    g.fillRect(4, 4, 3, 3)
    g.fillRect(20, 14, 3, 3)
    g.fillRect(10, 24, 3, 3)
  })

  tile('tree', (g) => {
    g.fillStyle(COLORS.grass).fillRect(0, 0, TILE, TILE)
    g.fillStyle(COLORS.trunk).fillRect(TILE / 2 - 3, TILE - 12, 6, 12)
    g.fillStyle(COLORS.tree).fillCircle(TILE / 2, TILE / 2 - 4, 13)
  })

  tile('board', (g) => {
    g.fillStyle(COLORS.floorWood).fillRect(0, 0, TILE, TILE)
    g.fillStyle(COLORS.boardFrame).fillRect(3, 3, TILE - 6, TILE - 10)
    g.fillStyle(COLORS.board).fillRect(6, 6, TILE - 12, TILE - 16)
    g.lineStyle(1, COLORS.boardFrame, 0.8)
    g.lineBetween(9, 12, TILE - 9, 12)
    g.lineBetween(9, 17, TILE - 14, 17)
  })

  tile('desk', (g) => {
    g.fillStyle(COLORS.floorWood).fillRect(0, 0, TILE, TILE)
    g.fillStyle(COLORS.desk).fillRect(2, 10, TILE - 4, TILE - 14)
    g.fillStyle(COLORS.wallDark, 0.4).fillRect(2, 10, TILE - 4, 4)
  })

  tile('rug', (g) => {
    g.fillStyle(COLORS.floorWood).fillRect(0, 0, TILE, TILE)
    g.fillStyle(0xd9536b, 0.35).fillRect(2, 2, TILE - 4, TILE - 4)
  })

  // Player: 4-directional facing indicator on a simple body, per §4.1 of the spec.
  const P = 28
  const player = (key: string, facing: 'down' | 'up' | 'left' | 'right') => {
    g.clear()
    g.fillStyle(0x000000, 0.25).fillEllipse(P / 2, P - 4, 16, 6)
    g.fillStyle(COLORS.player).fillRoundedRect(4, 6, P - 8, P - 10, 6)
    g.fillStyle(COLORS.playerAccent).fillCircle(P / 2, 10, 6)
    g.fillStyle(0x2a2a2a)
    const eye = 2
    if (facing === 'down') {
      g.fillCircle(P / 2 - 3, 10, eye)
      g.fillCircle(P / 2 + 3, 10, eye)
    } else if (facing === 'up') {
      g.fillStyle(COLORS.playerAccent).fillCircle(P / 2, 9, 6) // hide face, show back of head
    } else if (facing === 'left') {
      g.fillCircle(P / 2 - 4, 10, eye)
    } else {
      g.fillCircle(P / 2 + 4, 10, eye)
    }
    g.generateTexture(key, P, P)
  }
  player('player-down', 'down')
  player('player-up', 'up')
  player('player-left', 'left')
  player('player-right', 'right')

  // Interaction prompt bubble
  g.clear()
  g.fillStyle(0x1c1e24, 0.92).fillRoundedRect(0, 0, 76, 22, 6)
  g.lineStyle(1, 0xffffff, 0.25).strokeRoundedRect(0, 0, 76, 22, 6)
  g.generateTexture('prompt-bg', 76, 22)

  g.destroy()
}

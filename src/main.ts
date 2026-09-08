import Phaser from 'phaser'
import { BootScene } from './scenes/BootScene'
import { UIScene } from './scenes/UIScene'
import { TileScene } from './scenes/TileScene'
import { SCENES } from './world'

const tileScenes = Object.keys(SCENES).map((key) => new TileScene(key))

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: 480,
  height: 320,
  pixelArt: true,
  backgroundColor: '#0d0f14',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: '100%',
    height: '100%',
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 0 }, debug: false },
  },
  scene: [BootScene, UIScene, ...tileScenes],
}

new Phaser.Game(config)

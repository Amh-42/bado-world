import Phaser from 'phaser'
import { generateTextures } from '../textures'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  create() {
    generateTextures(this)
    this.scene.launch('ui')
    this.scene.start('room-lobby', { spawnCol: 10, spawnRow: 6, facing: 'down' })
  }
}

import Phaser from 'phaser'

export class UIScene extends Phaser.Scene {
  private label!: Phaser.GameObjects.Text

  constructor() {
    super('ui')
  }

  create() {
    this.add
      .text(12, 10, 'bado.world', { fontSize: '13px', color: '#ffe7b3', fontFamily: 'monospace' })
      .setScrollFactor(0)
      .setDepth(100)

    this.label = this.add
      .text(12, 28, '', { fontSize: '15px', color: '#ffffff', fontFamily: 'monospace' })
      .setScrollFactor(0)
      .setDepth(100)

    const hint = this.add
      .text(12, this.scale.height - 22, 'WASD / Arrows to move · E to interact · walk off-screen to explore', {
        fontSize: '10px',
        color: '#b7bac2',
        fontFamily: 'monospace',
      })
      .setScrollFactor(0)
      .setDepth(100)

    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => hint.setY(gameSize.height - 22))

    this.events.on('location', (title: string) => this.label.setText(title))
  }
}

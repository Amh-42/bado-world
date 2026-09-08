import { mountAuthGate } from './auth-gate'
import { startGame } from './main'

mountAuthGate((player) => {
  startGame(player)
})

// Все уровни игры. Уровни лежат по мирам (src/levels/<мир>/NN.json), миры и сквозные номера — worlds.ts.
export {
  LEVELS,
  WORLDS,
  SLOTS,
  TOTAL_SLOTS,
  WORLD_SIZE,
  CHALLENGE_EVERY,
  worldOfNum,
  numberInWorld,
  isChallenge,
  levelByNum,
  type World,
  type WorldId,
  type Slot,
} from './worlds';

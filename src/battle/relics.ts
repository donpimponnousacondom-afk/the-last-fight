// Both public factories build the same wrist art. Sharing the constructor
// keeps studio thumbnails, performances and exported instances in sync.
export { relics, type Relic } from './relic-catalog'
export { makeArcade as makeRelic } from './arcade-gear'

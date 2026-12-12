import { gold, line, foil, type Drawing } from './arcade-enamel'

export const daybreak: Drawing = (p) => foil(p, gold, 0.987, 0.049, 0.063, 0.151)
export const express: Drawing = (p) => line(p, gold, -0.203, 0.69, 0x231924)
export const rushHour: Drawing = (p) => line(p, gold, -0.526, 0.951, 0xaa5432)

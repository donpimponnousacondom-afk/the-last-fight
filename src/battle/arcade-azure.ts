import { ice, line, foil, type Drawing } from './arcade-enamel'

export const blueHour: Drawing = (p) => foil(p, ice, 1.115, 0.067, 0.071, 0.139)
export const afterimage: Drawing = (p) => foil(p, ice, 0.775, 0.048, 0.062, 0.105)
export const stillwater: Drawing = (p) => line(p, ice, -0.413, 0.96, 0x0d2752)

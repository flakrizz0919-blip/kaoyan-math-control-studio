import type { NonlinearModel, Point } from '../types'
import { complex } from './complex'

/** One update of a symmetric nonlinearity. previous is the previous output for the two memory models. */
export function nonlinearOutput(model: NonlinearModel, x: number, threshold = 1, gain = 1, previous = 0) {
  switch (model) {
    case 'saturation':
      return gain * Math.max(-threshold, Math.min(threshold, x))
    case 'deadZone':
      return gain * Math.sign(x) * Math.max(0, Math.abs(x) - threshold)
    case 'relay':
      return gain * Math.sign(x)
    case 'hysteresis':
      return x >= threshold ? gain : x <= -threshold ? -gain : previous
    case 'backlash':
      return Math.max(gain * (x - threshold), Math.min(gain * (x + threshold), previous))
  }
}
/** First harmonic relative to a sine input. One warm-up cycle establishes the hysteresis branch. */
export function describingFunction(
  model: NonlinearModel,
  amplitude: number,
  threshold = 1,
  gain = 1,
  samples = 1024,
) {
  if (amplitude <= 0 || samples < 16 || !Number.isInteger(samples))
    throw new RangeError('Expected positive amplitude and at least 16 samples')
  const loop: Point[] = []
  let previous = 0,
    re = 0,
    im = 0
  for (let i = 0; i <= 2 * samples; i++) {
    const t = (2 * Math.PI * i) / samples,
      x = amplitude * Math.sin(t),
      y = nonlinearOutput(model, x, threshold, gain, previous)
    previous = y
    if (i >= samples) loop.push({ x, y })
    if (i >= samples && i < 2 * samples) {
      re += y * Math.sin(t)
      im += y * Math.cos(t)
    }
  }
  return { loop, value: complex((2 * re) / (amplitude * samples), (2 * im) / (amplitude * samples)) }
}

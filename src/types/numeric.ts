export interface Point {
  x: number
  y: number
}
export interface Point3 extends Point {
  z: number
}
/** Curve samples retain their independent parameter, including signed polar radius. */
export interface CurvePoint extends Point {
  t?: number
  theta?: number
  r?: number
}
export interface Series {
  label: string
  segments: CurvePoint[][]
  style?: 'line' | 'points'
}
export interface Surface {
  label: string
  rows: (Point3 | null)[][]
}
export interface Complex {
  re: number
  im: number
}
export type Matrix = number[][]
/** Descending powers of s, delay in seconds. */
export interface TransferFunction {
  num: number[]
  den: number[]
  delay?: number
}
/** Continuous-time SISO. B and C are stored as flat column and row vectors. */
export interface StateSpace {
  A: Matrix
  B: number[]
  C: number[]
  D: number
}
export interface Distribution {
  time: number
  order: number
  weight: number
}

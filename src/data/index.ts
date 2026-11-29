import type { CatalogItem, SubjectId } from '../types'
import { math2Calculus } from './math2Calculus'
import { math2LinearAlgebra } from './math2LinearAlgebra'
import { autoControl } from './autoControl'
import { linearControl } from './linearControl'

export { math2Calculus, math2LinearAlgebra, autoControl, linearControl }
export { referencesBySubject, type StudyReference } from './references'
export const subjectNames: Record<SubjectId, string> = {
  'math2-calculus': '考研数学二 · 高等数学',
  'math2-linalg': '考研数学二 · 线性代数',
  'auto-control': '考研自动控制原理 · 经典控制',
  'linear-control': '考研线性控制系统 · 现代控制',
}
export const catalog: CatalogItem[] = [
  ...math2Calculus,
  ...math2LinearAlgebra,
  ...autoControl,
  ...linearControl,
]
export const catalogById: ReadonlyMap<string, CatalogItem> = new Map(catalog.map((item) => [item.id, item]))

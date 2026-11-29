import type {
  CatalogMetadata,
  DefaultView,
  ExamFrequency,
  ItemConfig,
  ItemFor,
  ModelsByKind,
  ParamDef,
  PlotKind,
  Range,
  SubjectId,
  Variant,
} from '../types'

export const tex = String.raw
export function param(
  key: string,
  label: string,
  symbol: string,
  min: number,
  max: number,
  step: number,
  defaultValue: number,
  unit?: string,
): ParamDef {
  return { key, label, symbol, min, max, step, defaultValue, unit, animatable: true }
}
export function variant<const M extends ModelsByKind[PlotKind]>(
  model: M,
  label: string,
  formulaLatex: string,
  domain?: Range,
  defaultView?: DefaultView,
) {
  return { model, label, formulaLatex, domain, defaultView }
}
type Extras<K extends PlotKind> = Partial<
  Pick<
    CatalogMetadata,
    'aliases' | 'tags' | 'relatedIds' | 'secondaryFormulasLatex' | 'defaultView' | 'subCategory'
  >
> &
  Pick<ItemConfig<K>, 'presets'>
export function subjectBuilder(subject: SubjectId) {
  return function item<K extends PlotKind>(
    plotKind: K,
    category: string,
    id: string,
    name: string,
    englishName: string,
    pinyin: string,
    frequency: ExamFrequency,
    variants: Variant<NoInfer<K>>[],
    params: ParamDef[],
    summary: string,
    keyProperties: string[],
    examTips: string[],
    extras: Extras<K> = {},
  ): ItemFor<K> {
    const { presets, ...metadata } = extras
    return {
      id,
      name,
      englishName,
      pinyin,
      subject,
      category,
      plotKind,
      frequency,
      params,
      summary,
      keyProperties,
      examTips,
      formulaLatex: variants[0].formulaLatex,
      secondaryFormulasLatex: variants.slice(1).map((v) => v.formulaLatex),
      tags: [category, ...variants.map((v) => v.label)],
      aliases: [],
      ...metadata,
      config: { variants, presets },
    }
  }
}

import { useCallback, useState } from 'react'
import { visibleSamplingDomain, type CurveDomain } from '../engine/curveDomain'
import type { Range } from '../types'

export interface PlotWindow {
  visibleX: Range
  yBounds: Range
  extendParameterDomain?: boolean
  width: number
  gesture: boolean
}

export function useViewportSampling(plotKey: string, initial: Range, limits?: CurveDomain, parametric = false) {
  type Sample = { key: string; domain: Range; window?: PlotWindow }
  const [sample, setSample] = useState<Sample>({ key: plotKey, domain: initial })
  if (sample.key !== plotKey) setSample({ key: plotKey, domain: initial })

  const update = useCallback((window: PlotWindow | null) => {
    setSample(previous => {
      if (!window) return { key: plotKey, domain: initial }
      const domain = parametric ? initial
        : visibleSamplingDomain(window.visibleX, previous.domain, limits) ?? previous.domain
      return { key: plotKey, domain, window }
    })
  }, [initial, limits, parametric, plotKey])
  return {
    sampledDomain: sample.domain,
    sampleWindow: sample.window,
    onVisibleXRangeChange: limits || parametric ? update : undefined,
  }
}

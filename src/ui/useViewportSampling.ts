import { useCallback, useState } from 'react'
import { visibleSamplingDomain } from '../engine/curveDomain'
import type { Range } from '../types'

export function useViewportSampling(plotKey: string, initial: Range, samplingMin?: number) {
  const [sample, setSample] = useState<{ key: string; domain: Range | null }>({ key: plotKey, domain: null })
  if (sample.key !== plotKey) setSample({ key: plotKey, domain: null })
  const sampledDomain = sample.key === plotKey && sample.domain ? sample.domain : initial

  const onVisibleXRangeChange = useCallback((visible: Range | null) => {
    setSample(previous => {
      if (!visible) return previous.domain ? { key: plotKey, domain: null } : previous
      const domain = visibleSamplingDomain(visible, previous.domain ?? initial, samplingMin)
      return domain ? { key: plotKey, domain } : previous
    })
  }, [plotKey, initial, samplingMin])
  return { sampledDomain, onVisibleXRangeChange: samplingMin === undefined ? undefined : onVisibleXRangeChange }
}

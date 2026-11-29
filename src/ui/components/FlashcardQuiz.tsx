import { useEffect, useMemo, useState } from 'react'
import { Shuffle } from 'lucide-react'
import type { CatalogItem, SubjectId } from '../../types'
import { defaultParameters, evaluateItem } from '../../engine'
import { SUBJECT_SHORT } from '../visualizers/plotHelpers'
import { KatexFormula } from './KatexFormula'
import { RangeControl } from './RangeControl'
import { StageViewport } from './StageViewport'
import type { SwitchSubview } from '../useNavigationMotion'

const STORAGE = 'kaoyan-studio-flashcards-v1'
type Mastery = 'mastered' | 'review'
type Scope = 'all' | 'favorites' | 'subject' | 'review'
type QuizMode = 'graph' | 'formula'
type Theme = 'dark' | 'light'

function loadProgress(): Record<string, Mastery> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? '{}')
    if (saved && typeof saved === 'object') {
      return Object.fromEntries(Object.entries(saved)
        .filter(([, status]) => status === 'mastered' || status === 'review'))
    }
  } catch {}
  return {}
}

type QuizMotion = { rapidNav: boolean; onSubViewSwitch: SwitchSubview }

function QuizPlot({ item, theme, ...motion }: { item: CatalogItem; theme: Theme } & QuizMotion) {
  const [params, setParams] = useState(() => defaultParameters(item))
  const [parameter, setParameter] = useState(item.params[0]?.key ?? '')
  const param = item.params.find(p => p.key === parameter)
  const view = useMemo(() => evaluateItem(item, params, { samples: 121 }), [item, params])
  const change = (key: string, value: number) => setParams(prev => ({ ...prev, [key]: value }))
  return (
    <>
      <div className="quiz-plot">
        <StageViewport quiz {...motion} item={item} variantIndex={0} view={view} params={params} theme={theme} onParamChange={change} />
      </div>
      {param && (
        <div className="quiz-parameter">
          <select aria-label="图形参数" value={parameter} onChange={e => setParameter(e.target.value)}>
            {item.params.map(p => <option key={p.key} value={p.key}>{p.symbol}</option>)}
          </select>
          <RangeControl label={param.symbol} min={param.min} max={param.max} step={param.step}
            value={params[param.key]} onChange={value => change(param.key, value)} />
          <output>{params[param.key]}</output>
        </div>
      )}
    </>
  )
}

interface FlashcardQuizProps extends QuizMotion {
  catalog: readonly CatalogItem[]
  favorites: ReadonlySet<string>
  subject: SubjectId
  theme: Theme
}

export function FlashcardQuiz({ catalog, favorites, subject, theme, rapidNav, onSubViewSwitch }: FlashcardQuizProps) {
  const [progress, setProgress] = useState(loadProgress)
  const [scope, setScope] = useState<Scope>('all')
  const [mode, setMode] = useState<QuizMode>('graph')
  const [order, setOrder] = useState(() => [...catalog])
  const [currentId, setCurrentId] = useState('')
  const [revealedId, setRevealedId] = useState('')
  const deck = order.filter(item => {
    if (scope === 'favorites') return favorites.has(item.id)
    if (scope === 'subject') return item.subject === subject
    if (scope === 'review') return progress[item.id] === 'review'
    return true
  })
  const index = deck.findIndex(item => item.id === currentId)
  const item = deck[Math.max(0, index)]
  const revealed = item?.id === revealedId
  const mastered = catalog.filter(item => progress[item.id] === 'mastered').length

  useEffect(() => {
    try { localStorage.setItem(STORAGE, JSON.stringify(progress)) } catch {}
  }, [progress])

  function goTo(id: string) {
    const change = () => { setCurrentId(id); setRevealedId('') }
    if (id !== item?.id) onSubViewSwitch(1, change)
    else change()
  }
  function shuffle() {
    const next = [...deck]
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[next[i], next[j]] = [next[j], next[i]]
    }
    if (next.length > 1 && next[0].id === item?.id) next.push(next.shift()!)
    const shuffledIds = new Set(next.map(entry => entry.id))
    setOrder([...next, ...order.filter(entry => !shuffledIds.has(entry.id))])
    goTo(next[0]?.id ?? '')
  }
  function mark(status: Mastery) {
    if (!item) return
    setProgress(previous => ({ ...previous, [item.id]: status }))
    if (scope === 'review' && status === 'mastered') goTo(deck[(Math.max(index, 0) + 1) % deck.length].id)
  }

  return (
    <main className="study-mode quiz-mode">
      <header className="mode-intro">
        <h1>闪卡自测</h1>
        <div className="quiz-progress">
          <label htmlFor="quiz-progress">总掌握进度 <strong>{mastered} / {catalog.length}</strong></label>
          <progress id="quiz-progress" value={mastered} max={catalog.length} />
        </div>
      </header>
      <div className="quiz-settings">
        <label>复习范围
          <select value={scope} onChange={e => { setScope(e.target.value as Scope); goTo('') }}>
            <option value="all">全部</option>
            <option value="favorites">仅收藏</option>
            <option value="subject">当前学科 · {SUBJECT_SHORT[subject]}</option>
            <option value="review">仅需重练</option>
          </select>
        </label>
        <label>题型
          <select value={mode} onChange={e => { setMode(e.target.value as QuizMode); setRevealedId('') }}>
            <option value="graph">看图猜函数与性质</option>
            <option value="formula">看公式判考点</option>
          </select>
        </label>
      </div>
      {item ? (
        <article className="mode-panel quiz-card">
          <div className="quiz-card-nav">
            <span>第 {Math.max(0, index) + 1} / {deck.length} 张</span>
            <button className="chip" onClick={shuffle} disabled={deck.length < 2}><Shuffle size={14} />打乱</button>
            <button className="chip" onClick={() => goTo(deck[(Math.max(0, index) + 1) % deck.length].id)}>下一张</button>
          </div>
          <h2>{mode === 'graph' ? '从图形判断模型与性质' : '这条公式对应哪些考点？'}</h2>
          {mode === 'graph' ? <QuizPlot key={item.id} item={item} theme={theme} rapidNav={rapidNav} onSubViewSwitch={onSubViewSwitch} /> : (
            <div className="quiz-formula"><KatexFormula tex={item.formulaLatex} displayMode /></div>
          )}
          <button className="chip active quiz-reveal" type="button" aria-expanded={revealed}
            aria-controls="quiz-answer" onClick={() => setRevealedId(revealed ? '' : item.id)}>
            {revealed ? '收起解析' : '揭晓解析与考点'}
          </button>
          {revealed && (
            <section id="quiz-answer" className="quiz-answer anim-enter">
              <h2>{item.name}</h2>
              {mode === 'graph' && <div className="quiz-formula"><KatexFormula tex={item.formulaLatex} displayMode /></div>}
              {item.secondaryFormulasLatex?.map((tex, i) => <div key={i} className="quiz-formula"><KatexFormula tex={tex} displayMode /></div>)}
              <p>{item.summary}</p>
              <h3>关键性质</h3><ul>{item.keyProperties.map(property => <li key={property}>{property}</li>)}</ul>
              <h3>考点提示</h3><ul>{item.examTips.map(tip => <li key={tip}>{tip}</li>)}</ul>
              <div className="lab-options">
                <button type="button" className="chip" aria-pressed={progress[item.id] === 'mastered'} onClick={() => mark('mastered')}>已掌握</button>
                <button type="button" className="chip" aria-pressed={progress[item.id] === 'review'} onClick={() => mark('review')}>需重练</button>
              </div>
            </section>
          )}
        </article>
      ) : <p className="mode-panel mode-empty">{scope === 'review' ? '暂无需重练的闪卡' : '当前范围内暂无闪卡'}</p>}
    </main>
  )
}

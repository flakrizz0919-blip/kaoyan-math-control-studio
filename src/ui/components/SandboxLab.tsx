import { Activity, useState } from 'react'
import { BookOpen, SlidersHorizontal } from 'lucide-react'
import { useActiveIndicator } from '../useActiveIndicator'
import { ControlSandboxLab } from './sandbox/ControlSandboxLab'
import { DoubleIntegralLab } from './sandbox/DoubleIntegralLab'
import { ExplicitFunctionLab } from './sandbox/ExplicitFunctionLab'
import { SandboxInputScope } from './sandbox/MathKeypad'
import { MatrixSandboxLab } from './sandbox/MatrixSandboxLab'
import { OdeLab } from './sandbox/OdeLab'
import { ProCalculusLab } from './sandbox/ProCalculusLab'
import { SandboxTabs, type LabProps } from './sandbox/SandboxControls'

const quickTabs = [['function', '常用函数'], ['transfer', '常见传递函数'], ['matrix', '常用矩阵']] as const
const proTabs = [['calculus', '微积分 Pro'], ['double', '二重积分'], ['ode', '微分方程'], ['control', '控制系统 Pro'], ['algebra', '矩阵与行列式 Pro']] as const
type QuickTab = typeof quickTabs[number][0]
type ProTab = typeof proTabs[number][0]
type Tab = QuickTab | ProTab
const modeKey = 'math-studio-sandbox-mode'

export function SandboxLab(props: LabProps) {
  const [mode, setMode] = useState<'quick' | 'pro'>(() => {
    try { return localStorage.getItem(modeKey) === 'pro' ? 'pro' : 'quick' } catch { return 'quick' }
  })
  const pro = mode === 'pro'
  const [quickTab, setQuickTab] = useState<QuickTab>('function')
  const [proTab, setProTab] = useState<ProTab>('calculus')
  const active = pro ? proTab : quickTab
  const [visited, setVisited] = useState<Tab[]>([active])
  if (!visited.includes(active)) setVisited([...visited, active])
  const indicator = useActiveIndicator<HTMLDivElement>(mode)
  const labs = {
    function: <ExplicitFunctionLab {...props} pro={false} />, transfer: <ControlSandboxLab {...props} pro={false} />,
    matrix: <MatrixSandboxLab {...props} pro={false} />, calculus: <ProCalculusLab {...props} />,
    double: <DoubleIntegralLab {...props} />, ode: <OdeLab {...props} />,
    control: <ControlSandboxLab {...props} pro />, algebra: <MatrixSandboxLab {...props} pro />,
  }
  return <SandboxInputScope>
    <header className="sandbox-header">
      <div className="sandbox-heading">
        <div><h1>自由沙盒</h1><p>{pro ? '探索积分区域、动力系统与矩阵结构。' : '绘制函数，查看系统响应，计算常用矩阵。'}</p></div>
        <div className="sandbox-switch workspace-switch" ref={indicator} role="group" aria-label="沙盒模式">
          {(['quick', 'pro'] as const).map(id => <button type="button" className="workspace-pill" key={id}
            aria-pressed={id === mode} onClick={() => {
              if (id !== mode) props.onSubViewSwitch(id === 'pro' ? 1 : -1, () => {
                setMode(id)
                try { localStorage.setItem(modeKey, id) } catch { /* The session still remembers this choice. */ }
              })
            }}>{id === 'quick' ? <BookOpen size={15} /> : <SlidersHorizontal size={15} />}
            {id === 'quick' ? '快速模式' : 'Pro 模式'}</button>)}
        </div>
      </div>
      {pro ? <SandboxTabs options={proTabs} value={proTab} onChange={setProTab} onSubViewSwitch={props.onSubViewSwitch} label="专业实验" />
        : <SandboxTabs options={quickTabs} value={quickTab} onChange={setQuickTab} onSubViewSwitch={props.onSubViewSwitch} label="常用实验" />}
    </header>
    <div className="sandbox-content">{visited.map(id =>
      <Activity key={id} mode={id === active ? 'visible' : 'hidden'}>{labs[id]}</Activity>)}</div>
  </SandboxInputScope>
}

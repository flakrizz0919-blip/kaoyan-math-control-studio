import type { SubjectId } from '../types'

export interface StudyReference {
  title: string
  url: string
  coverage: string
}
export const referencesBySubject: Record<SubjectId, StudyReference[]> = {
  'math2-calculus': [
    {
      title: 'OpenStax · Calculus II, Parametric Equations and Polar Coordinates',
      url: 'https://openstax.org/books/calculus-volume-2/pages/7-key-concepts',
      coverage: '参数曲线与极坐标曲线的弧长、面积和旋转曲面',
    },
    { title: 'NIST DLMF `4.19', url: 'https://dlmf.nist.gov/4.19', coverage: '三角函数麦克劳林展开与收敛域' },
    {
      title: 'OpenStax · Calculus III, Quadric Surfaces',
      url: 'https://openstax.org/books/calculus-volume-3/pages/2-6-quadric-surfaces',
      coverage: '二次曲面的分类与截线',
    },
  ],
  'math2-linalg': [
    {
      title: 'MIT 18.06SC · Linear Algebra',
      url: 'https://ocw.mit.edu/courses/18-06sc-linear-algebra-fall-2011/pages/positive-definite-matrices-and-applications/',
      coverage: '正定性、相似变换、线性变换与若尔当型',
    },
    {
      title: 'Wolfram MathWorld · Vandermonde Determinant',
      url: 'https://mathworld.wolfram.com/VandermondeDeterminant.html',
      coverage: '范德蒙德行列式差积',
    },
    {
      title: 'Wolfram MathWorld · Continuant',
      url: 'https://mathworld.wolfram.com/Continuant.html',
      coverage: '三对角行列式及其递推初值',
    },
  ],
  'auto-control': [
    {
      title: 'Michigan CTMS · Root Locus Controller Design',
      url: 'https://ctms.engin.umich.edu/CTMS/index.php?example=Introduction&section=ControlRootLocus',
      coverage: '闭环极点、暂态性能与根轨迹设计',
    },
    {
      title: 'James K. Roberge · Stability Based on Frequency Response',
      url: 'https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Operational_Amplifiers%3A_Theory_and_Practice_(Roberge)/04%3A_Stability/4.04%3A_STABILITY_BASED_ON_FREQUENCY_RESPONSE',
      coverage: '频率响应中的增益裕度、相位裕度和奈奎斯特围线',
    },
    {
      title: 'James K. Roberge · Describing Function',
      url: 'https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Operational_Amplifiers%3A_Theory_and_Practice_(Roberge)/06%3A_Non-Linear_Systems/6.03%3A_Describing_Function',
      coverage: '非线性特性的基波近似',
    },
    {
      title: 'UC Berkeley EE128 · Discrete Time State Space Approach',
      url: 'https://www-inst.cs.berkeley.edu/~ee128/sp15/resources/lec24-dtcontrol.pdf',
      coverage: '零阶保持输入与采样状态空间模型',
    },
    {
      title: 'Bhattacharyya, Chapellat & Keel · Robust Control, §1.4',
      url: 'https://people.engr.tamu.edu/spb/books/robustcontrol/robustcontrol.pdf',
      coverage: 'Schur 降阶与朱利表的关系',
    },
  ],
  'linear-control': [
    {
      title: 'Michigan CTMS · State-Space Methods for Controller Design',
      url: 'https://ctms.engin.umich.edu/CTMS/index.php?example=Introduction&section=ControlStateSpace',
      coverage: '状态反馈、能控能观性与观测器设计',
    },
    {
      title: 'MIT · Control of Linear Systems',
      url: 'https://web.mit.edu/6.976/www/handout/feedback_control.pdf',
      coverage: '状态空间、可稳定性与反馈',
    },
    {
      title: 'MIT · Underactuated Robotics, Lyapunov Analysis',
      url: 'https://underactuated.mit.edu/lyapunov.html',
      coverage: '连续时间李雅普诺夫方程与正定性',
    },
  ],
}

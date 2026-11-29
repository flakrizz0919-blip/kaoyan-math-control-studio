# 四科实验目录与资料索引

共 105 个实验，155 个可选计算变体。每次运行 `npm.cmd run catalog:inventory` 都会从实际数据重新生成本清单。

同一实验中的滑块、矩阵预设和输入信号各视图共用一个 ID。复习优先级由本项目按题型编排，具体院校的专业课范围以该校大纲为准。

## 考研数学二 · 高等数学

42 个实验，77 个计算变体。

| ID | 实验 | 计算变体 | 可调参数 | 矩阵或系统预设 | 复习优先级 |
| --- | --- | --- | --- | --- | --- |
| `power` | 幂函数 | 实指数幂、有理指数与奇次根式 | α、m、n | 倒数、平方根、抛物线 | 高频 |
| `exponential` | 指数函数 | 指数、自然指数 | a | — | 高频 |
| `logarithm` | 对数函数 | 对数、自然对数 | a | — | 高频 |
| `trigonometric` | 三角函数族 | 正弦、余弦、正切、余切、正割、余割 | a、k | — | 高频 |
| `inverse-trig` | 反三角函数族 | 反正弦、反余弦、反正切、反余切 | a | — | 高频 |
| `hyperbolic` | 双曲函数族 | 双曲正弦、双曲余弦、双曲正切 | a | — | 基础 |
| `inverse-hyperbolic` | 反双曲函数族 | 反双曲正弦、反双曲余弦、反双曲正切 | a | — | 拓展 |
| `absolute` | 绝对值函数 | 平移尖点 | h | — | 高频 |
| `sign` | 符号函数 | 符号 | h | — | 高频 |
| `floor-fraction` | 取整与小数部分 | 向下取整、小数部分 | h | — | 高频 |
| `gaussian` | 高斯钟形曲线 | 高斯核 | a | — | 基础 |
| `oscillatory` | 振荡间断与可导反例 | 振荡包络 | p | — | 高频 |
| `rational-examples` | 狄利克雷与黎曼函数 | 狄利克雷函数、黎曼函数 | q | — | 拓展 |
| `variable-integral` | 变上限积分函数 | 高斯原函数、正弦积分 | a | — | 高频 |
| `cycloid` | 摆线 | 滚圆轨迹 | a | — | 高频 |
| `astroid` | 星形线 | 四尖点 | a | — | 高频 |
| `cardioid` | 心形线 | 心形线 | a | — | 高频 |
| `lemniscate` | 伯努利双纽线 | 双叶 | a | — | 高频 |
| `rose` | 玫瑰线 | 花瓣 | a、n | — | 基础 |
| `archimedean` | 阿基米德螺线 | 等距螺线 | a | — | 基础 |
| `log-spiral` | 对数螺线 | 等角螺线 | a、b | — | 拓展 |
| `catenary` | 悬链线 | 悬链线 | a | — | 基础 |
| `folium` | 笛卡尔叶形线 | 叶形线 | a | — | 基础 |
| `tractrix` | 曳物线 | 等切线段 | a | — | 拓展 |
| `conics` | 圆锥曲线与离心率 | 焦点极坐标 | a、e | 圆、椭圆、抛物线、双曲线 | 高频 |
| `taylor` | 麦克劳林与泰勒多项式 | 正弦展开、余弦展开、指数展开、对数展开、反正切展开、正切展开、广义二项式 | n、c、α | — | 高频 |
| `important-limits` | 两个重要极限 | 正弦比、欧拉极限 | 固定模型 | — | 高频 |
| `equivalents` | 等价无穷小 | 对数一阶、余弦二阶 | 固定模型 | — | 高频 |
| `ode-first` | 一阶线性与可分离方程 | 一阶线性、可分离变量 | a、C | — | 高频 |
| `ode-second` | 二阶常系数齐次方程 | 阻尼振动 | ζ、ωₙ、C、v | — | 高频 |
| `ode-euler` | 欧拉方程 | 重根欧拉方程 | C、v | — | 基础 |
| `improper-p` | 反常积分 p 判别 | 零端奇点、无穷上限 | p | — | 高频 |
| `paraboloid` | 旋转抛物面 | 旋转抛物面 | a | — | 高频 |
| `saddle` | 双曲抛物面 | 马鞍面 | a | — | 高频 |
| `cone` | 圆锥面 | 上半锥 | a | — | 高频 |
| `ellipsoid` | 椭球面 | 椭球 | a、b、c | — | 高频 |
| `other-quadrics` | 单双叶双曲面与柱面 | 单叶双曲面、双叶双曲面、圆柱面 | a | — | 基础 |
| `path-limits` | 二元极限路径反例 | 直线路径、抛物线路径 | m | — | 高频 |
| `lagrange` | 条件极值与拉格朗日乘数 | 圆周约束 | a | — | 高频 |
| `power-exp` | 幂指函数与极值比较 | x^x 族、x^{1/x} 族 | a | — | 高频 |
| `discontinuity-exp` | 典型间断点与零点平坦函数 | 跳跃间断点、单侧无穷间断、零点无穷平坦 | a | — | 高频 |
| `hook-asymptote` | 对勾函数与渐近线拐点典型 | 对勾函数与斜渐近线、三拐点有理函数 | a | — | 高频 |

### 资料依据

- 参数曲线与极坐标曲线的弧长、面积和旋转曲面。[OpenStax · Calculus II, Parametric Equations and Polar Coordinates](<https://openstax.org/books/calculus-volume-2/pages/7-key-concepts>)
- 三角函数麦克劳林展开与收敛域。[NIST DLMF `4.19](<https://dlmf.nist.gov/4.19>)
- 二次曲面的分类与截线。[OpenStax · Calculus III, Quadric Surfaces](<https://openstax.org/books/calculus-volume-3/pages/2-6-quadric-surfaces>)

## 考研数学二 · 线性代数

22 个实验，25 个计算变体。

| ID | 实验 | 计算变体 | 可调参数 | 矩阵或系统预设 | 复习优先级 |
| --- | --- | --- | --- | --- | --- |
| `det-cofactor` | 余子式与按行展开 | 拉普拉斯展开 | n、a、b、c、i | — | 高频 |
| `det-constant-triangles` | 上下三角各为常数的行列式 | 对角 a、上方 b、下方 c | n、a、b、c | — | 高频 |
| `transform-2d` | 二维线性变换与初等矩阵 | 单位方格 | a₁₁、a₁₂、a₂₁、a₂₂ | 单位矩阵、零矩阵、旋转 90°、非等比缩放、水平剪切、垂直剪切、关于 y=x 反射、投影到 y=x、初等倍乘、初等倍加、初等对换、秩一降维 | 高频 |
| `transform-3d` | 三维线性变换与体积 | 单位立方体 | a11、a12、a13、a21、a22、a23、a31、a32、a33 | 绕 z 轴旋转、投影到 xy 平面 | 基础 |
| `det-triangular` | 三角与副对角线行列式 | 上三角、下三角、副对角三角型 | n、a、b | — | 高频 |
| `det-vandermonde` | 范德蒙德行列式 | 等距节点 | n、a、b | — | 高频 |
| `det-arrowhead` | 爪型与箭形行列式 | 箭形 | n、a、b、c | — | 高频 |
| `det-tridiagonal` | 三对角递推行列式 | 常系数三对角 | n、a、b、c | — | 高频 |
| `det-equal-sums` | 行和相等与全一加对角型 | 全一矩阵 J | n、a、b | — | 高频 |
| `det-circulant` | 循环与对称循环行列式 | 循环移位 | n、a、b、c | 对称循环 | 基础 |
| `det-block` | 分块拉普拉斯行列式 | 上三角块、副对角块 | n、a、b、c | — | 高频 |
| `det-rank-one` | 加边法与秩一扰动 | 秩一更新 | n、a、b、c | — | 高频 |
| `det-identities` | 矩阵运算行列式性质 | 乘积与伴随 | n、a、b、c | — | 高频 |
| `gram-schmidt` | 施密特正交化 | 标准正交基 | n、b | — | 基础 |
| `eigenvectors` | 特征值与特征向量 | 复特征对 | a₁₁、a₁₂、a₂₁、a₂₂ | 实异根、若尔当块、复根旋转、实对称、数量矩阵 | 高频 |
| `similar-diagonal` | 相似对角化与若尔当剪切 | 换基 | a₁₁、a₁₂、a₂₁、a₂₂ | 实异根、若尔当块、复根旋转、实对称、数量矩阵 | 高频 |
| `orthogonal-diagonal` | 实对称矩阵正交对角化 | 主轴基 | a₁₁、a₁₂、a₂₂ | — | 高频 |
| `quadratic-form` | 二次型、主轴与惯性指数 | 等值线与曲面 | a₁₁、a₁₂、a₂₂ | 正定、半正定、负定、不定 | 高频 |
| `linear-system` | 非齐次方程组与秩的几何 | 解集 | a₁₁、a₁₂、a₂₁、a₂₂、b₁、b₂ | 唯一解、无穷多解、无解 | 高频 |
| `nullspace` | 齐次方程组与基础解系 | 零空间 | a₁₁、a₁₂、a₂₁、a₂₂ | 一维零空间、整个平面 | 高频 |
| `det-skew-symmetric` | 反对称（斜对称）行列式 | 全上三角常值反对称 | n、a | — | 高频 |
| `det-schur-complement` | 分块矩阵舒尔补行列式 | 一般分块降阶 | n、a、b、c | — | 高频 |

### 资料依据

- 正定性、相似变换、线性变换与若尔当型。[MIT 18.06SC · Linear Algebra](<https://ocw.mit.edu/courses/18-06sc-linear-algebra-fall-2011/pages/positive-definite-matrices-and-applications/>)
- 范德蒙德行列式差积。[Wolfram MathWorld · Vandermonde Determinant](<https://mathworld.wolfram.com/VandermondeDeterminant.html>)
- 三对角行列式及其递推初值。[Wolfram MathWorld · Continuant](<https://mathworld.wolfram.com/Continuant.html>)

## 考研自动控制原理 · 经典控制

28 个实验，36 个计算变体。

| ID | 实验 | 计算变体 | 可调参数 | 矩阵或系统预设 | 复习优先级 |
| --- | --- | --- | --- | --- | --- |
| `test-signals` | 典型试验信号 | 典型试验信号 | A、ω | — | 高频 |
| `link-gain` | 比例环节 | 比例环节 | K | — | 高频 |
| `link-integrator` | 积分环节 | 积分环节 | K | — | 高频 |
| `link-differentiator` | 理想微分环节 | 理想微分环节 | K_d | — | 高频 |
| `link-inertia` | 惯性环节 | 惯性环节 | K、T | — | 高频 |
| `link-first-diff` | 一阶微分环节 | 一阶微分环节 | T | — | 高频 |
| `link-oscillator` | 二阶振荡环节 | 二阶振荡环节 | K、ζ、ωₙ | — | 高频 |
| `link-second-diff` | 二阶微分环节 | 二阶微分环节 | ζ、ωₙ | — | 高频 |
| `link-delay` | 纯延迟环节 | 纯延迟环节 | τ | — | 高频 |
| `link-nonminimum` | 非最小相位全通环节 | 非最小相位全通环节 | T | — | 高频 |
| `transient-first` | 一阶系统时域指标 | 一阶系统时域指标 | K、T | — | 高频 |
| `transient-second` | 二阶系统时域性能指标 | 二阶系统时域性能指标 | ζ、ωₙ | 欠阻尼、临界阻尼、过阻尼 | 高频 |
| `added-zero` | 附加闭环零点 | 左半平面零点、右半平面零点与反向起步 | ζ、ωₙ、p | — | 高频 |
| `added-pole` | 附加非主导极点 | 附加非主导极点 | ζ、ωₙ、p | — | 高频 |
| `root-locus` | 负反馈根轨迹 | 二极点、三极点、二极点一零点圆弧、三极点一零点 | K | — | 高频 |
| `positive-locus` | 零度广义参数根轨迹 | 零度根轨迹 | K | — | 基础 |
| `bode-margins` | 伯德图与稳定裕度 | 伯德图与稳定裕度 | K | 临界增益 | 高频 |
| `nyquist` | 奈奎斯特稳定判据 | 奈奎斯特稳定判据 | K | 临界增益 | 高频 |
| `lead-comp` | 超前校正 | 超前校正 | α、T | — | 高频 |
| `lag-comp` | 滞后校正 | 滞后校正 | β、T | — | 高频 |
| `lead-lag-comp` | 滞后超前校正 | 滞后超前校正 | α、β、T、T₂ | — | 高频 |
| `pid` | PID 控制器调参 | PID 控制器调参 | Kₚ、Kᵢ、K_d | — | 高频 |
| `describing-functions` | 典型非线性与描述函数 | 饱和、死区、理想继电、滞环继电、间隙 | A、d、k | — | 基础 |
| `routh` | 劳斯稳定判据 | 劳斯稳定判据 | K | 辅助多项式 | 高频 |
| `steady-error` | 系统型别与静态误差 | 系统型别与静态误差 | K、ν、T_z | — | 高频 |
| `discrete-sz-map` | s → z 平面映射与单位圆稳定域 | 连续与离散平面 | T、ζ、ωₙ、σ | — | 高频 |
| `discrete-zoh` | 零阶保持器与离散阶跃响应 | 开环与闭环阶跃 | T、ζ、ωₙ、K | 快速采样、慢采样失稳 | 高频 |
| `discrete-jury` | 朱利（Jury）稳定性判据实验室 | 三阶特征多项式 | a₂、a₁、a₀ | 严格稳定、单位圆上、圆外根 | 高频 |

### 资料依据

- 闭环极点、暂态性能与根轨迹设计。[Michigan CTMS · Root Locus Controller Design](<https://ctms.engin.umich.edu/CTMS/index.php?example=Introduction&section=ControlRootLocus>)
- 频率响应中的增益裕度、相位裕度和奈奎斯特围线。[James K. Roberge · Stability Based on Frequency Response](<https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Operational_Amplifiers%3A_Theory_and_Practice_(Roberge)/04%3A_Stability/4.04%3A_STABILITY_BASED_ON_FREQUENCY_RESPONSE>)
- 非线性特性的基波近似。[James K. Roberge · Describing Function](<https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Operational_Amplifiers%3A_Theory_and_Practice_(Roberge)/06%3A_Non-Linear_Systems/6.03%3A_Describing_Function>)
- 零阶保持输入与采样状态空间模型。[UC Berkeley EE128 · Discrete Time State Space Approach](<https://www-inst.cs.berkeley.edu/~ee128/sp15/resources/lec24-dtcontrol.pdf>)
- Schur 降阶与朱利表的关系。[Bhattacharyya, Chapellat & Keel · Robust Control, §1.4](<https://people.engr.tamu.edu/spb/books/robustcontrol/robustcontrol.pdf>)

## 考研线性控制系统 · 现代控制

13 个实验，17 个计算变体。

| ID | 实验 | 计算变体 | 可调参数 | 矩阵或系统预设 | 复习优先级 |
| --- | --- | --- | --- | --- | --- |
| `phase-general` | 二维相轨线与奇点分类 | 二维相轨线与奇点分类 | a₁₁、a₁₂、a₂₁、a₂₂、x₁(0)、x₂(0) | 稳定节点、不稳定节点、鞍点、稳定焦点、不稳定焦点、中心、退化节点、星形节点、平衡直线 | 高频 |
| `phase-focus` | 共轭复根焦点与中心 | 共轭复根焦点与中心 | σ、ω、x₁(0)、x₂(0) | 中心、不稳定焦点 | 高频 |
| `phase-jordan` | 重根节点与若尔当剪切 | 重根节点与若尔当剪切 | λ₁、h、x₁(0)、x₂(0) | — | 高频 |
| `transition-real` | 实特征根状态转移矩阵 | 实特征根状态转移矩阵 | λ₁、λ₂、h | — | 高频 |
| `transition-jordan` | 若尔当块状态转移矩阵 | 若尔当块状态转移矩阵 | λ₁、h | — | 高频 |
| `transition-complex` | 共轭复根状态转移矩阵 | 共轭复根状态转移矩阵 | σ、ω | — | 高频 |
| `controllability-rank` | 能控性矩阵秩判据 | 能控性矩阵秩判据 | a₁₁、a₁₂、a₂₁、a₂₂、b₁、b₂、c₁、c₂ | 能控能观、不能控、不能观、既不能控又不能观、重根对角型 | 高频 |
| `observability-rank` | 能观性矩阵秩判据 | 能观性矩阵秩判据 | a₁₁、a₁₂、a₂₁、a₂₂、b₁、b₂、c₁、c₂ | 能控能观、不能控、不能观、既不能控又不能观、重根对角型 | 高频 |
| `pbh-test` | PBH 逐模态判定 | PBH 逐模态判定 | a₁₁、a₁₂、a₂₁、a₂₂、b₁、b₂、c₁、c₂ | 能控能观、不能控、不能观、既不能控又不能观、重根对角型 | 高频 |
| `pole-placement` | 状态反馈极点配置 | 按实极点、按阻尼和频率 | a₁₁、a₁₂、a₂₁、a₂₂、b₁、b₂、c₁、c₂、p₁、p₂、ζ、ωₙ、x₁(0)、x₂(0) | — | 高频 |
| `luenberger` | 全维龙伯格状态观测器 | 全维龙伯格状态观测器 | a₁₁、a₁₂、a₂₁、a₂₂、b₁、b₂、c₁、c₂、p₁、p₂、x₁(0)、x₂(0)、x̂₁(0)、x̂₂(0) | — | 高频 |
| `lyapunov-energy` | 李雅普诺夫能量与稳定性 | 李雅普诺夫能量与稳定性 | a₁₁、a₁₂、a₂₁、a₂₂、q₁、q₂、x₁(0)、x₂(0) | 渐近稳定、鞍点、中心 | 高频 |
| `canonical-forms` | 状态空间四种标准型 | 能控标准型、能观标准型、对角标准型、若尔当标准型 | p₁、p₂、c₁、c₀ | 异根、重根 | 高频 |

### 资料依据

- 状态反馈、能控能观性与观测器设计。[Michigan CTMS · State-Space Methods for Controller Design](<https://ctms.engin.umich.edu/CTMS/index.php?example=Introduction&section=ControlStateSpace>)
- 状态空间、可稳定性与反馈。[MIT · Control of Linear Systems](<https://web.mit.edu/6.976/www/handout/feedback_control.pdf>)
- 连续时间李雅普诺夫方程与正定性。[MIT · Underactuated Robotics, Lyapunov Analysis](<https://underactuated.mit.edu/lyapunov.html>)

# 考研数二自控互动图谱

本项目由 [flakrizz0919-blip](https://github.com/flakrizz0919-blip) 和 [dofening](https://github.com/dofening) 共同完成。

- **在线体验（网页版 / 手机浏览器即开即用）**：https://flakrizz0919-blip.github.io/kaoyan-math-control-studio/
- **安装包下载（Windows 单文件 EXE & Android APK）**：https://github.com/flakrizz0919-blip/kaoyan-math-control-studio/releases/latest

React 19、Vite 与严格 TypeScript 驱动一个可离线分发的学科实验库。四科的 105 个条目包括 s → z 映射、零阶保持和朱利稳定判据实验。条目、变体、参数、预设和教学资料见[完整目录](./CATALOG.md)。

- 「自由沙盒」默认打开快速模式，可输入函数式、传递函数和 2–4 阶矩阵。切换到 Pro 模式可绘制分段、参数、极坐标和隐式曲线，计算二重积分并查看积分区域，一阶和二阶微分方程可查看解曲线与方向场或相轨迹。控制系统支持根轨迹及自定义状态空间，矩阵分析支持至 6 阶和二次型惯性指数。模式选择保存在本机。
- 「闪卡自测」支持看图或看公式答题。可使用收藏、当前学科或重练范围，并在本机保存掌握进度。

## 本地运行

在 Windows PowerShell 中使用 `npm.cmd` 和 `npx.cmd`。锁文件记录了已验证的依赖版本。

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Gemini 接口

`src/App.tsx` 管理目录、自由沙盒和闪卡三种工作区。组件、KaTeX 排版、Canvas/SVG 与动画位于 `src/ui/`。引擎计算使用显式参数，把动画时刻换算为参数即可重算同一模型。

```ts
import { catalog, catalogById } from './data'
import { createSearchIndex, defaultParameters, evaluateItem } from './engine'

const item = catalogById.get('det-vandermonde')!
const parameters = defaultParameters(item)
const view = evaluateItem(item, { ...parameters, n: 4, a: 0, b: 1 })
if (view.kind === 'determinant') {
  // entries is the 4 × 4 matrix. exactInteger is "12".
  console.log(view.entries, view.analytical, view.numerical, view.exactInteger)
}

const search = createSearchIndex(catalog)
const { items, facets } = search({
  query: 'fmd',
  filters: { subject: 'math2-linalg', plotKind: 'determinant' },
})
```

- `CatalogItem.plotKind` 决定可选模型的类型。`config.variants` 给出标签、模型键、公式和参数区间。`config.presets` 保存带名称的参数组合。`formulaLatex` 和变体公式可直接交给 KaTeX。
- `evaluateItem(item, overrides, { variant, preset, samples, gridSize, domain })` 返回 `ComputedView` 判别联合。`variant` 从 0 开始。参数按默认值、预设、显式覆盖的次序合成，再按滑块步长量化。`domain` 控制曲线自变量与显式曲面的平面范围。控制系统的自定义时间窗和频带通过低层 API 设置。
- `Series.segments` 中每条折线须独立绘制。参数曲线保留 `t`，极坐标采样另外保留 `theta` 与有符号极径 `r`。`style: 'points'` 用于离散样点。曲面网格中的 `null` 表示域外点。`Distribution` 给出冲激的时刻、权重与导数阶数，纯延迟会同步移动事件和常规响应。
- 当 `kind === 'control'` 时，阶跃、冲激、Bode、Nyquist 和零极点对应同一个传递函数。自定义对象可直接调用 `transferViews(tf, end, samples)`。校正实验另有 `comparison`、`closedStep` 和 `baselineClosedStep`。`dampingSweep` 返回二阶系统扫阻尼比时的极点。
- 搜索涵盖中英文、全拼、首字母、别名、变体、公式、性质与考点。同一筛选项内多选取并集，不同筛选项取交集。各项计数保留查询与其他筛选条件，忽略该项自身的选择。`facets.favoritesOnly.true` 是勾选收藏后能命中的数量。
- `src/engine/mathEval.ts` 提供采样、等值线和三维投影。`src/engine/linearAlgebra.ts` 导出矩阵运算、求解器与行列式实验。`src/engine/controlEngine.ts` 导出多项式、频域、时域、根轨迹和状态空间 API。所有传递函数系数按降幂排列。SISO 的 `B` 为列向量、`C` 为行向量，接口中均存为一维数组。

## 数值与教学约定

- 实数矩阵使用带选主元的消元。整数行列式另用 BigInt Bareiss 消元，`exactInteger` 可安全序列化。秩判定使用尺度相关容差。不可逆矩阵、不能配置的增益和缺少的指标返回 `null`。零个、一族和唯一线性解分别携带增广秩、基础解系与适用的特解。
- 二阶指标以单位阶跃、单位静态增益计算。`riseTime` 是欠阻尼首次达到 100% 的时间，`rise10to90` 给出 10% 至 90% 时间。`settling2`、`settling5` 是最后越出相应误差带后回到带内的时刻。PID 超调由所选时间窗内的阶跃样本估计，稳定闭环的静差由直流增益计算。
- Bode 横轴为 rad/s，幅值为 dB，相位为连续展开的度数。`stabilityMargins` 在指定频带寻找穿越，返回全部交点及离临界值最近的裕度。缺少穿越时相应结果为 `null`。根轨迹渐近线角度用度，平面旋转和曲面投影角用弧度。
- Nyquist 沿虚轴从负频向正频行进，外半圆在右半平面顺时针闭合。像曲线逆时针绕 −1 为正，`winding = 2N`，`Z = P − winding`。开环虚轴极点用右侧小弧绕开。穿过 −1 时返回临界状态。数值围线范围应覆盖待判定极点。
- 狄利克雷与黎曼函数使用有理及无理两类有限样点。反三角函数采用主值，其中 arccot 取 (0,π)。二阶实对角实现的可用性取决于重根结构。保留重极点的例子可切换到若尔当型。

## Windows

```powershell
npm.cmd run win:prepare
npm.cmd run win:start
& '.\release\win\Start-MathControlStudio.bat' -SmokeTest
npm.cmd run win:pack
npm.cmd run win:portable
```

`release/win/` 可整体复制到另一台 Windows 机器。双击 `Start-MathControlStudio.bat` 会用目录内的 Node 在本机回环地址分配临时端口并打开 Edge 应用窗口。关闭该窗口会结束本次服务，缺少 Edge 时使用默认浏览器并以 Ctrl+C 结束服务。`-SmokeTest` 检查实际 HTTP 资源并用无头 Edge 渲染 React 页面。

Electron 在打包时按锁定的运行时版本下载。`win:pack` 生成目录版，`win:portable` 生成单文件 EXE，默认使用覆盖式标题栏。`--native-titlebar` 启用系统标题栏，F11 切换全屏，Ctrl 与加减键缩放，Ctrl+0 复位。`--smoke-test` 在隐藏窗口中检查 `file://` 页面后退出。Windows 分发产物为本地未签名构建。

## Android 和 Web

```powershell
npm.cmd run android:sync
npx.cmd cap sync android
npm.cmd run android:apk
```

应用 ID 为 `com.kaoyan.mathcontrol`。Capacitor 7 使用 SDK 35 和 JDK 21。APK 脚本优先使用项目内 `.android-jdk/` 中的便携 JDK，也支持 `JAVA_HOME` 和 Android Studio 的 JBR。本机 SDK 地址保存在未入库的 `android/local.properties` 中。换机后在该文件设置当地 SDK 的 `sdk.dir`。调试包输出到 `android/app/build/outputs/apk/debug/app-debug.apk`。[Capacitor 7 环境说明](https://capacitorjs.com/docs/updating/7-0)

安装时始终指定设备序列号和主用户 `--user 0`，以避免在三星应用分身（User 95）中安装第二份应用。

```powershell
adb devices -l
$serial = Read-Host 'ADB serial'
adb -s $serial install -r --user 0 android\app\build\outputs\apk\debug\app-debug.apk
adb -s $serial shell dumpsys package com.kaoyan.mathcontrol | Select-String 'User (0|95):.*installed='
```

检查 User 0 为 `installed=true`。三星应用分身用户存在时，检查 User 95 为 `installed=false`。也可在同步 Web 资源后运行下面的脚本来构建、安装并检查主用户。脚本使用 `--no-daemon` 构建，结束时运行 `gradlew --stop`。

```powershell
npm.cmd run android:sync
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/android-apk.ps1 -Serial $serial
```

Vite 使用 `base: './'`。`dist/` 可以部署在静态站点的子目录，包含相对路径的 manifest 和 192、512 像素图标。Windows 与 Android 包均包含构建好的本地资源。

## 测试和目录复核

Vitest 遍历每个条目的每个计算变体，依次运行默认值、每个滑块的两个边界、全部滑块同时取边界及命名预设。测试也检查所有公式的 KaTeX 可渲染性、结构化奇异结果、解析恒等式、稳定边界与搜索分面。更新数据后运行 `npm.cmd run catalog:inventory` 刷新四科审阅清单。

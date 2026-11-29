import { writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const vite = await createServer({
  root,
  configFile: false,
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
})
try {
  const { catalog, subjectNames, referencesBySubject } = await vite.ssrLoadModule('/src/data/index.ts')
  const variants = (items) => items.reduce((n, item) => n + item.config.variants.length, 0)
  const priorities = { high: '高频', core: '基础', extended: '拓展' }
  const lines = [
    '# 四科实验目录与资料索引',
    '',
    '共 ' +
      catalog.length +
      ' 个实验，' +
      variants(catalog) +
      ' 个可选计算变体。每次运行 `npm.cmd run catalog:inventory` 都会从实际数据重新生成本清单。',
    '',
    '同一实验中的滑块、矩阵预设和输入信号各视图共用一个 ID。复习优先级由本项目按题型编排，具体院校的专业课范围以该校大纲为准。',
    '',
  ]
  for (const [id, name] of Object.entries(subjectNames)) {
    const entries = catalog.filter((i) => i.subject === id)
    lines.push(
      '## ' + name,
      '',
      entries.length + ' 个实验，' + variants(entries) + ' 个计算变体。',
      '',
      '| ID | 实验 | 计算变体 | 可调参数 | 矩阵或系统预设 | 复习优先级 |',
      '| --- | --- | --- | --- | --- | --- |',
    )
    for (const item of entries) {
      const labels = item.config.variants.map((v) => v.label).join('、')
      const presets = Object.keys(item.config.presets ?? {}).join('、')
      lines.push(
        '| `' +
          item.id +
          '` | ' +
          item.name +
          ' | ' +
          labels +
          ' | ' +
          (item.params.map((p) => p.symbol).join('、') || '固定模型') +
          ' | ' +
          (presets || '—') +
          ' | ' +
          priorities[item.frequency] +
          ' |',
      )
    }
    lines.push('', '### 资料依据', '')
    for (const ref of referencesBySubject[id])
      lines.push('- ' + ref.coverage + '。[' + ref.title + '](<' + ref.url + '>)')
    lines.push('')
  }
  await writeFile(resolve(root, 'CATALOG.md'), lines.join('\n'), 'utf8')
  console.log(catalog.length + ' catalog items, ' + variants(catalog) + ' model variants')
} finally {
  await vite.close()
}

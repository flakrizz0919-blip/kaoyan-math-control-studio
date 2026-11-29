import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32') throw new Error('Build the portable Windows runtime on Windows.')
const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'))
const release = join(root, 'release')
const out = join(release, 'win')
if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first.')
mkdirSync(release, { recursive: true })
if (realpathSync(release) !== release || (existsSync(out) && realpathSync(out) !== out))
  throw new Error('The portable output must be inside the project release directory.')
const stage = mkdtempSync(join(release, '.win-build-'))
const ready = join(stage, 'ready'),
  previous = join(stage, 'previous')
let published = false
try {
  mkdirSync(join(ready, 'runtime'), { recursive: true })
  cpSync(join(root, 'dist'), join(ready, 'dist'), { recursive: true })
  cpSync(join(root, 'desktop/win'), ready, { recursive: true })
  cpSync(process.execPath, join(ready, 'runtime/node.exe'))
  const licenseFile = join(ready, 'runtime/LICENSE.txt')
  const localLicense = [
    join(root, 'scripts/licenses/node-' + process.version + '.txt'),
    join(dirname(process.execPath), 'LICENSE'),
  ].find(existsSync)
  if (localLicense) cpSync(localLicense, licenseFile)
  else {
    const res = await fetch('https://raw.githubusercontent.com/nodejs/node/' + process.version + '/LICENSE')
    if (!res.ok) throw new Error('Could not retrieve the license for Node ' + process.version)
    writeFileSync(licenseFile, await res.text())
  }
  if (existsSync(out)) renameSync(out, previous)
  renameSync(ready, out)
  published = true
} finally {
  if (!published && existsSync(previous) && !existsSync(out)) renameSync(previous, out)
  if ((published || !existsSync(previous)) && dirname(realpathSync(stage)) === release)
    rmSync(stage, { recursive: true, maxRetries: 3 })
}
console.log('Portable launcher: ' + join(out, 'Start-MathControlStudio.bat'))

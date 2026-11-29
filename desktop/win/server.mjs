import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdtempSync, statSync, rmSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const root = existsSync(join(here, 'dist/index.html')) ? join(here, 'dist') : resolve(here, '../../dist')
if (!existsSync(join(root, 'index.html'))) throw new Error('Run npm.cmd run win:prepare first.')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
}
const server = createServer((req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const file = resolve(root, '.' + (name === '/' ? '/index.html' : name)),
      rel = relative(root, file)
    if (rel.startsWith('..') || isAbsolute(rel) || !statSync(file).isFile()) throw Error()
    res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream')
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
const url = 'http://127.0.0.1:' + server.address().port + '/'
const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
  .filter(Boolean)
  .map((p) => join(p, 'Microsoft/Edge/Application/msedge.exe'))
  .find(existsSync)
const smoke = process.argv.includes('--smoke-test')
async function launchEdge() {
  const profile = mkdtempSync(join(tmpdir(), 'MathControlStudio-edge-'))
  const args = [
    '--user-data-dir=' + profile,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
  ]
  if (smoke) args.push('--headless=new', '--disable-gpu', '--dump-dom', url)
  else args.push('--app=' + url)
  const child = spawn(edge, args, {
    windowsHide: smoke,
    stdio: smoke ? ['ignore', 'pipe', 'ignore'] : 'ignore',
  })
  let dom = ''
  child.stdout?.on('data', (data) => {
    dom += data
  })
  const timeout = smoke ? setTimeout(() => child.kill(), 45000) : null
  try {
    await new Promise((ok, fail) => {
      child.once('error', fail)
      child.once('exit', (code) => (code === 0 ? ok() : fail(Error('Edge exited ' + code))))
    })
    if (smoke) assert.match(dom, /<main[\s>]/)
  } finally {
    if (timeout) clearTimeout(timeout)
    // Only remove the per-launch directory allocated by mkdtemp above.
    if (dirname(profile) === resolve(tmpdir())) {
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 })
      } catch {}
    }
  }
}
try {
  if (smoke) {
    const html = await (await fetch(url)).text()
    const mod = html.match(/<script[^>]+src="([^"]+)"/)?.[1]
    assert.ok(mod && (await fetch(new URL(mod, url))).ok)
    assert.equal((await fetch(url + 'manifest.webmanifest')).status, 200)
    assert.equal((await fetch(url + 'icons/icon-192.png')).status, 200)
    assert.equal((await fetch(url + 'missing.txt')).status, 404)
  }
  if (edge) await launchEdge()
  else if (!smoke) {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
      windowsHide: true,
      stdio: 'ignore',
    })
    browser.on('error', (error) => {
      console.error(error)
      server.close()
    })
    console.log('Math Control Studio ' + url + '  (Ctrl+C to close)')
    await new Promise((ok) => server.once('close', ok))
  }
  if (smoke)
    console.log(
      edge ? 'Portable HTTP assets and Edge renderer OK' : 'Portable HTTP assets OK, Edge unavailable',
    )
} finally {
  server.closeAllConnections()
  server.close()
}

// End-to-end smoke test for the native-media route.
// Creates a temporary DSH home and a fake OpenAI-compatible upstream, then
// sends one file-handle request and one @mention request through the listener.
// Run: node ./scripts/smoke-test.mjs
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The bundle sits at the repo root, or under plugin/ in the development copy.
const pluginCandidates = [
  new URL('../index.js', import.meta.url),
  new URL('../plugin/index.js', import.meta.url),
]
const pluginPath = pluginCandidates.find((candidate) => existsSync(candidate))
if (pluginPath === undefined) throw new Error('plugin entry index.js was not found')

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

function post(port, path, body) {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(body), 'utf8')
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      path,
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': String(payload.length) },
    }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end(payload)
  })
}

function get(port, path) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method: 'GET' }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end()
  })
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitForListener(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await get(port, '/plugin/native-video/settings')
      if (response.status === 200) return JSON.parse(response.text)
    } catch {
      // not listening yet
    }
    await wait(100)
  }
  throw new Error(`listener on port ${String(port)} did not become ready`)
}

const home = mkdtempSync(join(tmpdir(), 'native-video-smoke-'))
const mediaPath = join(home, 'clip.mp4')
const pluginPort = await freePort()
const upstreamPort = await freePort()
const captured = []
let dispose = null
let upstream = null

try {
  mkdirSync(join(home, 'native-video'), { recursive: true })
  mkdirSync(join(home, 'logs'), { recursive: true })
  const bytes = Buffer.from('smoke-test-media-bytes-0123456789abcdef', 'utf8')
  writeFileSync(mediaPath, bytes)
  const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 8)

  writeFileSync(join(home, 'native-video', 'settings.json'), `${JSON.stringify({
    pathPrefix: '/plugin/native-video',
    upstream: `http://127.0.0.1:${String(upstreamPort)}`,
    upstreams: [`http://127.0.0.1:${String(upstreamPort)}`],
    listenHost: '127.0.0.1',
    listenPort: pluginPort,
    maxInlineBytes: 4 * 1024 * 1024,
    maxMediaBytes: 4 * 1024 * 1024,
    allowLoopbackMediaUrls: false,
    mediaPartTypes: { mp4: 'video_url' },
    mediaLabels: {},
    customCategories: [],
    categoryOf: {},
    models: ['test-model'],
    mediaTtlMs: 60000,
    logFile: join(home, 'logs', 'native-video.log'),
    debugDump: false,
  }, null, 2)}\n`, 'utf8')

  upstream = createServer((req, res) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      const url = req.url ?? '/'
      if (url === '/props') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ model_alias: 'test-model', modalities: { vision: true, video: true, audio: false } }))
        return
      }
      if (url === '/v1/models') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ data: [{ id: 'test-model' }] }))
        return
      }
      if (url === '/v1/chat/completions') {
        captured.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }))
        return
      }
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end('{}')
    })
  })
  await new Promise((resolve, reject) => {
    upstream.once('error', reject)
    upstream.listen(upstreamPort, '127.0.0.1', resolve)
  })

  process.env.DSH_HOME = home
  const plugin = await import(pluginPath.href)
  const disposers = []
  const ctx = {
    effect(fn) {
      const result = fn()
      if (typeof result === 'function') disposers.push(result)
      return result
    },
    webServer: { register() { return () => {} } },
    get() { return undefined },
  }
  plugin.apply(ctx)
  dispose = () => { for (const fn of disposers.reverse()) fn() }
  const payload = await waitForListener(pluginPort)
  assert.equal(payload.listenPort, pluginPort)
  assert.deepEqual(payload.models, ['test-model'])

  const handleText = `[File "clip.mp4" (${String(bytes.length)} bytes, sha256:${digest}): verbatim read-only copy saved at ${JSON.stringify(mediaPath)}.]`
  const first = await post(pluginPort, '/plugin/native-video/v1/chat/completions', {
    model: 'test-model',
    stream: false,
    messages: [{ role: 'user', content: `Please look at this. ${handleText}` }],
  })
  assert.equal(first.status, 200, first.text)
  assert.equal(JSON.parse(first.text).choices[0].message.content, 'ok')
  assert.equal(captured.length, 1)

  const firstBody = captured[0]
  const firstParts = firstBody.messages.flatMap((message) => Array.isArray(message.content) ? message.content : [])
  assert.ok(firstParts.some((part) => part.type === 'video_url'), 'handle form produced a video_url part')
  assert.ok(firstBody.messages.some((message) => message.role === 'system' && String(message.content).includes('Native media is attached directly')), 'hint injected')
  assert.ok(!JSON.stringify(firstBody).includes('verbatim read-only copy saved at'), 'handle text was removed')
  const firstVideo = firstParts.find((part) => part.type === 'video_url')
  assert.ok(firstVideo.video_url.url.startsWith('data:video/mp4;base64,'), 'inline data URL used')

  const mention = await post(pluginPort, '/plugin/native-video/v1/chat/completions', {
    model: 'test-model',
    stream: false,
    messages: [
      { role: 'system', content: `Environment note.\nCurrent working directory: ${JSON.stringify(home)}.` },
      { role: 'user', content: 'Describe @clip.mp4 for me.' },
    ],
  })
  assert.equal(mention.status, 200, mention.text)
  assert.equal(captured.length, 2)
  const secondParts = captured[1].messages.flatMap((message) => Array.isArray(message.content) ? message.content : [])
  assert.ok(secondParts.some((part) => part.type === 'video_url'), 'mention form produced a video_url part')

  const log = readFileSync(join(home, 'logs', 'native-video.log'), 'utf8')
  assert.ok(log.includes('"partType":"video_url"'), 'log records the native part')
  assert.ok(!log.includes(home), 'log does not contain the home directory')
  assert.ok(!log.includes('verbatim read-only copy saved at'), 'log does not contain file handles')

  console.log('OK: handle and mention requests became native video_url parts; response stream forwarded')
} finally {
  if (typeof dispose === 'function') dispose()
  if (upstream !== null) await new Promise((resolve) => { upstream.close(resolve) })
  await wait(100)
  rmSync(home, { recursive: true, force: true })
}

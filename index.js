/**
 * Native media input — a loopback pass-through for OpenAI-compatible
 * endpoints that accept media as content parts.
 *
 * DSH has no video content block and no video attachment kind: a video
 * attached in the composer is uploaded as a file, and request assembly
 * replaces it with a deterministic handle text naming the stored copy. That is
 * right for text tools and wrong for a model whose own pipeline accepts video
 * (or, on another endpoint, audio).
 *
 * This plugin registers one HTTP prefix on the Harness web server. A model
 * provider points its base URL at that prefix. Every chat-completions request
 * is inspected on the way out: a handle text whose file extension is mapped in
 * `mediaPartTypes` is replaced with a native content part and the file's
 * identity is verified (size and SHA-256 prefix) before any bytes are read.
 * The upstream response stream is forwarded untouched, so streaming, tools,
 * usage, and errors stay exactly what the endpoint produced. Nothing is
 * sampled, transcribed, or re-encoded.
 *
 * The part kinds are configuration, not code: video_url is the default, and an
 * endpoint that accepts audio can add `wav: "input_audio"` (or audio_url)
 * without a code change.
 */
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync, appendFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { isIP } from 'node:net'
import { request as httpsRequest } from 'node:https'
import { homedir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'

/** Bundle/plugin name. */
export const name = 'native-video'
/** The loopback route needs the Harness web server. */
export const inject = ['webServer']

/** Video extensions mapped by default; audio is opt-in per endpoint capability. */
const DEFAULT_MEDIA_PART_TYPES = {
  mp4: 'video_url',
  m4v: 'video_url',
  mov: 'video_url',
  webm: 'video_url',
  mkv: 'video_url',
  avi: 'video_url',
  mpg: 'video_url',
  mpeg: 'video_url',
  ogv: 'video_url',
  '3gp': 'video_url',
  ts: 'video_url',
  m2ts: 'video_url',
  flv: 'video_url',
  wmv: 'video_url',
}

/** Runtime defaults; the user-editable copy lives in settings.json. */
function defaults() {
  const home = process.env.DSH_HOME && process.env.DSH_HOME !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
  return {
    pathPrefix: '/plugin/native-video',
    upstream: 'http://127.0.0.1:8086',
    upstreams: [],
    listenHost: '127.0.0.1',
    listenPort: 8799,
    maxInlineBytes: 128 * 1024 * 1024,
    maxMediaBytes: 128 * 1024 * 1024,
    upstreamBodyLimitBytes: 100 * 1024 * 1024,
    contextTokens: 0,
    allowLoopbackMediaUrls: false,
    mediaPartTypes: { ...DEFAULT_MEDIA_PART_TYPES },
    mediaLabels: {},
    customCategories: [],
    categoryOf: {},
    models: [],
    mediaTtlMs: 30 * 60 * 1000,
    logFile: join(home, 'logs', 'native-video.log'),
    debugDump: false,
  }
}

/** Media types a media-capable endpoint can decode from a stored file. */
const MEDIA_TYPES = new Map([
  ['.mp4', 'video/mp4'],
  ['.m4v', 'video/mp4'],
  ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm'],
  ['.mkv', 'video/x-matroska'],
  ['.avi', 'video/x-msvideo'],
  ['.mpg', 'video/mpeg'],
  ['.mpeg', 'video/mpeg'],
  ['.ogv', 'video/ogg'],
  ['.3gp', 'video/3gpp'],
  ['.ts', 'video/mp2t'],
  ['.m2ts', 'video/mp2t'],
  ['.flv', 'video/x-flv'],
  ['.wmv', 'video/x-ms-wmv'],
  ['.wav', 'audio/wav'],
  ['.mp3', 'audio/mpeg'],
  ['.m4a', 'audio/mp4'],
  ['.ogg', 'audio/ogg'],
  ['.opus', 'audio/ogg'],
  ['.flac', 'audio/flac'],
  ['.aac', 'audio/aac'],
])

/**
 * The exact handle text request assembly emits for one file
 * (`dsh-llm` content.ts `fileHandleText`), with the quoted name and path kept
 * as raw JSON-quoted segments so escaped characters round-trip.
 */
const FILE_HANDLE = /\[File ("(?:[^"\\]|\\.)*") \((\d+) bytes, sha256:([0-9a-fA-F]{8})\): verbatim read-only copy saved at ("(?:[^"\\]|\\.)*")\.[\s\S]*?\]/g

/** Every extension this plugin can map, for the settings panel. */
const FORMATS = [...MEDIA_TYPES.entries()].map(([extension, mime]) => ({
  extension: extension.slice(1),
  mime,
  kind: mime.startsWith('video/') ? 'video' : 'audio',
  label: extension.slice(1).toUpperCase(),
}))

/** Fixed path of the panel's own API; the provider API path is separately configurable. */
const PANEL_PREFIX = '/plugin/native-video'

/** Instruction injected whenever media is attached or refused on this turn. */
const MEDIA_HINT = 'Native media is attached directly as image/video parts in this conversation. Inspect those parts directly; do not run ffmpeg, extract frames, or transcribe audio to examine an attached file. If a media note says a file was too large to attach, ask the user to compress or trim it and resend.'

/** Marker used to avoid injecting the media instruction twice. */
const MEDIA_HINT_MARKER = 'Native media is attached directly'

/** Build the per-turn media instruction with the limits currently configured. */
function mediaHint(settings) {
  const perFile = Math.round(settings.maxInlineBytes / (1024 * 1024))
  const bodyLimit = Math.round((settings.upstreamBodyLimitBytes ?? 100 * 1024 * 1024) / (1024 * 1024))
  const context = Number(settings.contextTokens)
  const parts = [
    'Native media is attached directly as image/video parts in this conversation. Inspect those parts directly; do not run ffmpeg or extract frames merely to see an attached file.',
    `Limits for this route: up to ${String(perFile)} MiB per file inline (base64 grows the request body by about 1.37x; the upstream rejects request bodies over ${String(bodyLimit)} MiB).`,
  ]
  if (Number.isFinite(context) && context > 0) {
    parts.push(`The model context window is ${String(context)} tokens, and video frames consume context, so prefer short clips.`)
  }
  parts.push('If a media note says a file was too large to attach, ask the user to compress, trim, or split the video; if a local video tool is available you may offer to make a smaller copy for the user to attach.')
  return parts.join(' ')
}

/** Standalone loopback listener state, so the provider URL survives a page-port change. */
let standalone = { port: null, host: null }

/** Live standalone listener, kept so the port can change without restarting DSH. */
let listener = { server: null, host: null, port: null, handler: null, settings: null }

/** Start one standalone listener on the given host and port. */
function openListener(host, port) {
  return new Promise((resolve, reject) => {
    const handler = listener.handler
    if (handler === null) {
      reject(new Error('listener handler is unavailable'))
      return
    }
    const server = createServer(handler)
    const onError = (error) => {
      server.removeListener('listening', onListening)
      reject(error)
    }
    const onListening = () => {
      server.removeListener('error', onError)
      server.on('error', (error) => {
        log(listener.settings, { kind: 'listen-error', message: error instanceof Error ? error.message : String(error) })
      })
      listener.server = server
      listener.host = host
      listener.port = port
      standalone = { port, host }
      log(listener.settings, { kind: 'listen', host, port })
      resolve(port)
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, host)
  })
}

/** Move the listener to another host/port, restoring the old one if the new one fails. */
async function rebindListener(host, port) {
  const previous = listener.server
  const previousHost = listener.host
  const previousPort = listener.port
  if (previous !== null) {
    try { previous.closeAllConnections?.() } catch { /* ignore */ }
    await new Promise((resolve) => { previous.close(() => resolve()) })
    listener.server = null
    listener.host = null
    listener.port = null
    standalone = { port: null, host: null }
  }
  try {
    await openListener(host, port)
  } catch (error) {
    if (previous !== null && previousPort !== null) {
      try { await openListener(previousHost ?? '127.0.0.1', previousPort) } catch { /* best effort */ }
    }
    throw error
  }
}

/** Cached upstream modality report, so the panel does not probe on every render. */
let capabilityCache = { at: 0, value: null, upstream: '' }

/** Cached upstream model listing, so the panel can offer a per-model allowlist. */
let modelListCache = { at: 0, value: [], upstream: '' }

/** Ask the upstream whether it accepts video/audio, when it exposes llama.cpp's `/props`. */
async function probeCapabilities(settings, options = {}) {
  if (!options.fresh && capabilityCache.upstream === settings.upstream && Date.now() - capabilityCache.at < 30000) return capabilityCache.value
  let value = null
  try {
    const response = await fetch(`${settings.upstream.replace(/\/$/, '')}/props`, { signal: AbortSignal.timeout(2500) })
    if (response.ok) {
      const props = await response.json()
      const modalities = props?.modalities
      if (modalities !== null && typeof modalities === 'object') {
        value = {
          video: modalities.video === true,
          audio: modalities.audio === true,
          vision: modalities.vision === true,
        }
      }
    }
  } catch {
    value = null
  }
  capabilityCache = { at: Date.now(), value, upstream: settings.upstream }
  return value
}

/** Ask the upstream which model ids it serves, for the per-model allowlist. */
async function probeUpstreamModels(settings, options = {}) {
  if (!options.fresh && modelListCache.upstream === settings.upstream && Date.now() - modelListCache.at < 30000) return modelListCache.value
  let value = []
  try {
    const response = await fetch(`${settings.upstream.replace(/\/$/, '')}/v1/models`, { signal: AbortSignal.timeout(2500) })
    if (response.ok) {
      const listing = await response.json()
      const rows = Array.isArray(listing?.data) ? listing.data : Array.isArray(listing?.models) ? listing.models : []
      value = rows.map((row) => row?.id ?? row?.model).filter((id) => typeof id === 'string')
    }
  } catch {
    value = []
  }
  modelListCache = { at: Date.now(), value, upstream: settings.upstream }
  return value
}

/** Probe the configured upstream and the common local llama.cpp ports. */
async function probeLocalEndpoints(settings) {
  const urls = [...new Set([settings.upstream, 'http://127.0.0.1:8080', 'http://127.0.0.1:8086'])]
  const found = []
  for (const url of urls) {
    try {
      const response = await fetch(`${url.replace(/\/$/, '')}/props`, { signal: AbortSignal.timeout(1500) })
      if (!response.ok) continue
      const props = await response.json()
      found.push({
        url,
        model: typeof props?.model_alias === 'string' ? props.model_alias : null,
        video: props?.modalities?.video === true,
        audio: props?.modalities?.audio === true,
        vision: props?.modalities?.vision === true,
      })
    } catch {
      // An unused candidate port is the normal case.
    }
  }
  return found
}

/** Model ids saved on providers whose Base URL points at this route, with their declared inputs. */
function savedProxyModels(ctx, settings) {
  const forms = ctx.get('settings')
  if (forms === undefined || typeof forms.describe !== 'function') return []
  let descriptors
  try {
    descriptors = forms.describe()
  } catch {
    return []
  }
  const descriptor = Array.isArray(descriptors) ? descriptors.find((row) => row.ns === 'llm-pi-ai') : undefined
  const providers = descriptor?.value?.providers
  if (providers === null || typeof providers !== 'object') return []
  const out = []
  for (const [providerId, profile] of Object.entries(providers)) {
    if (profile === null || typeof profile !== 'object') continue
    const baseURL = typeof profile.baseURL === 'string' ? profile.baseURL : ''
    if (!baseURL.includes(settings.pathPrefix)) continue
    for (const model of Array.isArray(profile.models) ? profile.models : []) {
      if (model !== null && typeof model === 'object' && typeof model.id === 'string') {
        out.push({ provider: providerId, id: model.id, input: Array.isArray(model.input) ? model.input : [] })
      }
    }
  }
  return out
}

/** Write the durable settings document from the live object. */
function persistSettings(settings) {
  const document = {
    pathPrefix: settings.pathPrefix,
    upstream: settings.upstream,
    upstreams: settings.upstreams,
    listenHost: settings.listenHost,
    listenPort: settings.listenPort,
    maxInlineBytes: settings.maxInlineBytes,
    maxMediaBytes: settings.maxMediaBytes,
    upstreamBodyLimitBytes: settings.upstreamBodyLimitBytes,
    contextTokens: settings.contextTokens,
    allowLoopbackMediaUrls: settings.allowLoopbackMediaUrls === true,
    mediaPartTypes: settings.mediaPartTypes,
    mediaLabels: settings.mediaLabels,
    customCategories: settings.customCategories,
    categoryOf: settings.categoryOf,
    models: settings.models,
    mediaTtlMs: settings.mediaTtlMs,
    logFile: settings.logFile,
    debugDump: settings.debugDump,
  }
  writeFileSync(settings.file, `${JSON.stringify(document, null, 2)}\n`, 'utf8')
}

/** Probe one explicit local port for a llama.cpp-style endpoint. */
async function probePort(port) {
  const url = `http://127.0.0.1:${port}`
  try {
    const response = await fetch(`${url}/props`, { signal: AbortSignal.timeout(1500) })
    if (!response.ok) return null
    const props = await response.json()
    return {
      url,
      model: typeof props?.model_alias === 'string' ? props.model_alias : null,
      video: props?.modalities?.video === true,
      audio: props?.modalities?.audio === true,
      vision: props?.modalities?.vision === true,
    }
  } catch {
    return null
  }
}

/** The model id used for a test request: the loaded alias, else the first listing. */
async function testModel(settings) {
  try {
    const response = await fetch(`${settings.upstream.replace(/\/$/, '')}/props`, { signal: AbortSignal.timeout(2000) })
    if (response.ok) {
      const props = await response.json()
      if (typeof props?.model_alias === 'string' && props.model_alias !== '') return props.model_alias
    }
  } catch {
    // fall through to the model listing
  }
  const models = await probeUpstreamModels(settings)
  return models[0]
}

/** Reset formats+models or the whole document to defaults. */
async function handleReset(ctx, settings, req, res) {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: '只接受 POST' }))
    return
  }
  let body = {}
  try {
    body = JSON.parse((await readAll(req)).toString('utf8')) ?? {}
  } catch {
    body = {}
  }
  const base = defaults()
  if (body.scope === 'formats') {
    settings.mediaPartTypes = { ...base.mediaPartTypes }
    settings.mediaLabels = {}
    settings.models = []
  } else {
    settings.mediaPartTypes = { ...base.mediaPartTypes }
    settings.mediaLabels = {}
    settings.models = []
    settings.maxInlineBytes = base.maxInlineBytes
    settings.maxMediaBytes = base.maxMediaBytes
    settings.allowLoopbackMediaUrls = false
    settings.upstream = base.upstream
    // The route path and log file are process-level; a reset keeps them until restart.
  }
  try {
    persistSettings(settings)
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: `写入设置失败：${error instanceof Error ? error.message : String(error)}` }))
    return
  }
  log(settings, { kind: 'reset', scope: body.scope === 'formats' ? 'formats' : 'all' })
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(await settingsPayload(ctx, settings)))
}

/** Connectivity test, and an optional real media test against the upstream endpoint. */
async function handleTest(settings, req, res) {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: '只接受 POST' }))
    return
  }
  let body = {}
  try {
    body = JSON.parse((await readAll(req)).toString('utf8')) ?? {}
  } catch {
    body = {}
  }
  const started = Date.now()
  const reply = (status, payload) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ latencyMs: Date.now() - started, ...payload }))
  }
  const capabilities = await probeCapabilities(settings, { fresh: true })
  const models = await probeUpstreamModels(settings, { fresh: true })
  let inference = null
  if (models.length > 0) {
    const pingStarted = Date.now()
    try {
      const response = await fetch(`${settings.upstream.replace(/\/$/, '')}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: models[0],
          messages: [{ role: 'user', content: 'ping' }],
          stream: false,
          max_tokens: 1,
          temperature: 0,
        }),
        signal: AbortSignal.timeout(30000),
      })
      const payload = await response.json().catch(() => null)
      inference = {
        ok: response.ok,
        status: response.status,
        latencyMs: Date.now() - pingStarted,
        answer: typeof payload?.choices?.[0]?.message?.content === 'string' ? payload.choices[0].message.content : undefined,
        ...(response.ok ? {} : { error: payload?.error?.message ?? `HTTP ${String(response.status)}` }),
      }
    } catch (error) {
      inference = { ok: false, latencyMs: Date.now() - pingStarted, error: error instanceof Error ? error.message : String(error) }
    }
  }
  if (typeof body.data !== 'string' || body.data === '') {
    reply(200, {
      ok: capabilities !== null && models.length > 0 && (inference === null || inference.ok),
      upstream: settings.upstream,
      capabilities,
      models,
      inference,
    })
    return
  }
  const bytes = Buffer.from(body.data, 'base64')
  if (bytes.length === 0) {
    reply(400, { ok: false, error: '测试文件为空' })
    return
  }
  if (bytes.length > 16 * 1024 * 1024) {
    reply(400, { ok: false, error: '测试文件上限 16MiB' })
    return
  }
  const name = typeof body.name === 'string' && body.name !== '' ? body.name : 'test.bin'
  const extension = extname(name).toLowerCase()
  const kind = body.kind === 'audio' ? 'audio' : body.kind === 'image' ? 'image' : 'video'
  const mime = MEDIA_TYPES.get(extension) ?? (kind === 'audio' ? 'audio/wav' : kind === 'image' ? 'image/png' : 'video/mp4')
  const dataURL = `data:${mime};base64,${body.data}`
  let part
  if (kind === 'audio') part = { type: 'input_audio', input_audio: { data: body.data, format: extension.replace(/^\./, '') } }
  else if (kind === 'image') part = { type: 'image_url', image_url: { url: dataURL } }
  else part = { type: 'video_url', video_url: { url: dataURL } }
  const model = models[0]
  if (typeof model !== 'string' || model === '') {
    reply(502, { ok: false, error: '上游没有可用的模型 id' })
    return
  }
  try {
    const response = await fetch(`${settings.upstream.replace(/\/$/, '')}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [{ type: 'text', text: 'Describe this media in one short sentence.' }, part] }],
        stream: false,
        max_tokens: 96,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(180000),
    })
    const payload = await response.json().catch(() => null)
    const answer = payload?.choices?.[0]?.message?.content
    reply(response.ok ? 200 : 502, {
      ok: response.ok,
      status: response.status,
      model,
      kind,
      bytes: bytes.length,
      answer: typeof answer === 'string' ? answer : undefined,
      error: response.ok ? undefined : (payload?.error?.message ?? `HTTP ${String(response.status)}`),
    })
  } catch (error) {
    reply(502, { ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
async function settingsPayload(ctx, settings, options = {}) {
  const known = new Set(FORMATS.map((format) => format.extension))
  const labels = settings.mediaLabels !== null && typeof settings.mediaLabels === 'object' ? settings.mediaLabels : {}
  const custom = Object.entries(settings.mediaPartTypes)
    .filter(([extension]) => !known.has(extension))
    .map(([extension, part]) => ({
      extension,
      mime: part === 'video_url' ? 'video/mp4' : 'audio/wav',
      kind: part === 'video_url' ? 'video' : 'audio',
      label: typeof labels[extension] === 'string' && labels[extension] !== '' ? labels[extension] : extension.toUpperCase(),
      custom: true,
    }))
  return {
    mediaPartTypes: { ...settings.mediaPartTypes },
    mediaLabels: { ...labels },
    customCategories: Array.isArray(settings.customCategories) ? settings.customCategories.map((category) => ({ ...category })) : [],
    categoryOf: { ...settings.categoryOf },
    maxInlineBytes: settings.maxInlineBytes,
    maxMediaBytes: settings.maxMediaBytes,
    upstreamBodyLimitBytes: settings.upstreamBodyLimitBytes,
    contextTokens: settings.contextTokens,
    formats: [...FORMATS, ...custom],
    capabilities: await probeCapabilities(settings),
    models: Array.isArray(settings.models) ? [...settings.models] : [],
    savedModels: savedProxyModels(ctx, settings),
    upstreamModels: await probeUpstreamModels(settings),
    upstream: settings.upstream,
    upstreams: [...new Set([...(Array.isArray(settings.upstreams) ? settings.upstreams : []), settings.upstream])],
    listenPort: settings.listenPort,
    ...(options.detect === true ? { candidates: await probeLocalEndpoints(settings) } : {}),
    ...(options.port !== undefined ? { portResult: options.port } : {}),
    standalone: standalone.port !== null,
    ...(standalone.port === null
      ? {}
      : { routeBaseURL: `http://${String(standalone.host === '0.0.0.0' ? '127.0.0.1' : standalone.host)}:${String(standalone.port)}${settings.pathPrefix}/v1` }),
    listenHost: settings.listenHost,
    pathPrefix: settings.pathPrefix,
  }
}

/** Answer the settings panel: read the current document or replace it. */
async function handleSettings(ctx, settings, req, res) {
  if (req.method === 'GET') {
    const query = (req.url ?? '').split('?')[1] ?? ''
    const params = new URLSearchParams(query)
    const detect = params.get('detect') === '1'
    const port = params.get('port')
    const portResult = port !== null && /^\d{1,5}$/u.test(port) ? await probePort(Number(port)) : undefined
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(await settingsPayload(ctx, settings, { detect, port: portResult })))
    return
  }
  if (req.method !== 'PUT' && req.method !== 'POST') {
    res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: '只接受 GET/PUT' }))
    return
  }
  let body
  try {
    body = JSON.parse((await readAll(req)).toString('utf8'))
  } catch {
    res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: '请求体不是 JSON' }))
    return
  }
  const nextTypes = {}
  const requested = body !== null && typeof body === 'object' && body.mediaPartTypes !== null && typeof body.mediaPartTypes === 'object'
    ? body.mediaPartTypes
    : {}
  const EXTENSION = /^[a-z0-9]{1,10}$/u
  const PART_TYPES = ['video_url', 'audio_url', 'input_audio']
  for (const [extension, part] of Object.entries(requested)) {
    if (!EXTENSION.test(extension)) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `扩展名不合法：${extension}` }))
      return
    }
    if (!PART_TYPES.includes(part)) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `扩展名 ${extension} 不允许部件类型 ${String(part)}` }))
      return
    }
    const mime = MEDIA_TYPES.get(`.${extension}`) ?? ''
    if (mime.startsWith('video/') && part !== 'video_url') {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `视频扩展名 ${extension} 必须使用 video_url` }))
      return
    }
    if (mime.startsWith('audio/') && part !== 'input_audio' && part !== 'audio_url') {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `音频扩展名 ${extension} 必须使用 input_audio 或 audio_url` }))
      return
    }
    nextTypes[extension] = part
  }
  const bounded = (value, fallback) => {
    const number = Number(value)
    return Number.isFinite(number) && number >= 1 && number <= 2 * 1024 * 1024 * 1024
      ? Math.floor(number)
      : fallback
  }
  settings.mediaPartTypes = nextTypes
  if (Array.isArray(body.customCategories)) {
    const categories = []
    const seen = new Set()
    for (const category of body.customCategories) {
      if (category === null || typeof category !== 'object') continue
      if (typeof category.id !== 'string' || !/^[a-z0-9_-]{1,24}$/u.test(category.id)) continue
      if (seen.has(category.id)) continue
      if (typeof category.name !== 'string' || category.name.trim() === '') continue
      seen.add(category.id)
      categories.push({ id: category.id, name: category.name.trim().slice(0, 40), kind: category.kind === 'audio' ? 'audio' : 'video' })
    }
    settings.customCategories = categories.slice(0, 20)
  }
  if (body.categoryOf !== null && typeof body.categoryOf === 'object') {
    const valid = new Set(['video', 'audio', ...settings.customCategories.map((category) => category.id)])
    const mapping = {}
    const orphaned = []
    for (const [extension, category] of Object.entries(body.categoryOf)) {
      if (!(extension in settings.mediaPartTypes)) continue
      if (typeof category !== 'string') continue
      if (!valid.has(category)) {
        // A format whose custom category was deleted leaves with it.
        if (category !== 'video' && category !== 'audio') orphaned.push(extension)
        continue
      }
      if (category !== 'video' && category !== 'audio') mapping[extension] = category
    }
    settings.categoryOf = mapping
    for (const extension of orphaned) delete settings.mediaPartTypes[extension]
  }
  // A deleted custom category takes its formats with it.
  for (const [extension, category] of Object.entries(settings.categoryOf)) {
    if (category === 'video' || category === 'audio') continue
    if (settings.customCategories.some((entry) => entry.id === category)) continue
    delete settings.categoryOf[extension]
    delete settings.mediaPartTypes[extension]
  }
  settings.maxInlineBytes = bounded(body.maxInlineBytes, settings.maxInlineBytes)
  settings.maxMediaBytes = bounded(body.maxMediaBytes, settings.maxMediaBytes)
  if (settings.maxMediaBytes < settings.maxInlineBytes) settings.maxMediaBytes = settings.maxInlineBytes
  if (Array.isArray(body.models)) {
    const saved = savedProxyModels(ctx, settings)
    const allowed = new Set(saved.map((model) => model.id))
    const requestedModels = [...new Set(body.models
      .filter((id) => typeof id === 'string' && id.trim() !== '')
      .map((id) => id.trim()))]
    const rejected = requestedModels.filter((id) => !allowed.has(id))
    if (rejected.length > 0) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({
        error: `只能启用已保存到本路由的模型：${rejected.join(', ')}。先把某个 provider 的 Base URL 指到本路由并保存模型。`,
      }))
      return
    }
    settings.models = requestedModels.slice(0, 200)
  }
  if (body.mediaLabels !== null && typeof body.mediaLabels === 'object') {
    const labels = {}
    for (const [extension, label] of Object.entries(body.mediaLabels)) {
      if (!(extension in nextTypes) || typeof label !== 'string') continue
      const trimmed = label.trim().slice(0, 40)
      if (trimmed !== '') labels[extension] = trimmed
    }
    settings.mediaLabels = labels
  }
  if (typeof body.upstream === 'string' && body.upstream.trim() !== '') {
    try {
      const url = new URL(body.upstream.trim())
      if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('protocol')
      settings.upstream = body.upstream.trim().replace(/\/$/, '')
    } catch {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `上游地址不合法：${body.upstream}` }))
      return
    }
  }
  if (Array.isArray(body.upstreams)) {
    const list = []
    for (const value of body.upstreams) {
      if (typeof value !== 'string' || value.trim() === '') continue
      try {
        const url = new URL(value.trim())
        if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
        list.push(value.trim().replace(/\/$/, ''))
      } catch {
        // Skip an unusable entry rather than failing the whole save.
      }
    }
    settings.upstreams = [...new Set(list)].slice(0, 20)
  }
  if (!settings.upstreams.includes(settings.upstream)) settings.upstreams.unshift(settings.upstream)
  if (typeof body.pathPrefix === 'string') {
    let value = body.pathPrefix.trim()
    if (value === '/') value = ''
    if (value !== '' && (!/^\/[A-Za-z0-9._~/-]+$/u.test(value) || value.includes('..'))) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: '自定义路径不合法' }))
      return
    }
    settings.pathPrefix = value.replace(/\/+$/u, '')
  }
  let nextHost = settings.listenHost
  let nextPort = settings.listenPort
  let rebind = false
  if (body.listenHost !== undefined) {
    const host = String(body.listenHost).trim()
    if (host === '' || (host !== 'localhost' && isIP(host) === 0)) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: '监听地址必须是 localhost 或合法的 IP' }))
      return
    }
    nextHost = host === 'localhost' ? '127.0.0.1' : host
    if (nextHost !== settings.listenHost) rebind = true
  }
  if (body.listenPort !== undefined) {
    const port = Number(body.listenPort)
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: '监听端口必须是 1024-65535 之间的整数' }))
      return
    }
    nextPort = port
    if (nextPort !== settings.listenPort) rebind = true
  }
  if (rebind) {
    try {
      await rebindListener(nextHost, nextPort)
      settings.listenHost = nextHost
      settings.listenPort = nextPort
    } catch (error) {
      res.writeHead(409, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ error: `无法在 ${nextHost}:${String(nextPort)} 监听：${error instanceof Error ? error.message : String(error)}` }))
      return
    }
  }
  try {
    persistSettings(settings)
  } catch (error) {
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: `写入设置失败：${error instanceof Error ? error.message : String(error)}` }))
    return
  }
  log(settings, {
    kind: 'settings',
    mediaPartTypes: settings.mediaPartTypes,
    maxInlineBytes: settings.maxInlineBytes,
    maxMediaBytes: settings.maxMediaBytes,
  })
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(await settingsPayload(ctx, settings)))
}

/** Load or create the settings document beside the profile. */
function loadSettings() {
  const base = defaults()
  const home = process.env.DSH_HOME && process.env.DSH_HOME !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
  const file = join(home, 'native-video', 'settings.json')
  let settings = base
  try {
    if (existsSync(file)) {
      const stored = JSON.parse(readFileSync(file, 'utf8'))
      settings = {
        ...base,
        ...stored,
        mediaPartTypes: { ...base.mediaPartTypes, ...(stored.mediaPartTypes ?? {}) },
        mediaLabels: { ...base.mediaLabels, ...(stored.mediaLabels ?? {}) },
        customCategories: Array.isArray(stored.customCategories) ? stored.customCategories : base.customCategories,
        categoryOf: { ...base.categoryOf, ...(stored.categoryOf ?? {}) },
        upstreams: Array.isArray(stored.upstreams) ? stored.upstreams : base.upstreams,
        // Older settings wrote maxVideoBytes; keep it working.
        maxMediaBytes: stored.maxMediaBytes ?? stored.maxVideoBytes ?? base.maxMediaBytes,
        upstreamBodyLimitBytes: Number.isFinite(stored.upstreamBodyLimitBytes) ? stored.upstreamBodyLimitBytes : base.upstreamBodyLimitBytes,
        contextTokens: Number.isFinite(stored.contextTokens) ? stored.contextTokens : base.contextTokens,
      }
    } else {
      mkdirSync(join(home, 'native-video'), { recursive: true })
      writeFileSync(file, `${JSON.stringify(base, null, 2)}\n`, 'utf8')
    }
  } catch (error) {
    console.error(`native-video: settings unavailable (${error instanceof Error ? error.message : String(error)})`)
  }
  return { ...settings, file }
}

/** Append one JSON line to the plugin log; logging never breaks a request. */
function log(settings, entry) {
  try {
    mkdirSync(join(settings.logFile, '..'), { recursive: true })
    appendFileSync(settings.logFile, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`, 'utf8')
  } catch {
    // A missing log directory must not fail inference.
  }
}

/** Resolve one JSON-quoted segment, or undefined when it is malformed. */
function quotedValue(segment) {
  try {
    const value = JSON.parse(segment)
    return typeof value === 'string' ? value : undefined
  } catch {
    return undefined
  }
}

/** The system prompt line that names the Session's current working directory. */
const CWD_LINE = /Current working directory: ("(?:[^"\\]|\\.)*")/g

/** Find the last working directory the request declares, if any. */
function findCwd(messages) {
  let cwd
  for (const message of messages) {
    if (message === null || typeof message !== 'object') continue
    const content = message.content
    const texts = typeof content === 'string'
      ? [content]
      : Array.isArray(content)
        ? content.filter((part) => part !== null && typeof part === 'object' && part.type === 'text').map((part) => part.text)
        : []
    for (const text of texts) {
      if (typeof text !== 'string') continue
      for (const match of text.matchAll(CWD_LINE)) {
        const value = quotedValue(match[1])
        if (value !== undefined) cwd = value
      }
    }
  }
  return cwd
}

/**
 * The composer's `@` file mention (`formatFileMention`): bare when the path has
 * no space, JSON-style quoted otherwise. It is serialized into the request
 * verbatim, so it reaches the model as this exact text.
 */
const MENTION = /@(?:"([^"\n]+)"|([^\s@]+))/g

/** Punctuation that prose puts after a bare mention and that is not part of the path. */
const MENTION_TRAILING = /[.,;:!?，。；：！？、）】》>]+$/

/** Resolve one mention path against the request's working directory. */
function mentionPath(cwd, raw) {
  const value = raw.trim()
  if (value === '') return undefined
  if (/^[A-Za-z]:[\\/]/u.test(value) || value.startsWith('\\\\') || value.startsWith('/')) return value
  if (cwd === undefined || cwd === '') return undefined
  return resolve(cwd, value)
}

/** Resolve the configured native part for one path, if any. */
function mediaDescriptor(settings, path) {
  const extension = extname(path).toLowerCase()
  const partType = settings.mediaPartTypes[extension.slice(1)]
  if (partType === undefined) return undefined
  // A user-added extension has no known media type. The endpoint validates
  // the data URI's mime, so use a generic one of the right family; ffmpeg
  // sniffs the real container from the bytes.
  const mediaType = MEDIA_TYPES.get(extension) ?? (partType === 'video_url' ? 'video/mp4' : 'audio/wav')
  return { mediaType, partType, extension }
}

/** Build the wire part for one configured part kind. */
function nativePart(partType, url, base64, extension) {
  switch (partType) {
    case 'video_url': return { type: 'video_url', video_url: { url } }
    case 'audio_url': return { type: 'audio_url', audio_url: { url } }
    case 'image_url': return { type: 'image_url', image_url: { url } }
    case 'input_audio': {
      // OpenAI's own audio shape: raw base64 plus a container format name.
      return { type: 'input_audio', input_audio: { data: base64, format: extension.replace(/^\./, '') } }
    }
    default: return undefined
  }
}

/** SHA-256 of a file's exact bytes. */
async function sha256Of(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

/**
 * Verify one stored file and turn it into a content part.
 * @param spec - display name, path, and the identity a file handle declares.
 * @param origin - loopback origin that serves media URLs (the request's own host).
 * @returns the part list plus a log summary, a too-large refusal, or undefined
 *   when the file is unreadable, unmapped, or fails the declared identity.
 */
async function resolveStored(settings, media, spec, origin) {
  const { displayName, path, expectedBytes, expectedDigest } = spec
  if (displayName === undefined || path === undefined) return undefined
  const descriptor = mediaDescriptor(settings, path)
  if (descriptor === undefined) return undefined
  let stat
  try {
    stat = statSync(path)
  } catch {
    return undefined
  }
  if (!stat.isFile()) return undefined
  if (expectedBytes !== undefined && stat.size !== expectedBytes) return undefined
  const transportLimit = settings.allowLoopbackMediaUrls === true
    ? settings.maxMediaBytes
    : Math.min(settings.maxMediaBytes, settings.maxInlineBytes)
  if (stat.size > transportLimit) {
    return { tooLarge: { name: displayName, bytes: stat.size, limit: transportLimit } }
  }
  const digest = await sha256Of(path)
  if (expectedDigest !== undefined && digest.slice(0, 8) !== expectedDigest.toLowerCase()) return undefined

  const inline = stat.size <= settings.maxInlineBytes
  const base64 = inline || descriptor.partType === 'input_audio'
    ? readFileSync(path).toString('base64')
    : ''
  let url = inline ? `data:${descriptor.mediaType};base64,${base64}` : ''
  let transport = 'inline'
  if (!inline) {
    transport = 'url'
    const id = randomBytes(16).toString('hex')
    media.set(id, { path, mediaType: descriptor.mediaType, bytes: stat.size, expires: Date.now() + settings.mediaTtlMs })
    url = `${origin}${settings.pathPrefix}/media/${id}`
  }
  const part = nativePart(descriptor.partType, url, base64, descriptor.extension)
  if (part === undefined) return undefined
  return {
    parts: [
      { type: 'text', text: `Media ${JSON.stringify(displayName)} (${String(stat.size)} bytes) is attached natively below.` },
      part,
    ],
    summary: {
      name: displayName,
      bytes: stat.size,
      sha256: digest.slice(0, 8),
      partType: descriptor.partType,
      transport,
    },
  }
}

/** Replace every media handle inside one text value with native parts. */
async function rewriteText(settings, media, text, info, origin) {
  if (!text.includes('verbatim read-only copy saved at')) return undefined
  const matches = [...text.matchAll(FILE_HANDLE)]
  if (matches.length === 0) return undefined
  const parts = []
  let cursor = 0
  let changed = false
  for (const match of matches) {
    const handle = {
      name: match[1],
      bytes: Number(match[2]),
      digest: match[3],
      path: match[4],
    }
    let resolved
    try {
      resolved = await resolveStored(settings, media, {
        displayName: quotedValue(handle.name),
        path: quotedValue(handle.path),
        expectedBytes: handle.bytes,
        expectedDigest: handle.digest,
      }, origin)
    } catch {
      resolved = undefined
    }
    if (resolved === undefined) {
      info.unmatched += 1
      continue
    }
    if (match.index > cursor) parts.push({ type: 'text', text: text.slice(cursor, match.index) })
    if (resolved.tooLarge !== undefined) {
      const { name, bytes, limit } = resolved.tooLarge
      parts.push({
        type: 'text',
        text: `[Media ${JSON.stringify(name)} is ${String(bytes)} bytes, above the ${String(limit)} bytes this route can send inline, so it was not attached. Ask the user to trim the file before resending.]`,
      })
      cursor = match.index + match[0].length
      changed = true
      info.refused.push({ name, bytes, limit })
      continue
    }
    const digest = resolved.summary?.sha256
    if (digest !== undefined) {
      info.seen ??= new Set()
      if (info.seen.has(digest)) {
        cursor = match.index + match[0].length
        changed = true
        continue
      }
      info.seen.add(digest)
    }
    parts.push(...resolved.parts)
    cursor = match.index + match[0].length
    changed = true
    info.media.push(resolved.summary)
  }
  if (!changed) return undefined
  if (cursor < text.length) parts.push({ type: 'text', text: text.slice(cursor) })
  return parts
}

/** Replace every media mention inside one text value with native parts. */
async function rewriteMentions(settings, media, text, info, origin, cwd) {
  if (!text.includes('@')) return undefined
  const matches = [...text.matchAll(MENTION)]
  if (matches.length === 0) return undefined
  const parts = []
  let cursor = 0
  let changed = false
  for (const match of matches) {
    let raw = match[1] ?? match[2] ?? ''
    let end = match.index + match[0].length
    if (match[1] === undefined) {
      // A bare mention followed by prose punctuation; the punctuation stays in the text.
      const trimmed = raw.replace(MENTION_TRAILING, '')
      if (trimmed !== raw) {
        end -= raw.length - trimmed.length
        raw = trimmed
      }
    }
    raw = raw.trim()
    if (raw === '') continue
    const candidate = mentionPath(cwd, raw)
    if (candidate === undefined) {
      info.unresolved += 1
      continue
    }
    let resolved
    try {
      resolved = await resolveStored(settings, media, { displayName: basename(candidate), path: candidate }, origin)
    } catch {
      resolved = undefined
    }
    if (resolved === undefined) continue
    if (match.index > cursor) parts.push({ type: 'text', text: text.slice(cursor, match.index) })
    if (resolved.tooLarge !== undefined) {
      const { name, bytes, limit } = resolved.tooLarge
      parts.push({
        type: 'text',
        text: `[Media ${JSON.stringify(name)} is ${String(bytes)} bytes, above the ${String(limit)} bytes this route can send inline, so it was not attached. Ask the user to trim the file before resending.]`,
      })
      cursor = end
      changed = true
      info.refused.push({ name, bytes, limit })
      continue
    }
    const digest = resolved.summary?.sha256
    if (digest !== undefined) {
      info.seen ??= new Set()
      if (info.seen.has(digest)) {
        cursor = end
        changed = true
        continue
      }
      info.seen.add(digest)
    }
    parts.push(...resolved.parts)
    cursor = end
    changed = true
    info.media.push(resolved.summary)
  }
  if (!changed) return undefined
  if (cursor < text.length) parts.push({ type: 'text', text: text.slice(cursor) })
  return parts
}

/** Rewrite the chat body in place; reports whether anything changed. */
async function rewriteBody(settings, media, body, info, origin) {
  if (body === null || typeof body !== 'object' || !Array.isArray(body.messages)) return false
  // Enabling native media is an explicit opt-in per saved model. With no
  // selection the route rewrites nothing, so a model that does not support it
  // can never be switched on in the background.
  const allow = Array.isArray(settings.models) ? settings.models : []
  if (allow.length === 0) return false
  if (typeof body.model === 'string' && !allow.includes(body.model)) return false
  const cwd = findCwd(body.messages)
  let changed = false
  for (const message of body.messages) {
    if (message === null || typeof message !== 'object') continue
    const isUser = message.role === 'user'
    if (!isUser && message.role !== 'tool') continue
    const { content } = message
    if (typeof content === 'string') {
      const parts = await rewriteContent(settings, media, content, info, origin, isUser ? cwd : undefined, isUser)
      if (parts !== undefined) {
        message.content = parts
        changed = true
      }
      continue
    }
    if (!Array.isArray(content)) continue
    const next = []
    let local = false
    for (const part of content) {
      if (part !== null && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') {
        const parts = await rewriteContent(settings, media, part.text, info, origin, isUser ? cwd : undefined, isUser)
        if (parts !== undefined) {
          next.push(...parts)
          local = true
          continue
        }
      }
      next.push(part)
    }
    if (local) {
      message.content = next
      changed = true
    }
  }
  if (changed) {
    const hasHint = body.messages.some((message) => message !== null && typeof message === 'object'
      && typeof message.content === 'string' && message.content.includes(MEDIA_HINT_MARKER))
    if (!hasHint) {
      body.messages.unshift({ role: 'system', content: mediaHint(settings) })
      info.hint = true
    }
  }
  return changed
}

/** Apply the file-handle rewrite, then (for user text) the mention rewrite. */
async function rewriteContent(settings, media, text, info, origin, cwd, allowMentions) {
  const afterHandles = await rewriteText(settings, media, text, info, origin)
  const source = afterHandles ?? [{ type: 'text', text }]
  const next = []
  let changed = afterHandles !== undefined
  for (const part of source) {
    if (allowMentions && part !== null && typeof part === 'object' && part.type === 'text' && typeof part.text === 'string') {
      const mentionParts = await rewriteMentions(settings, media, part.text, info, origin, cwd)
      if (mentionParts !== undefined) {
        next.push(...mentionParts)
        changed = true
        continue
      }
    }
    next.push(part)
  }
  return changed ? next : undefined
}

/** Read a whole request body. */
function readAll(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => { chunks.push(chunk) })
    req.on('end', () => { resolve(Buffer.concat(chunks)) })
    req.on('error', reject)
  })
}

/** Headers that belong to this hop only and must not reach the upstream. */
const HOP_HEADERS = new Set(['host', 'content-length', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection'])

/** Forward one request and stream the upstream response back. */
function forward(settings, req, res, upstreamPath, body) {
  const target = new URL(settings.upstream)
  const options = {
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port === '' ? (target.protocol === 'https:' ? 443 : 80) : Number(target.port),
    method: req.method,
    path: `${target.pathname.replace(/\/$/, '')}${upstreamPath}`,
    headers: {},
  }
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined || HOP_HEADERS.has(key)) continue
    options.headers[key] = value
  }
  options.headers.host = target.host
  if (body !== undefined) options.headers['content-length'] = String(body.length)

  const send = target.protocol === 'https:' ? httpsRequest : httpRequest
  const upstream = send(options, (upstreamRes) => {
    const headers = {}
    for (const [key, value] of Object.entries(upstreamRes.headers)) {
      if (value === undefined || HOP_HEADERS.has(key)) continue
      headers[key] = value
    }
    res.writeHead(upstreamRes.statusCode ?? 502, headers)
    upstreamRes.pipe(res)
    upstreamRes.on('error', () => { res.destroy() })
  })
  upstream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: { message: `native-video upstream failed: ${error.message}`, type: 'upstream_error' } }))
  })
  res.on('close', () => { if (!res.writableEnded) upstream.destroy() })
  if (body === undefined) req.pipe(upstream)
  else upstream.end(body)
}

/** Serve one registered media file to the endpoint with range support. */
function serveMedia(settings, media, req, res, id) {
  const item = media.get(id)
  const now = Date.now()
  for (const [key, value] of media) if (value.expires <= now) media.delete(key)
  if (item === undefined || item.expires <= now) {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'unknown or expired media id' }))
    return
  }
  item.expires = now + settings.mediaTtlMs
  let range
  const header = req.headers.range
  if (typeof header === 'string') {
    const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
    if (match !== null) {
      const start = match[1] === '' ? 0 : Number(match[1])
      const end = match[2] === '' ? item.bytes - 1 : Math.min(Number(match[2]), item.bytes - 1)
      if (Number.isFinite(start) && start <= end && start < item.bytes) range = { start, end }
    }
  }
  if (range === undefined) {
    res.writeHead(200, {
      'content-type': item.mediaType,
      'content-length': String(item.bytes),
      'accept-ranges': 'bytes',
      'cache-control': 'no-store',
    })
    if (req.method === 'HEAD') { res.end(); return }
    createReadStream(item.path).on('error', () => res.destroy()).pipe(res)
    return
  }
  res.writeHead(206, {
    'content-type': item.mediaType,
    'content-length': String(range.end - range.start + 1),
    'content-range': `bytes ${String(range.start)}-${String(range.end)}/${String(item.bytes)}`,
    'accept-ranges': 'bytes',
    'cache-control': 'no-store',
  })
  if (req.method === 'HEAD') { res.end(); return }
  createReadStream(item.path, { start: range.start, end: range.end }).on('error', () => res.destroy()).pipe(res)
}

/** Content-part shape of a request body, safe to log. */
function summarize(body) {
  if (body === null || typeof body !== 'object' || !Array.isArray(body.messages)) return { messages: [] }
  return {
    messages: body.messages.map((message) => ({
      role: message?.role,
      content: typeof message?.content === 'string'
        ? [`text(${String(message.content.length)})`]
        : Array.isArray(message?.content)
          ? message.content.map((part) => String(part?.type))
          : [],
    })),
    stream: body.stream === true,
  }
}

/** One route handler for the whole prefix: media reads, proxying, rewriting. */
function createHandler(ctx, settings, media) {
  return async function handler(req, res) {
    try {
      const url = req.url === undefined ? '/' : req.url
      const pathname = url.split('?')[0] ?? '/'
      const apiPrefix = settings.pathPrefix === '/' ? '' : settings.pathPrefix
      const candidates = [apiPrefix, PANEL_PREFIX]
        .filter((value) => typeof value === 'string' && value !== '')
        .sort((a, b) => b.length - a.length)
      const matched = candidates.find((value) => pathname === value || pathname.startsWith(`${value}/`))
      const prefix = matched ?? ''
      const rest = prefix === '' ? pathname : pathname.slice(prefix.length)
      const upstreamPath = prefix === '' ? url : (url.slice(prefix.length) === '' ? '/' : url.slice(prefix.length))
      if (rest === '/settings/reset') {
        await handleReset(ctx, settings, req, res)
        return
      }
      if (rest === '/settings/test') {
        await handleTest(settings, req, res)
        return
      }
      if (rest === '/settings') {
        await handleSettings(ctx, settings, req, res)
        return
      }
      if (rest.startsWith('/media/')) {
        serveMedia(settings, media, req, res, rest.slice('/media/'.length))
        return
      }
      const origin = `http://${typeof req.headers.host === 'string' && req.headers.host !== '' ? req.headers.host : '127.0.0.1:51501'}`
      const isChat = req.method === 'POST' && /\/chat\/completions$/.test(rest)
      if (!isChat) {
        forward(settings, req, res, upstreamPath, undefined)
        return
      }
      const raw = await readAll(req)
      let body
      try {
        body = JSON.parse(raw.toString('utf8'))
      } catch {
        forward(settings, req, res, upstreamPath, raw)
        return
      }
      const info = { media: [], refused: [], unmatched: 0, unresolved: 0, seen: new Set() }
      let changed = false
      try {
        changed = await rewriteBody(settings, media, body, info, origin)
      } catch (error) {
        log(settings, { kind: 'rewrite-error', message: error instanceof Error ? error.message : String(error) })
      }
      const outgoing = changed ? Buffer.from(JSON.stringify(body), 'utf8') : raw
      if (changed || info.unmatched > 0 || info.unresolved > 0) {
        log(settings, {
          kind: 'request',
          path: pathname,
          model: typeof body.model === 'string' ? body.model : undefined,
          media: info.media,
          refused: info.refused,
          unmatched: info.unmatched,
          unresolved: info.unresolved,
          hint: info.hint === true,
          forwardedParts: summarize(body),
        })
        if (settings.debugDump) {
          try { writeFileSync(join(settings.logFile, '..', 'native-video-last-request.json'), JSON.stringify(summarize(body), null, 2), 'utf8') } catch { /* diagnostic only */ }
        }
      }
      forward(settings, req, res, upstreamPath, outgoing)
    } catch (error) {
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ error: { message: error instanceof Error ? error.message : String(error) } }))
      } else {
        res.destroy()
      }
    }
  }
}

/** Register the standalone loopback route and the panel route. */
export function apply(ctx) {
  const settings = loadSettings()
  const media = new Map()
  const handler = createHandler(ctx, settings, media)
  listener = { server: null, host: null, port: null, handler, settings }
  ctx.effect(() => {
    void openListener(settings.listenHost, settings.listenPort).catch((error) => {
      log(settings, { kind: 'listen-error', message: error instanceof Error ? error.message : String(error) })
    })
    return () => {
      const server = listener.server
      listener = { server: null, host: null, port: null, handler: null, settings: null }
      standalone = { port: null, host: null }
      if (server !== null) {
        try { server.closeAllConnections?.() } catch { /* ignore */ }
        server.close()
      }
    }
  }, 'native-video: standalone listener')
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PANEL_PREFIX,
    handler,
  }), 'native-video: panel route')
  log(settings, {
    kind: 'start',
    pathPrefix: settings.pathPrefix,
    upstream: settings.upstream,
    listenPort: settings.listenPort,
    maxInlineBytes: settings.maxInlineBytes,
    mediaPartTypes: settings.mediaPartTypes,
    // Keep the home directory out of the log; the location is always
    // $DSH_HOME/native-video/settings.json.
    settingsFile: 'native-video/settings.json',
  })
}

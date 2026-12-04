/**
 * Settings panel for the native-media proxy, rendered under each pi-ai
 * provider card. It stays collapsed to a single row (the shipped Text/Image
 * controls are untouched); "Details" reveals the format checklist, a custom
 * extension box, and the size limit, all saved over the loopback route.
 */
window.__ModuleLoader__.load({
  id: 'dsh-native-video',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'native-video'
    const SETTINGS_URL = '/plugin/native-video/settings'
    const MIB = 1024 * 1024

    const DICTIONARIES = {
      en: {
        title: 'Native media input',
        subtitle: 'Formats this plug-in route sends as native content parts.',
        details: 'Details',
        collapse: 'Collapse',
        detailsHint: 'click to open the settings panel',
        videoType: 'video',
        audioType: 'audio',
        route: 'Provider Base URL',
        copy: 'Copy',
        copied: 'Copied',
        video: 'Video formats',
        audio: 'Audio formats',
        audioUnsupported: 'The endpoint reports audio: false, so audio cannot be sent yet.',
        audioUnknown: 'Could not read the endpoint capabilities; audio is untested here.',
        customLabel: 'Custom extension',
        customPlaceholder: 'e.g. m2t, vob',
        newCategory: 'New category',
        createCategory: 'Create',
        deleteCategory: 'Delete category',
        categoryNamePlaceholder: 'category name',
        portDetected: 'Detected {url} ({model}); saved as the upstream. Base URL copied.',
        applyPort: 'Apply',
        portInvalid: 'Port must be an integer between 1024 and 65535.',
        hostInvalid: 'Host must be localhost or an IP address.',
        urlInvalid: 'Enter a valid http URL.',
        pathFixed: 'The path must stay {path} (it is the plug-in route).',
        pathEditableNote: 'The path is editable too; the provider must use exactly the URL shown here.',
        customNamePlaceholder: 'display name (optional)',
        customNames: 'Custom formats',
        remove: 'Remove',
        baseURLNote: 'This is the provider Base URL to paste above. It uses the fixed loopback port, so it survives a page-port change. Port detection only chooses the upstream endpoint.',
        standaloneDown: 'The fixed loopback port is not listening (maybe occupied); the URL falls back to the page origin and will change with it.',
        add: 'Add',
        upstream: 'Upstream endpoint',
        upstreamsLabel: 'Saved upstream endpoints',
        upstreamPlaceholder: 'http://127.0.0.1:8086',
        addUpstream: 'Add',
        upstreamInvalid: 'Enter a valid http(s) URL.',
        noUpstream: 'No upstream endpoint yet. Detect a local port or add a URL.',
        detect: 'Detect local ports',
        detecting: 'Probing…',
        portPlaceholder: 'port, e.g. 8086',
        detectPort: 'Detect this port',
        portDetect: 'Base URL via port',
        portMissing: 'Enter a port number first.',
        baseURLCopied: 'Base URL copied — paste it into the provider field.',
        portNotFound: 'No endpoint answered on that port (connection refused or not llama.cpp).',
        resetFormats: 'Reset formats',
        resetAll: 'Reset plug-in settings',
        resetConfirm: 'Click again to confirm',
        resetDone: 'Reset',
        test: 'Test connectivity',
        testMedia: 'Test a media file',
        testing: 'Testing…',
        testOk: 'OK in {ms} ms',
        testInference: 'inference {ms} ms',
        testFail: 'Failed: {message}',
        testAnswer: 'answer: {answer}',
        testNoFile: 'Choose a file first.',
        modelsLabel: 'Only these models',
        modelsHint: 'Only models saved on a provider that points at this route can be enabled. Leave all unchecked to disable rewriting.',
        modelsNone: 'No model is saved on a provider pointing at this route yet. Create a provider with this Base URL and save its models first.',
        videoUnsupported: 'The endpoint reports video: false; enabling a model would fail.',
        modelPlaceholder: 'model id',
        addModel: 'Add model',
        maxFile: 'Max file size',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        loading: 'Loading…',
        retry: 'Retry',
        loadFailed: 'Cannot reach the native-video route.',
        saveFailed: 'Save failed: {message}',
        outputNote: 'Max output tokens is the per-model field above; this plug-in does not cap output.',
        globalNote: 'These settings apply to every request routed through this plug-in.',
        videoOn: 'video: supported',
        videoOff: 'video: not reported',
        audioOn: 'audio: supported',
        audioOff: 'audio: not supported',
        textOn: 'text: supported',
        imageOn: 'image: supported',
        imageOff: 'image: not reported',
        unknown: 'capabilities unknown',
        collapsedHint: 'formats and size limit',
      },
      zh: {
        title: '原生媒体输入',
        subtitle: '本插件路由会把下列格式作为原生内容部件发给端点。',
        details: '详情',
        collapse: '收起',
        detailsHint: '请点击详情打开设置面板',
        videoType: '视频',
        audioType: '音频',
        route: '模型提供方 Base URL',
        copy: '复制',
        copied: '已复制',
        video: '视频格式',
        audio: '音频格式',
        audioUnsupported: '端点报告 audio: false，暂不能发送音频。',
        audioUnknown: '读取不到端点能力，音频未验证。',
        customLabel: '自定义后缀',
        customPlaceholder: '例如 m2t, vob',
        newCategory: '新建分类',
        createCategory: '新建',
        deleteCategory: '删除分类',
        categoryNamePlaceholder: '分类名称',
        portDetected: '检测成功：{url}（{model}）；已填入并保存为上游，Base URL 已复制。',
        applyPort: '应用',
        portInvalid: '端口必须是 1024-65535 之间的整数。',
        hostInvalid: '监听地址必须是 localhost 或 IP。',
        urlInvalid: '请输入合法的 http 地址。',
        pathFixed: '路径必须保持为 {path}（这是插件路由）。',
        pathEditableNote: '路径也可以改；provider 必须使用这里显示的完整地址。',
        customNamePlaceholder: '显示名称（可选）',
        customNames: '自定义格式',
        remove: '删除',
        baseURLNote: '这一行才是要填到 provider 的 Base URL。它使用固定的本机端口，页面端口变了也不会失效。端口探测只决定上游地址。',
        standaloneDown: '固定端口没有监听成功（可能被占用），地址会退回页面端口，并随页面端口变化。',
        add: '添加',
        upstream: '上游端点',
        upstreamsLabel: '已保存的上游端点',
        upstreamPlaceholder: 'http://127.0.0.1:8086',
        addUpstream: '添加',
        upstreamInvalid: '请输入合法的 http(s) 地址。',
        noUpstream: '还没有上游端点。可以探测本地端口，或手动添加 URL。',
        detect: '探测本地端口',
        detecting: '探测中…',
        portPlaceholder: '端口，例如 8086',
        detectPort: '检测这个端口',
        portDetect: '通过端口识别 Base URL',
        portMissing: '请先输入端口号。',
        baseURLCopied: 'Base URL 已复制，粘贴到 provider 的 Base URL 即可。',
        portNotFound: '该端口没有响应（连接被拒绝，或不是 llama.cpp 端点）。',
        resetFormats: '恢复默认格式',
        resetAll: '重置插件设置',
        resetConfirm: '再点一次确认',
        resetDone: '已重置',
        test: '测试连通性',
        testMedia: '测试媒体文件',
        testing: '测试中…',
        testOk: '成功，{ms} ms',
        testInference: '推理 {ms} ms',
        testFail: '失败：{message}',
        testAnswer: '回答：{answer}',
        testNoFile: '请先选择文件。',
        modelsLabel: '仅这些模型生效',
        modelsHint: '只有已保存到“指向本路由”的 provider 上的模型才能启用；全部不勾选 = 关闭改写。',
        modelsNone: '还没有任何模型保存到本路由。先把某个 provider 的 Base URL 指到本路由并保存模型。',
        videoUnsupported: '端点报告 video: false，启用模型也会失败。',
        modelPlaceholder: '模型 id',
        addModel: '添加模型',
        maxFile: '单文件上限',
        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        loading: '加载中…',
        retry: '重试',
        loadFailed: '连不上 native-video 路由。',
        saveFailed: '保存失败：{message}',
        outputNote: '“最大输出 token 数”是上方每个模型卡片自己的设置，插件不限制输出。',
        globalNote: '这些设置对所有经过本插件路由的请求生效。',
        videoOn: '视频：支持',
        videoOff: '视频：未报告',
        audioOn: '音频：支持',
        audioOff: '音频：不支持',
        textOn: '文本：支持',
        imageOn: '图片：支持',
        imageOff: '图片：未报告',
        unknown: '能力未知',
        collapsedHint: '格式与大小上限',
      },
    }

    const STYLES = `
.nv-panel { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-layer-2); font-family: var(--dsw-font-family); }
.nv-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.nv-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.nv-badge { font-size: 11px; padding: 1px 6px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.nv-badge[data-ok="true"] { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.nv-badge[data-ok="false"] { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.nv-link { margin-left: auto; background: none; border: none; color: var(--dsw-alias-brand-primary); font-size: 12px; cursor: pointer; padding: 2px 4px; }
.nv-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
.nv-label { min-width: 76px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nv-url { font-family: var(--dsw-font-mono, monospace); font-size: 11px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; padding: 3px 6px; word-break: break-all; }
.nv-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.nv-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; font-size: 12px; color: var(--dsw-alias-label-secondary); cursor: pointer; user-select: none; }
.nv-chip[data-on="true"] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-1); }
.nv-chip[data-disabled="true"] { opacity: 0.45; cursor: not-allowed; }
.nv-chip input { margin: 0; accent-color: var(--dsw-alias-brand-primary); }
.nv-chip-remove { margin-left: 2px; padding: 0 2px; color: var(--dsw-alias-state-error-primary); font-weight: 700; cursor: pointer; }
.nv-input { width: 96px; padding: 3px 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; }
.nv-input[data-wide="true"] { width: 150px; }
.nv-select { padding: 3px 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; }
.nv-button { padding: 3px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 12px; cursor: pointer; }
.nv-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.nv-button[data-primary="true"] { background: var(--dsw-alias-interactive-bg-hover-solid); border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); font-weight: 600; }
.nv-button[data-primary="true"]:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.nv-button:disabled { opacity: 0.5; cursor: default; }
.nv-status { font-size: 12px; color: var(--dsw-alias-label-caption); }
.nv-status[data-error="true"] { color: var(--dsw-alias-state-error-primary); }
.nv-note { margin-top: 8px; font-size: 11px; color: var(--dsw-alias-label-caption); }
.nv-note[data-error="true"] { color: var(--dsw-alias-state-error-primary); }
.nv-note[data-ok="true"] { color: var(--dsw-alias-state-success-primary); }
.nv-warn { font-size: 11px; color: var(--dsw-alias-state-warn-primary); }
`

    /** One selectable format chip; custom formats carry an inline remove button. */
    function FormatChip(props) {
      const { format, checked, disabled, onChange, onRemove, removeLabel } = props
      const input = h('input', {
        type: 'checkbox',
        checked,
        disabled,
        onChange: (event) => { onChange(event.target.checked) },
      })
      const remove = onRemove === undefined ? null : h('span', {
        role: 'button',
        tabIndex: 0,
        className: 'nv-chip-remove',
        title: removeLabel,
        'aria-label': removeLabel,
        onClick: (event) => {
          event.preventDefault()
          event.stopPropagation()
          onRemove()
        },
        onKeyDown: (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          event.stopPropagation()
          onRemove()
        },
      }, '×')
      return h('label', {
        className: 'nv-chip',
        'data-on': checked ? 'true' : 'false',
        'data-disabled': disabled ? 'true' : 'false',
        title: format.mime,
      }, input, h('span', null, format.label), remove)
    }

    /** The provider-card extension panel. */
    function NativeVideoPanel(props) {
      const t = props.t
      const [expanded, setExpanded] = React.useState(false)
      const [data, setData] = React.useState(null)
      const [selected, setSelected] = React.useState({})
      const [maxMiB, setMaxMiB] = React.useState(128)
      const [customText, setCustomText] = React.useState('')
      const [customKind, setCustomKind] = React.useState('video')
      const [customCategories, setCustomCategories] = React.useState([])
      const [categoryOf, setCategoryOf] = React.useState({})
      const [addCategoryId, setAddCategoryId] = React.useState('video')
      const [addFormatKind, setAddFormatKind] = React.useState('video')
      const [newCategoryName, setNewCategoryName] = React.useState('')
      const [mediaLabels, setMediaLabels] = React.useState({})
      const [upstream, setUpstream] = React.useState('')
      const [savedModels, setSavedModels] = React.useState([])
      const [models, setModels] = React.useState([])
      const [candidates, setCandidates] = React.useState(null)
      const [detecting, setDetecting] = React.useState(false)
      const [detectError, setDetectError] = React.useState(null)
      const [detectSuccess, setDetectSuccess] = React.useState(null)
      const [portText, setPortText] = React.useState('')
      const [baseURLText, setBaseURLText] = React.useState('')
      const [testing, setTesting] = React.useState(false)
      const [testResult, setTestResult] = React.useState(null)
      const [resetConfirm, setResetConfirm] = React.useState(null)
      const [status, setStatus] = React.useState('')
      const [loadError, setLoadError] = React.useState(null)
      const [saveError, setSaveError] = React.useState(null)
      const [saving, setSaving] = React.useState(false)
      const [copied, setCopied] = React.useState(false)
      const alive = React.useRef(true)
      const testFileRef = React.useRef(null)
      React.useEffect(() => () => { alive.current = false }, [])

      const load = React.useCallback(() => {
        setLoadError(null)
        fetch(SETTINGS_URL, { headers: { accept: 'application/json' } })
          .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${String(response.status)}`)
            return response.json()
          })
          .then((payload) => {
            if (!alive.current) return
            setData(payload)
            const next = {}
            for (const key of Object.keys(payload.mediaPartTypes ?? {})) next[key] = true
            setSelected(next)
            setMaxMiB(Math.max(1, Math.round((payload.maxInlineBytes ?? 128 * MIB) / MIB)))
            setMediaLabels(payload.mediaLabels !== null && typeof payload.mediaLabels === 'object' ? payload.mediaLabels : {})
            setUpstream(typeof payload.upstream === 'string' ? payload.upstream : '')
            setBaseURLText(typeof payload.routeBaseURL === 'string'
              ? payload.routeBaseURL
              : `http://127.0.0.1:${String(payload.listenPort ?? 8799)}${String(payload.pathPrefix ?? '')}/v1`)
            setSavedModels(Array.isArray(payload.savedModels) ? payload.savedModels : [])
            setModels(Array.isArray(payload.models) ? payload.models : [])
            setCustomCategories(Array.isArray(payload.customCategories) ? payload.customCategories : [])
            setCategoryOf(payload.categoryOf !== null && typeof payload.categoryOf === 'object' ? payload.categoryOf : {})
            setCandidates(null)
            setStatus('')
          })
          .catch((reason) => {
            if (alive.current) setLoadError(reason instanceof Error ? reason.message : String(reason))
          })
      }, [])

      React.useEffect(() => { load() }, [load])

      const capabilities = data === null ? null : data.capabilities
      const audioBlocked = capabilities !== null && capabilities.audio !== true
      const baseURL = data === null
        ? ''
        : (data.routeBaseURL ?? `${window.location.origin}${data.pathPrefix}/v1`)

      const toggle = (extension, on) => {
        setSelected((previous) => ({ ...previous, [extension]: on }))
        setStatus('')
      }

      const categoryKind = (id) => {
        if (id === 'audio') return 'audio'
        if (id === 'video') return 'video'
        return customCategories.find((category) => category.id === id)?.kind === 'audio' ? 'audio' : 'video'
      }

      const addCustom = () => {
        if (data === null) return
        const category = addCategoryId
        const kind = category === 'audio'
          ? 'audio'
          : category === 'video'
            ? 'video'
            : (addFormatKind === 'audio' ? 'audio' : 'video')
        const extensions = customText.split(/[,，\s]+/u).map((part) => part.replace(/^\./u, '').toLowerCase()).filter(Boolean)
        const formats = data.formats.slice()
        const nextSelected = { ...selected }
        const nextCategoryOf = { ...categoryOf }
        let added = 0
        for (const extension of extensions) {
          if (!/^[a-z0-9]{1,10}$/u.test(extension)) continue
          if (!formats.some((format) => format.extension === extension)) {
            formats.push({
              extension,
              mime: kind === 'video' ? 'video/mp4' : 'audio/wav',
              kind,
              label: extension.toUpperCase(),
              custom: true,
            })
          }
          nextSelected[extension] = true
          if (category !== 'video' && category !== 'audio') nextCategoryOf[extension] = category
          added += 1
        }
        if (added === 0) return
        setData({ ...data, formats })
        setSelected(nextSelected)
        setCategoryOf(nextCategoryOf)
        setCustomText('')
      }

      const createCategory = () => {
        const name = newCategoryName.trim()
        if (name === '') return
        const id = `c${Date.now().toString(36)}`
        setCustomCategories([...customCategories, { id, name: name.slice(0, 40) }])
        setAddCategoryId(id)
        setNewCategoryName('')
      }

      const deleteCategory = (id) => {
        if (data === null) return
        const formats = data.formats.filter((format) => (categoryOf[format.extension] ?? (format.kind === 'video' ? 'video' : 'audio')) === id)
        setCustomCategories(customCategories.filter((category) => category.id !== id))
        setData({ ...data, formats: data.formats.filter((format) => !formats.includes(format)) })
        setSelected((previous) => {
          const next = { ...previous }
          for (const format of formats) delete next[format.extension]
          return next
        })
        setCategoryOf((previous) => {
          const next = { ...previous }
          for (const format of formats) delete next[format.extension]
          return next
        })
        if (addCategoryId === id) setAddCategoryId('video')
      }

      const removeCustom = (extension) => {
        if (data === null) return
        setData({ ...data, formats: data.formats.filter((format) => format.extension !== extension) })
        setSelected((previous) => {
          const next = { ...previous }
          delete next[extension]
          return next
        })
        setCategoryOf((previous) => {
          const next = { ...previous }
          delete next[extension]
          return next
        })
      }

      const applyPort = () => {
        let url
        try {
          url = new URL(baseURLText.trim())
        } catch {
          setDetectError(t('urlInvalid'))
          return
        }
        if (url.protocol !== 'http:') {
          setDetectError(t('urlInvalid'))
          return
        }
        const port = Number(url.port === '' ? 80 : url.port)
        if (!Number.isInteger(port) || port < 1024 || port > 65535) {
          setDetectError(t('portInvalid'))
          return
        }
        if (url.hostname === '') {
          setDetectError(t('hostInvalid'))
          return
        }
        const path = url.pathname.replace(/\/$/u, '')
        const prefix = path === '/v1' ? '' : path.endsWith('/v1') ? path.slice(0, -3) : (path === '/' ? '' : path)
        setDetectError(null)
        setDetectSuccess(null)
        save(undefined, port, url.hostname, prefix)
      }

      const detectPort = () => {
        const port = portText.trim()
        if (!/^\d{1,5}$/u.test(port)) {
          setDetectError(t('portMissing'))
          return
        }
        setDetecting(true)
        setDetectError(null)
        setDetectSuccess(null)
        setSaveError(null)
        fetch(`${SETTINGS_URL}?port=${port}`, { headers: { accept: 'application/json' } })
          .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${String(response.status)}`)
            return response.json()
          })
          .then((payload) => {
            if (!alive.current) return
            if (payload.portResult) {
              setUpstream(payload.portResult.url)
              setCandidates([payload.portResult])
              setDetectSuccess(t('portDetected', {
                url: payload.portResult.url,
                model: payload.portResult.model ?? '',
              }))
              navigator.clipboard.writeText(baseURL).catch(() => {})
              save(payload.portResult.url)
            } else {
              setDetectError(t('portNotFound'))
            }
          })
          .catch((reason) => {
            if (alive.current) setDetectError(reason instanceof Error ? reason.message : String(reason))
          })
          .finally(() => { if (alive.current) setDetecting(false) })
      }

      const runTest = (file) => {
        setTesting(true)
        setTestResult(null)
        setSaveError(null)
        const send = (body) => fetch(`${SETTINGS_URL}/test`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
          .then(async (response) => ({ httpOk: response.ok, payload: await response.json().catch(() => ({})) }))
          .then(({ httpOk, payload }) => {
            if (!alive.current) return
            setTestResult({ ...payload, ok: payload.ok === true && httpOk })
          })
          .catch((reason) => {
            if (alive.current) setTestResult({ ok: false, error: reason instanceof Error ? reason.message : String(reason) })
          })
          .finally(() => { if (alive.current) setTesting(false) })
        if (file === null || file === undefined) {
          send({})
          return
        }
        const reader = new FileReader()
        reader.onload = () => {
          const dataUrl = String(reader.result ?? '')
          const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
          const name = file.name === '' ? 'test.bin' : file.name
          const extension = (name.split('.').pop() ?? '').toLowerCase()
          const kind = /^(mp3|wav|m4a|ogg|opus|flac|aac)$/u.test(extension)
            ? 'audio'
            : /^(png|jpe?g|webp|gif)$/u.test(extension) ? 'image' : 'video'
          send({ name, data: base64, kind })
        }
        reader.onerror = () => {
          if (!alive.current) return
          setTestResult({ ok: false, error: 'file read failed' })
          setTesting(false)
        }
        reader.readAsDataURL(file)
      }

      const reset = (scope) => {
        if (resetConfirm !== scope) {
          setResetConfirm(scope)
          setTimeout(() => { if (alive.current) setResetConfirm(null) }, 4000)
          return
        }
        setResetConfirm(null)
        setSaving(true)
        setSaveError(null)
        fetch(`${SETTINGS_URL}/reset`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ scope }),
        })
          .then(async (response) => {
            const payload = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(payload.error ?? `HTTP ${String(response.status)}`)
            return payload
          })
          .then(() => {
            if (!alive.current) return
            load()
            setStatus(t('resetDone'))
          })
          .catch((reason) => {
            if (alive.current) setSaveError(reason instanceof Error ? reason.message : String(reason))
          })
          .finally(() => { if (alive.current) setSaving(false) })
      }

      const detect = () => {
        setDetecting(true)
        setSaveError(null)
        fetch(`${SETTINGS_URL}?detect=1`, { headers: { accept: 'application/json' } })
          .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${String(response.status)}`)
            return response.json()
          })
          .then((payload) => {
            if (!alive.current) return
            const list = Array.isArray(payload.candidates) ? payload.candidates : []
            setCandidates(list)
            if (upstream === '' && list.length > 0) setUpstream(list[0].url)
          })
          .catch((reason) => {
            if (alive.current) setSaveError(reason instanceof Error ? reason.message : String(reason))
          })
          .finally(() => { if (alive.current) setDetecting(false) })
      }

      const toggleModel = (id) => {
        setModels((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id])
        setStatus('')
      }

      const save = (upstreamOverride, listenPortOverride, listenHostOverride, pathPrefixOverride) => {
        if (data === null) return
        // A bare `onClick: save` would pass the event here; accept only real overrides.
        const upstreamValue = typeof upstreamOverride === 'string' ? upstreamOverride : upstream
        const portValue = typeof listenPortOverride === 'number' ? listenPortOverride : undefined
        const hostValue = typeof listenHostOverride === 'string' ? listenHostOverride : undefined
        const prefixValue = typeof pathPrefixOverride === 'string' ? pathPrefixOverride : undefined
        const mediaPartTypes = {}
        for (const format of data.formats) {
          if (selected[format.extension] !== true) continue
          mediaPartTypes[format.extension] = format.kind === 'video' ? 'video_url' : 'input_audio'
        }
        const mib = Number.isFinite(maxMiB) && maxMiB >= 1 ? Math.round(maxMiB) : 128
        let encoded
        try {
          encoded = JSON.stringify({
            mediaPartTypes,
            mediaLabels,
            customCategories,
            categoryOf,
            maxInlineBytes: mib * MIB,
            maxMediaBytes: mib * MIB,
            models,
            upstream: upstreamValue,
            ...(portValue === undefined ? {} : { listenPort: portValue }),
            ...(hostValue === undefined ? {} : { listenHost: hostValue }),
            ...(prefixValue === undefined ? {} : { pathPrefix: prefixValue }),
          })
        } catch (error) {
          setSaveError(error instanceof Error ? error.message : String(error))
          return
        }
        setSaving(true)
        setStatus('')
        setSaveError(null)
        fetch(SETTINGS_URL, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: encoded,
        })
          .then(async (response) => {
            const payload = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(payload.error ?? `HTTP ${String(response.status)}`)
            return payload
          })
          .then((payload) => {
            if (!alive.current) return
            setData(payload)
            setBaseURLText(typeof payload.routeBaseURL === 'string' ? payload.routeBaseURL : baseURLText)
            setStatus(t('saved'))
          })
          .catch((reason) => {
            if (!alive.current) return
            setSaveError(reason instanceof Error ? reason.message : String(reason))
          })
          .finally(() => { if (alive.current) setSaving(false) })
      }

      const copy = () => {
        navigator.clipboard.writeText(baseURL).then(() => {
          if (!alive.current) return
          setCopied(true)
          setTimeout(() => { if (alive.current) setCopied(false) }, 1500)
        }, () => {})
      }

      const badge = (ok, keyOn, keyOff) => h('span', {
        className: 'nv-badge',
        'data-ok': ok === null ? 'unknown' : ok ? 'true' : 'false',
      }, ok === null ? t('unknown') : ok ? t(keyOn) : t(keyOff))

      const header = h('div', { className: 'nv-head' },
        h('span', { className: 'nv-title' }, t('title')),
        badge(true, 'textOn', 'textOn'),
        badge(capabilities === null ? null : capabilities.vision, 'imageOn', 'imageOff'),
        badge(capabilities === null ? null : capabilities.video, 'videoOn', 'videoOff'),
        badge(capabilities === null ? null : capabilities.audio, 'audioOn', 'audioOff'),
        h('button', {
          className: 'nv-link',
          type: 'button',
          onClick: () => {
            const next = !expanded
            setExpanded(next)
            if (next) load()
          },
        }, expanded ? t('collapse') : `${t('details')} · ${t('detailsHint')}`))

      let body = null
      if (expanded) {
        if (loadError !== null) {
          body = h('div', null,
            h('div', { className: 'nv-status', 'data-error': 'true' }, `${t('loadFailed')} ${loadError}`),
            h('button', { className: 'nv-button', type: 'button', onClick: load }, t('retry')))
        } else if (data === null) {
          body = h('div', { className: 'nv-status' }, t('loading'))
        } else {
          const categoryList = [
            { id: 'video', name: t('video'), kind: 'video', builtin: true },
            { id: 'audio', name: t('audio'), kind: 'audio', builtin: true },
            ...customCategories.map((category) => ({ ...category, builtin: false })),
          ]
          const categoryIdOf = (format) => categoryOf[format.extension] ?? (format.kind === 'video' ? 'video' : 'audio')
          const formatsOf = (id) => data.formats.filter((format) => categoryIdOf(format) === id)
          const rows = []

          rows.push(h('div', { className: 'nv-row', key: 'portDetect' },
            h('span', { className: 'nv-label' }, t('portDetect')),
            h('input', {
              className: 'nv-input',
              type: 'text',
              value: portText,
              placeholder: t('portPlaceholder'),
              onChange: (event) => { setPortText(event.target.value) },
            }),
            h('button', { className: 'nv-button', type: 'button', disabled: detecting, onClick: detectPort },
              detecting ? t('detecting') : t('detectPort'))))

          if (detectError !== null) {
            rows.push(h('div', { className: 'nv-note', 'data-error': 'true', key: 'detectError' }, detectError))
          }
          if (detectSuccess !== null) {
            rows.push(h('div', { className: 'nv-note', 'data-ok': 'true', key: 'detectSuccess' }, detectSuccess))
          }

          rows.push(h('div', { className: 'nv-row', key: 'route' },
            h('span', { className: 'nv-label' }, t('route')),
            h('input', {
              className: 'nv-input',
              style: { flex: '1 1 320px', minWidth: '0' },
              type: 'text',
              value: baseURLText,
              onChange: (event) => { setBaseURLText(event.target.value) },
            }),
            h('button', { className: 'nv-button', type: 'button', onClick: copy }, copied ? t('copied') : t('copy')),
            h('button', { className: 'nv-button', type: 'button', disabled: saving, onClick: applyPort }, t('applyPort'))))

          rows.push(h('div', { className: 'nv-note', key: 'baseURLNote' }, t('baseURLNote')))
          rows.push(h('div', { className: 'nv-note', key: 'pathEditableNote' }, t('pathEditableNote')))
          if (data.standalone === false) {
            rows.push(h('div', { className: 'nv-warn', key: 'standaloneDown' }, t('standaloneDown')))
          }

          for (const category of categoryList) {
            const formats = formatsOf(category.id)
            const hasAudio = formats.some((format) => format.kind === 'audio')
            const header = [h('span', { className: 'nv-label', key: 'label' }, category.name)]
            if (!category.builtin) {
              header.push(h('button', {
                key: 'delete',
                className: 'nv-button',
                type: 'button',
                onClick: () => { deleteCategory(category.id) },
              }, t('deleteCategory')))
            }
            rows.push(h('div', { className: 'nv-row', key: `category-${category.id}` },
              ...header,
              h('div', { className: 'nv-chips' }, formats.map((format) => h(FormatChip, {
                key: format.extension,
                format: { ...format, label: mediaLabels[format.extension] ?? format.label },
                checked: selected[format.extension] === true,
                disabled: format.kind === 'audio' && audioBlocked,
                onChange: (on) => toggle(format.extension, on),
                onRemove: format.custom === true ? () => { removeCustom(format.extension) } : undefined,
                removeLabel: t('remove'),
              }))),
              hasAudio
                ? h('span', { className: 'nv-warn' }, audioBlocked ? t('audioUnsupported') : capabilities === null ? t('audioUnknown') : '')
                : null))
          }

          rows.push(h('div', { className: 'nv-row', key: 'newCategory' },
            h('span', { className: 'nv-label' }, t('newCategory')),
            h('input', {
              className: 'nv-input',
              'data-wide': 'true',
              type: 'text',
              value: newCategoryName,
              placeholder: t('categoryNamePlaceholder'),
              onChange: (event) => { setNewCategoryName(event.target.value) },
            }),
            h('button', { className: 'nv-button', type: 'button', onClick: createCategory }, t('createCategory'))))

          rows.push(h('div', { className: 'nv-row', key: 'custom' },
            h('span', { className: 'nv-label' }, t('customLabel')),
            h('input', {
              className: 'nv-input',
              'data-wide': 'true',
              type: 'text',
              value: customText,
              placeholder: t('customPlaceholder'),
              onChange: (event) => { setCustomText(event.target.value) },
            }),
            h('select', {
              className: 'nv-select',
              value: addCategoryId,
              onChange: (event) => { setAddCategoryId(event.target.value) },
            }, categoryList.map((category) => h('option', { key: category.id, value: category.id }, category.name))),
            addCategoryId === 'video' || addCategoryId === 'audio'
              ? null
              : h('select', {
                className: 'nv-select',
                value: addFormatKind,
                onChange: (event) => { setAddFormatKind(event.target.value) },
              },
                h('option', { value: 'video' }, t('videoType')),
                h('option', { value: 'audio' }, t('audioType'))),
            h('button', { className: 'nv-button', type: 'button', onClick: addCustom }, t('add'))))

          rows.push(h('div', { className: 'nv-row', key: 'upstream' },
            h('span', { className: 'nv-label' }, t('upstream')),
            h('input', {
              className: 'nv-input',
              'data-wide': 'true',
              type: 'text',
              value: upstream,
              placeholder: t('upstreamPlaceholder'),
              onChange: (event) => { setUpstream(event.target.value) },
            }),
            h('button', {
              className: 'nv-button',
              type: 'button',
              disabled: detecting,
              onClick: detect,
            }, detecting ? t('detecting') : t('detect'))))

          if (candidates !== null && candidates.length > 0) {
            rows.push(h('div', { className: 'nv-row', key: 'candidates' },
              h('span', { className: 'nv-label' }, ''),
              h('div', { className: 'nv-chips' }, candidates.map((candidate) => h('button', {
                key: candidate.url,
                className: 'nv-button',
                type: 'button',
                title: candidate.url,
                onClick: () => { setUpstream(candidate.url); setSaveError(null) },
              }, `${candidate.url.replace('http://127.0.0.1:', ':')} ${candidate.model ?? ''}${candidate.video ? ' ✓' : ''}`)))))
          }

          const videoBlocked = capabilities !== null && capabilities.video !== true
          rows.push(h('div', { className: 'nv-row', key: 'models' },
            h('span', { className: 'nv-label' }, t('modelsLabel')),
            savedModels.length === 0
              ? h('span', { className: 'nv-warn' }, t('modelsNone'))
              : h('div', { className: 'nv-chips' }, savedModels.map((model) => h('label', {
                key: `${model.provider}:${model.id}`,
                className: 'nv-chip',
                'data-on': models.includes(model.id) ? 'true' : 'false',
                'data-disabled': videoBlocked ? 'true' : 'false',
                title: `${model.provider} · ${model.id}${model.input.length > 0 ? ` (${model.input.join(',')})` : ''}`,
              },
                h('input', {
                  type: 'checkbox',
                  checked: models.includes(model.id),
                  disabled: videoBlocked,
                  onChange: () => { toggleModel(model.id) },
                }),
                h('span', null, model.id))))))

          rows.push(h('div', { className: 'nv-note', key: 'modelsHint' }, t('modelsHint')))
          if (videoBlocked) rows.push(h('div', { className: 'nv-note', key: 'modelWarn' }, t('videoUnsupported')))

          rows.push(h('div', { className: 'nv-row', key: 'size' },
            h('span', { className: 'nv-label' }, t('maxFile')),
            h('input', {
              className: 'nv-input',
              type: 'number',
              min: 1,
              max: 2048,
              value: maxMiB,
              onChange: (event) => { setMaxMiB(Number(event.target.value)); setStatus('') },
            }),
            h('span', { className: 'nv-status' }, 'MiB')))

          rows.push(h('div', { className: 'nv-row', key: 'actions' },
            h('button', {
              className: 'nv-button',
              'data-primary': 'true',
              type: 'button',
              disabled: saving,
              onClick: () => { save() },
            }, saving ? t('saving') : t('save')),
            h('span', { className: 'nv-status', 'data-error': saveError !== null ? 'true' : 'false' },
              saveError !== null ? t('saveFailed', { message: saveError }) : status)))

          rows.push(h('div', { className: 'nv-row', key: 'test' },
            h('button', {
              className: 'nv-button',
              type: 'button',
              disabled: testing,
              onClick: () => { runTest(null) },
            }, testing ? t('testing') : t('test')),
            h('input', {
              ref: testFileRef,
              type: 'file',
              style: { display: 'none' },
              onChange: () => {
                const file = testFileRef.current && testFileRef.current.files && testFileRef.current.files[0]
                if (file) runTest(file)
              },
            }),
            h('button', {
              className: 'nv-button',
              type: 'button',
              disabled: testing,
              onClick: () => { if (testFileRef.current) testFileRef.current.click() },
            }, t('testMedia'))))

          if (testResult !== null) {
            rows.push(h('div', {
              className: 'nv-note',
              key: 'testResult',
              'data-error': testResult.ok === true ? 'false' : 'true',
            }, testResult.ok === true
              ? [
                t('testOk', { ms: testResult.latencyMs }),
                testResult.inference ? t('testInference', { ms: testResult.inference.latencyMs }) : '',
                testResult.answer ? t('testAnswer', { answer: testResult.answer }) : '',
                testResult.inference && testResult.inference.answer
                  ? t('testAnswer', { answer: testResult.inference.answer })
                  : '',
              ].filter(Boolean).join(' · ')
              : t('testFail', { message: testResult.error ?? `HTTP ${String(testResult.status ?? '?')}` })))
          }

          rows.push(h('div', { className: 'nv-row', key: 'reset' },
            h('button', {
              className: 'nv-button',
              type: 'button',
              disabled: saving,
              onClick: () => { reset('formats') },
            }, resetConfirm === 'formats' ? t('resetConfirm') : t('resetFormats')),
            h('button', {
              className: 'nv-button',
              type: 'button',
              disabled: saving,
              onClick: () => { reset('all') },
            }, resetConfirm === 'all' ? t('resetConfirm') : t('resetAll'))))

          rows.push(h('div', { className: 'nv-note', key: 'note1' }, t('globalNote')))
          rows.push(h('div', { className: 'nv-note', key: 'note2' }, t('outputNote')))
          body = h('div', null, rows)
        }
      }

      return h('div', { className: 'nv-panel' },
        h('style', null, STYLES),
        header,
        body)
    }

    /** Register the dictionaries and the page-bottom settings panel. */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'native-video: dictionaries')
      ctx.slots.inject('settings.models.footer', () => ctx.slots.register({
        name: 'settings.models.footer',
        id: 'native-video',
        order: 10,
        locale: NS,
      }, NativeVideoPanel))
    }

    return { inject: ['slots', 'locale'], apply }
  },
})

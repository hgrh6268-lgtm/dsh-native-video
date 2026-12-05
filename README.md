<div align="center">

<img src="icon.svg" width="88" height="88" alt="dsh-native-video icon">

# dsh-native-video

**Native video input for DeepSeek Harness.**

Send an attached video to any OpenAI-compatible multimodal endpoint as a real
`video_url` content part — no frame sampling, no transcription, no re-encoding.

[![Release](https://img.shields.io/github/v/release/hgrh6268-lgtm/dsh-native-video?style=flat-square&label=release)](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest)
[![License](https://img.shields.io/github/license/hgrh6268-lgtm/dsh-native-video?style=flat-square)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-2F6FED?style=flat-square)](https://github.com/hgrh6268-lgtm/dsh-native-video#compatibility)
[![CI](https://img.shields.io/github/actions/workflow/status/hgrh6268-lgtm/dsh-native-video/ci.yml?style=flat-square&label=CI)](https://github.com/hgrh6268-lgtm/dsh-native-video/actions/workflows/ci.yml)

[中文说明](README.zh-CN.md) · [Download](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest) · [Install](#install) · [Troubleshooting](#troubleshooting)

</div>

---

## What it does

DSH's chat protocol carries text and images. A local model served by llama.cpp
with a video-capable `mmproj` can decode video, but DSH would hand it a file-path
text handle instead. This plug-in puts a loopback pass-through between the
shipped pi-ai adapter and your endpoint: it rewrites the outgoing request,
replaces the handle with a native `video_url` part, and streams the answer back
untouched. The endpoint's own vision encoder sees the video.

```text
DSH composer                dsh-native-video                 your endpoint
────────────                ────────────────                 ─────────────
@clip.mp4        ──────▶    verify size + SHA-256   ──────▶   llama.cpp + mmproj
+ upload                      video_url part                  Qwen-VL / any
                              (data:video/mp4;base64,...)     video_url endpoint
```

Nothing is sampled, transcribed, or re-encoded. The model receives the original
bytes in a content part, exactly as if the endpoint had received a native
multimodal request.

## Features

- **Native, not pre-processed** — no ffmpeg, no keyframe extraction, no speech
  transcription. The endpoint decodes the video itself.
- **Both DSH attachment forms** — uploaded file handles *and* Desktop `@path`
  mentions are rewritten.
- **Explicit per-model opt-in** — only models ticked in the panel are rewritten;
  an empty allowlist makes the route a plain pass-through.
- **Integrity checks** — size and SHA-256 are verified against the handle before
  any bytes are read.
- **Settings panel** — format checkboxes, custom extensions, upstream port
  detection, connectivity test, and a real media test, all in **Settings →
  Models**.
- **No dependencies** — plain ESM, two files, runs inside the DSH runtime.
- **Loopback by default** — the listener binds `127.0.0.1`, requests never leave
  the machine unless your endpoint is remote.
- **Audio-ready** — the same route can send audio when the endpoint reports
  `audio: true`.

## Compatibility

| Component | Version |
|---|---|
| **DeepSeek Harness Desktop** | **0.2.2-rc.5** — developed and verified |
| DSH range declared by the package | `>=0.2.2-rc.5 <0.3.0` |
| Endpoint | llama.cpp with a video-capable `mmproj`, or any OpenAI-compatible endpoint that accepts `video_url` parts |
| Node.js | the runtime bundled with DSH (Node 20+) |
| Platforms | Windows 11 verified; macOS/Linux expected to work because the code uses Node built-ins only, but they are not verified yet |

The panel is registered in the client slot `settings.models.footer` and the
route uses the host `webServer` service. Both are DSH 0.2.2-rc.x APIs; older
releases may lack the slot. If you upgrade DSH past 0.3.0, check the release
notes first.

## Install

### Option A — single package (recommended)

The release asset **`dsh-native-video.zip`** is the complete, dependency-free
plugin. One download, one folder.

1. Download the latest **[dsh-native-video.zip](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/dsh-native-video.zip)**.
2. Extract it to a permanent location, for example
   `%USERPROFILE%\dsh-plugins\dsh-native-video`.
3. In DSH open **Settings → Plugins → Add plugin → Local directory** and select
   that folder (the folder containing `package.json`, not a file inside it).
4. Restart DSH.

> Keep the folder where you put it. The plugin is referenced by path, and moving
> or deleting the folder disables it.

### Option B — one command

Downloads the latest release, extracts it to
`%USERPROFILE%\dsh-plugins\dsh-native-video`, and prints the exact path to pick
in **Add plugin**.

```powershell
iwr https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/install.ps1 -OutFile install.ps1
.\install.ps1
```

Then install the printed folder through **Settings → Plugins → Add plugin**.
Review `install.ps1` before running it if you prefer; it only downloads,
extracts, and prints instructions.

### Option C — from source

```powershell
git clone https://github.com/hgrh6268-lgtm/dsh-native-video.git
```

Then **Add plugin → Local directory** and pick the cloned folder. The repository
root is the installable bundle.

### Upgrading from `@local/dsh-native-video`

The public release uses the package id `dsh-native-video`. If you installed the
earlier development copy (`@local/dsh-native-video`), remove or disable it
before adding this one: both bundles register the same loader row id
(`native-video`), so they must not be enabled together. Your settings file
(`$DSH_HOME/native-video/settings.json`) is compatible and is reused.

## Configure

1. **Settings → Models → Add model provider → Custom model API**.
2. Set **Base URL** to:

   ```text
   http://127.0.0.1:8799/plugin/native-video/v1
   ```

3. Protocol: **OpenAI Chat Completions**. API key: any placeholder value
   (the endpoint decides whether it needs one).
4. Fetch available models or add the model id manually, then save.
5. At the bottom of the Models page open **Native media input → Details**:
   - **Upstream endpoint**: your model server, for example
     `http://127.0.0.1:8086`. Port detection can fill this for you.
   - **Only these models**: tick the model you just saved.
   - Adjust the file-size limit if needed, then **Save**.
6. Select that provider's model in the composer, attach a video with `@` or the
   `+` button, and ask your question.

Until at least one model is ticked, the route forwards requests untouched.

## Settings reference

The panel writes `$DSH_HOME/native-video/settings.json`:

| Setting | Default | Meaning |
|---|---|---|
| `upstream` | `http://127.0.0.1:8086` | Model server the route forwards to |
| `listenHost` | `127.0.0.1` | Listener address; keep it loopback |
| `listenPort` | `8799` | Independent listener port, stable across page-port changes |
| `models` | `[]` | Allowlist of saved model ids; empty disables rewriting |
| `mediaPartTypes` | 14 video extensions | Extension → content-part kind |
| `maxInlineBytes` | 128 MiB | Largest file encoded into the request body |
| `maxMediaBytes` | 128 MiB | Largest file the route accepts at all |
| `upstreamBodyLimitBytes` | 100 MiB | Safety limit used in the injected hint |
| `allowLoopbackMediaUrls` | `false` | Use loopback media URLs instead of inline base64 |
| `contextTokens` | `0` | Optional context size for the injected hint |
| `logFile` | `$DSH_HOME/logs/native-video.log` | JSONL diagnostics |

### Supported formats

Video (rewritten to `video_url` by default): MP4, M4V, MOV, WEBM, MKV, AVI, MPG,
MPEG, TS, M2TS, FLV, WMV, OGV, 3GP.

Audio (only when the endpoint reports `audio: true`): WAV, MP3, M4A, OGG, OPUS,
FLAC, AAC. Add audio by mapping the extension to `input_audio` in the panel or
settings file.

Custom extensions can be added in the panel. The endpoint validates the data
URI, so a custom extension is sent with a generic `video/mp4` or `audio/wav`
type; ffmpeg sniffs the real container from the bytes.

## How it works

1. DSH serializes a video attachment as either a file handle
   (`[File ... sha256:...]`) or an `@path` mention.
2. The route checks that the file exists, has a mapped extension, fits the size
   limits, and — for a handle — matches the declared size and SHA-256.
3. The handle is replaced with a `video_url` part containing the original bytes
   as a `data:` URL, plus a short text note.
4. A system hint tells the model to inspect the attached part directly instead
   of running ffmpeg or extracting frames.
5. The request is forwarded to your endpoint and the response stream is passed
   through untouched.

Only user messages are rewritten, so a tool result or the assistant cannot
smuggle a path into the request. The allowlist is an explicit second gate.

## Privacy

- The listener binds to `127.0.0.1` by default.
- Request bodies are not written to the log. A rewritten request logs the media
  file name, size, SHA-256 prefix, part type, transport, and the part-kind
  summary — not the video or the prompt.
- Delete `$DSH_HOME/logs/native-video.log` before sharing a diagnostic log; file
  names and the model id are recorded there.
- The route forwards the `Authorization` header to your endpoint, which is what
  pi-ai already does. Use a placeholder key for local endpoints.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| The **Native media input** row is missing | The client half has not loaded. Confirm the plugin row is enabled and restart DSH. |
| `EADDRINUSE` on 8799 | Another DSH instance or another program owns the port. Change `listenPort` in the panel or settings file. |
| “The fixed loopback port is not listening” | The fixed port is occupied; the panel falls back to the page origin. Free the port or pick another one. |
| “No model is saved on a provider pointing at this route” | Save the provider whose Base URL is the route first, then tick its model. |
| `400 unsupported content[].type` | The endpoint does not accept `video_url`. Load a video-capable `mmproj` or use an endpoint that does. |
| Request body too large / 413 | Lower **Max file size**, trim the clip, or raise `maxInlineBytes` and `upstreamBodyLimitBytes`. |
| Audio rejected | The endpoint reports `audio: false`; its `mmproj` has no audio encoder. |
| Model answers as if it only saw text | Check the log: `partType` must be `video_url` and `forwardedParts` must contain `video_url`. |

## Development

```powershell
# end-to-end rewrite test (fake endpoint, two attachment forms)
node .\scripts\smoke-test.mjs

# scan the tree for common personal-data shapes before publishing
pwsh -NoProfile -File .\scripts\check-pii.ps1
```

Layout:

```text
dsh-native-video/
├─ index.js              host half: route, rewrite, settings API
├─ client.js             client half: Models-page panel
├─ package.json          bundle + client manifest
├─ cordis.patch.yml      loader row
├─ icon.svg
├─ locale/               plugin-page metadata (en, zh)
├─ docs/FEATURES.md      long-form behavior reference
├─ examples/             sanitized settings and provider examples
├─ scripts/              smoke test, PII scan
├─ INSTALL.md            Chinese installation guide
└─ README.md
```

Issues and pull requests are welcome. The CI workflow runs `node --check` and the
smoke test on Node 20 and 22.

## License

[MIT](LICENSE) © 2026 dsh-native-video contributors

This project is not affiliated with DeepSeek. DeepSeek Harness and DSH are
products of Hangzhou DeepSeek Artificial Intelligence Co., Ltd.

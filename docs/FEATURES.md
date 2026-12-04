> Long-form behavior reference. For installation, compatibility, and the
> single-package download, start with the [README](../README.md).

# Native media input (video now, any configured part later)

Sends the file you attach to a media-capable OpenAI-compatible endpoint as a
native content part. No frame sampling, no speech transcription, no
re-encoding: the endpoint's own pipeline decodes the file.

This is how a model served by llama.cpp with a video-capable `mmproj` receives
video from DSH. DSH's message vocabulary is text and image only, and its model
editor offers just `text`/`image`; the route below adds the missing modality
without changing DSH or the model server.

## Why a proxy

DSH's message vocabulary is text and image only, and request assembly replaces
a file attachment with a path handle before any adapter sees it. A provider
adapter cannot add a video part, and the model settings page only offers
`text`/`image`. This plugin therefore sits between the shipped pi-ai adapter
and your endpoint: it rewrites the outgoing chat body, then streams the
response back untouched. Tools, streaming, usage, and errors stay pi-ai's.

## Setup

1. The plugin listens on a **fixed loopback port 8799** in addition to the
   Harness web route, so the provider URL survives a page-port change:
   `http://127.0.0.1:8799/plugin/native-video/v1`.
2. In **Settings → Models → Add model provider → Custom model API**, create a
   provider whose **Base URL** is
   `http://127.0.0.1:8799/plugin/native-video/v1`, protocol
   **OpenAI Chat Completions**, with any placeholder key. Model discovery
   (`Fetch available models`) works because the proxy forwards `GET /models`.
3. Pick that provider's model in the composer, attach the file with `@` (the
   Desktop composer turns a picked video into an `@path` reference) or with the
   `+` upload button on a served Web page (which produces a file handle), and
   ask your question. Both representations are rewritten.

The upstream endpoint defaults to `http://127.0.0.1:8086`. Change it in the
panel or in `$DSH_HOME/native-video/settings.json`; `8080` is another common
llama.cpp port.

## Settings panel

The bundle also ships a browser half: a **Native media input** row at the
**bottom of the Models page**, after the provider rows and the add controls.
It stays collapsed to one line — the shipped **Text/Image** controls are not
touched — and **Details** opens:

- modality badges read from the endpoint's `/props` (text, image, video,
  audio); the shipped provider-card area cannot host the panel after the model
  editor, so the page footer is the only "below" seat;
- the proxy Base URL with a copy button;
- a checkbox per **video format** (MP4, M4V, MOV, WEBM, MKV, AVI, MPG, MPEG,
  TS, M2TS, FLV, WMV, OGV, 3GP);
- a checkbox per **audio format** (WAV, MP3, M4A, OGG, OPUS, FLAC, AAC),
  disabled while the endpoint reports `audio: false`;
- **Custom extension**: type one or more suffixes (`m2t, vob`), pick the
  **classification** (video or audio), and **Add**; added formats are listed
  with a delete button (not just an unchecked box);
- **Upstream endpoint** with **Detect local ports** and a manual port box;
- **Only these models**, **Reset formats**, **Reset plug-in settings**,
  **Test connectivity**, and **Test a media file** (sends the real file to the
  endpoint and reports its answer);
- one **max file size** field in MiB;
- **Save**, which writes the settings document and applies it to the running
  route immediately, without a restart.

Because the panel only enables saved models, the first step is always: create a
provider whose Base URL is the route, save its models, then tick them here.
Until one is ticked, requests pass through untouched.

The shipped model row has no slot, so the panel cannot sit inside the
**Input types** line; it lives at the page footer (or the provider-card
extension area, above the editor). The panel also cannot prefill the provider's
Base URL — that form is shipped — so it shows the URL with a copy button.
Port detection fills the upstream endpoint, which is a different value.

The per-model **Max output tokens** field above is untouched: this plugin does
not cap generation.

The endpoint publishes only modality flags, not a format list, so the format
checklist is the container set of the engine's own ffmpeg build. A custom
extension uses a generic `video/mp4` or `audio/wav` data-URI type because the
endpoint validates the URI; ffmpeg still sniffs the real container from the
bytes.

## Two representations, both handled

DSH hands a file to the model in one of two ways:

- **File handle** — `[File "..." (N bytes, sha256:xxxxxxxx): verbatim read-only
  copy saved at "..."]`, produced when the attachment was uploaded (Web page,
  or a shell without a host-path bridge).
- **`@path` mention** — `@relative\file.mp4` or `@"C:\abs path\file.mp4"`,
  produced by the Desktop composer for a picked or dragged file, because the
  shell knows its host path and inserts a reference instead of uploading.

The plugin rewrites both. A mention is resolved against the Session's working
directory, which the request itself declares as
`Current working directory: "<path>".` in the system prompt; relative mentions
use that directory, absolute mentions are used as given. Only user messages are
rewritten, so a tool result or the assistant cannot smuggle a path into the
request. The file must still be an extension mapped in `mediaPartTypes`, must
exist, and must fit the size limits. Handles additionally verify the declared
size and SHA-256; a mention has no declared identity, so it is verified by
existence, type, and size alone.

## Which part kinds are supported

`mediaPartTypes` maps a file extension to a content part. The default is every
video container the engine's ffmpeg can demux:

```json
{ "mp4": "video_url", "mov": "video_url", "webm": "video_url", "mkv": "video_url",
  "m4v": "video_url", "avi": "video_url", "mpg": "video_url", "mpeg": "video_url",
  "ts": "video_url", "m2ts": "video_url", "flv": "video_url", "wmv": "video_url",
  "ogv": "video_url", "3gp": "video_url" }
```

Supported part kinds: `video_url`, `audio_url`, `image_url`, and OpenAI's
`input_audio` (raw base64 + container format). Adding audio later is a
configuration change, not a code change:

```json
{ "wav": "input_audio", "mp3": "input_audio" }
```

### Audio: endpoint-dependent

Audio works only when the endpoint has an audio encoder. A llama.cpp server
loaded with a video-only `mmproj` publishes
`modalities: {"vision":true,"video":true,"audio":false}` and rejects every
audio shape. Typical answers on such a server:

| content part | result |
|---|---|
| `audio_url` | `400 unsupported content[].type` |
| `audio` | `400 unsupported content[].type` |
| `input_audio` | `500 audio input is not supported - hint: ... provide the mmproj` |

The chat template mentions audio parts because it is a generic Qwen template;
the loaded mmproj has no audio encoder. Sending audio would not be "native
audio", only an error. When you later serve a model whose `/props` reports
`audio: true`, add its extensions to `mediaPartTypes` and the same proxy
delivers it.

## Transport and size limits

The file travels inside the request as `data:<type>;base64,...`. A loopback
media URL would keep the body small, but llama.cpp refuses to fetch it:
`{"error":{"message":"host is not a public address: 127.0.0.1"}}`. Inline is
therefore the default; `allowLoopbackMediaUrls` exists only for endpoints that
do accept private-address media URLs.

Both limits are ordinary settings and can be raised or lowered:

- `maxInlineBytes` (default 128 MiB) — the largest file encoded into the body.
- `maxMediaBytes` (default 128 MiB) — the largest file the route accepts at
  all; a bigger file is not attached and the model receives a short note asking
  the user to trim it.

Raising them costs memory on both sides (base64 is ~1.34× the file size, and
the JSON parser holds another copy). Restart DSH after editing; settings are
read when the plugin starts.

## How the rewrite stays safe

The handle form is only rewritten when the extension is mapped, the size
matches the handle, and the file's SHA-256 matches the handle's digest. The
mention form is only rewritten in user messages, with a mapped extension, an
existing file, and the size limits; a mention has no declared hash to compare
against, so existence, type, and size are its guard.

Only models explicitly ticked in the panel are rewritten. With the allowlist
empty, the route is a plain pass-through.

## Verifying that the media is native

`$DSH_HOME/logs/native-video.log` records one JSON line per rewritten request:

```json
{"kind":"request","media":[{"name":"clip.mp4","bytes":22380,"sha256":"e1226c3d","partType":"video_url","transport":"inline"}],
 "forwardedParts":{"messages":[{"role":"user","content":["text","text","video_url"]}]}}
```

Send a short clip through the route and read the line: `partType` should be
`video_url`, and the user message's `content` should contain `video_url`
instead of only `text`. A clip with no audio track is a clean check — if the
model answers about the picture, no transcript or sampled-frame image list can
explain it, because the route never produced one.

## Limits

- The endpoint must accept the configured part kind (llama.cpp reports
  `modalities.video: true` for a video-capable mmproj).
- The file is re-sent on every turn of that conversation; a single-slot model
  pays its media prefill each round.
- Media served by URL expires after 30 minutes; the inline path does not use it.

## Privacy

The listener binds to loopback only by default, and the settings panel is
served by the same Harness web server. Request bodies are not copied into the
log; a rewritten request logs the media file name, size, SHA-256 prefix, part
type, and transport, plus the forwarded part kinds. Delete
`$DSH_HOME/logs/native-video.log` before sharing a diagnostic log, because the
file name and model id are recorded there.

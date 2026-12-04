# Local data (sanitized)

These files document the local configuration the plug-in uses. They are
examples, not a backup: identifiers and paths were replaced with placeholders.

## `native-video.settings.example.json`

The shape of `$DSH_HOME/native-video/settings.json`:

- `upstream` / `upstreams`: loopback model endpoints.
- `listenHost` / `listenPort`: where the plug-in's independent listener binds.
- `mediaPartTypes`: which file extensions are rewritten into native parts.
- `mediaLabels` / `customCategories` / `categoryOf`: display names and
  user-defined format groups.
- `models`: saved model ids allowed to use the rewrite (empty = disabled).
- `maxInlineBytes` / `maxMediaBytes` / `upstreamBodyLimitBytes`: size guards.
- `contextTokens`: optional context size used only in the injected hint.
- `logFile`: `%DSH_HOME%\logs\native-video.log` (a placeholder).

`$DSH_HOME` is the Harness data directory (`~/.dsh` by default on Linux/macOS,
`%USERPROFILE%\.dsh` on Windows). The plug-in writes this document when the
panel saves, so do not copy it over a live profile unless you intend to replace
the settings.

## `provider.example.yml`

A sanitized fragment of the provider block a profile needs. Replace
`<model-id>`, `<model-name>` and `LOCAL_API_KEY` with your own values. The
`baseURL` must be the plug-in route, not the model server. Keep `input` as
`text`/`image`: that is what DSH's model editor can declare; the plug-in appends
the native video part to the outgoing request, so DSH never has to know about
the video modality.

## Not included

- credentials (`*.credentials.yaml`, API keys)
- sessions, attachments, logs, browser data
- any absolute path containing a user name

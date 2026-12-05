# Changelog

## 1.1.2 — 2026-12-05

- Documented migration from the development package
  `@local/dsh-native-video`: both bundles use the loader row id `native-video`,
  so the old one must be removed or disabled before installing the public
  package. No runtime changes.

## 1.1.1 — 2026-12-05

First public release.

- Public repository and single-package release (`dsh-native-video.zip`).
- Package renamed to `dsh-native-video`; bundle id, client loader id, and loader
  patch updated together.
- Declared DSH compatibility: `>=0.2.2-rc.5 <0.3.0` (verified on 0.2.2-rc.5).
- Host log no longer writes the absolute settings path, so a shared log does not
  carry the home directory.
- Documentation and examples sanitized: no user paths, model names, credentials,
  or development-machine test evidence.
- Added Chinese README and installation guide, sanitized examples, a PII scanner,
  an end-to-end smoke test, and a CI workflow.

## 1.1.0

- Native video input: rewrite uploaded file handles and `@path` mentions into
  `video_url` content parts.
- Settings panel at the bottom of the Models page: format checkboxes, custom
  extensions and categories, upstream detection, connectivity and media tests,
  per-model allowlist, size limits.
- Audio support when the endpoint reports `audio: true`.
- Loopback listener on port 8799, independent of the Harness page port.

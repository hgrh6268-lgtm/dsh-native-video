<div align="center">

<img src="icon.svg" width="88" height="88" alt="dsh-native-video 图标">

# dsh-native-video

**给 DeepSeek Harness 加上原生视频视觉。**

把聊天里附加的视频作为真正的 `video_url` 内容部件发给 OpenAI 兼容的多模态端点——
不抽帧、不转写、不重新编码。

[![Release](https://img.shields.io/github/v/release/hgrh6268-lgtm/dsh-native-video?style=flat-square&label=release)](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest)
[![License](https://img.shields.io/github/license/hgrh6268-lgtm/dsh-native-video?style=flat-square)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.2--rc.5-2F6FED?style=flat-square)](#兼容版本)
[![CI](https://img.shields.io/github/actions/workflow/status/hgrh6268-lgtm/dsh-native-video/ci.yml?style=flat-square&label=CI)](https://github.com/hgrh6268-lgtm/dsh-native-video/actions/workflows/ci.yml)

[English](README.md) · [下载最新版](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest) · [安装](#安装) · [常见问题](#常见问题)

</div>

---

## 这是什么

DSH 的消息协议只有文本和图片。用 llama.cpp + 视频 `mmproj` 部署的本地模型本来
能“看懂”视频，但 DSH 会把附件变成一段文件路径文本发给它。这个插件在 pi-ai
适配器和模型端点之间加了一条本机回路：

```text
DSH 输入框                  dsh-native-video                你的端点
──────────                  ────────────────                ────────
@视频.mp4        ──────▶    校验大小 + SHA-256      ──────▶  llama.cpp + mmproj
+ 上传                        video_url 部件                 Qwen-VL / 任意
                             (data:video/mp4;base64,...)    video_url 端点
```

模型收到的是视频原始字节，由端点自己的视觉编码器解码。插件不做任何预处理。

## 特性

- **原生视频，不是抽帧**：不调用 ffmpeg、不抽关键帧、不做语音转写。
- **两种附件形式都支持**：上传得到的文件句柄，以及桌面端 `@路径` 引用。
- **按模型显式开启**：只有面板里勾选的模型才改写；一个都不勾选 = 纯转发。
- **完整性校验**：改写前核对文件大小和 SHA-256，不匹配就不处理。
- **可视化设置面板**：格式勾选、自定义后缀、上游端口探测、连通性测试、真实
  媒体测试，全在 **设置 → 模型** 页面底部。
- **零依赖**：纯 ESM，两个 JS 文件，跑在 DSH 自带运行时里。
- **默认只监听本机**：`127.0.0.1`，请求不会离开你的机器（除非端点本身在远端）。
- **音频就绪**：端点的 `/props` 报告 `audio: true` 时，同一条路由也能发音频。

## 兼容版本

| 组件 | 版本 |
|---|---|
| **DeepSeek Harness 桌面版** | **0.2.2-rc.5**（开发并验证的版本） |
| 插件声明的 DSH 范围 | `>=0.2.2-rc.5 <0.3.0` |
| 模型端点 | 带视频 `mmproj` 的 llama.cpp，或任何接受 `video_url` 的 OpenAI 兼容端点 |
| Node.js | DSH 自带运行时（Node 20+） |
| 平台 | Windows 11 已验证；macOS/Linux 只用了 Node 内置模块，理论可用但尚未实测 |

面板依赖客户端插槽 `settings.models.footer`，路由依赖 Host 的 `webServer`
服务。两者都是 DSH 0.2.2-rc.x 的接口；更老的 rc 可能没有这个插槽。升级到
0.3.0 以上前请先看 Release Notes。

## 安装

### 方式一：单包安装版（推荐）

Release 里的 **`dsh-native-video.zip`** 就是完整插件：一个压缩包，解压即用，
不需要 `npm install`，不需要额外依赖。

1. 下载最新版 **[dsh-native-video.zip](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/dsh-native-video.zip)**。
2. 解压到一个固定目录，例如 `%USERPROFILE%\dsh-plugins\dsh-native-video`。
3. 打开 DSH：**设置 → 插件 → 添加插件 → 本地目录**，选中这个文件夹
   （是包含 `package.json` 的文件夹本身，不是里面的某个文件）。
4. 重启 DSH。

> 插件是按路径引用的：文件夹不要移动、不要删除，否则插件会失效。

### 方式二：一条命令

自动下载最新版并解压到 `%USERPROFILE%\dsh-plugins\dsh-native-video`，然后打印
需要在“添加插件”里选择的路径。

```powershell
iwr https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/install.ps1 -OutFile install.ps1
.\install.ps1
```

然后按提示在 **设置 → 插件 → 添加插件** 里选中它。`install.ps1` 只做“下载 +
解压 + 打印路径”，可以先打开看一遍再运行。

### 方式三：从源码安装

```powershell
git clone https://github.com/hgrh6268-lgtm/dsh-native-video.git
```

然后在 **添加插件 → 本地目录** 里选中克隆下来的文件夹。仓库根目录本身就是
可安装的插件包。

### 从 `@local/dsh-native-video` 升级

公开版的包名是 `dsh-native-video`。如果你装过早期的开发版
（`@local/dsh-native-video`），请先删除或停用它，再安装这个版本：两个包的
加载器行 id 都是 `native-video`，不能同时启用。设置文件
（`$DSH_HOME/native-video/settings.json`）兼容，会继续沿用。

## 配置

1. 打开 **设置 → 模型 → 添加模型提供方 → 自定义模型 API**。
2. **Base URL** 填：

   ```text
   http://127.0.0.1:8799/plugin/native-video/v1
   ```

3. 协议选 **OpenAI Chat Completions**；API Key 随便填一个占位值（是否需要由
   你的端点决定）。
4. 获取可用模型，或手动填写模型 id，保存。
5. 页面底部出现 **原生媒体输入**，点 **详情**：
   - **上游端点**：你的模型服务地址，例如 `http://127.0.0.1:8086`；也可以点
     **探测本地端口**。
   - **仅这些模型生效**：勾选刚保存的模型。
   - 需要时调整 **单文件上限**，然后 **保存**。
6. 回到聊天，选中这个提供方的模型，用 `@` 或 `+` 附加视频并提问。

一个模型都没勾选时，插件只做原样转发，不会改写任何请求。

## 设置项

设置保存在 `$DSH_HOME/native-video/settings.json`：

| 设置 | 默认值 | 说明 |
|---|---|---|
| `upstream` | `http://127.0.0.1:8086` | 转发到的模型服务 |
| `listenHost` | `127.0.0.1` | 监听地址，建议保持本机 |
| `listenPort` | `8799` | 独立监听端口，页面端口变化不影响 |
| `models` | `[]` | 允许改写的模型 id；为空 = 关闭 |
| `mediaPartTypes` | 14 种视频后缀 | 后缀 → 内容部件类型 |
| `maxInlineBytes` | 128 MiB | 内联进请求体的最大文件 |
| `maxMediaBytes` | 128 MiB | 路由接受的最大文件 |
| `upstreamBodyLimitBytes` | 100 MiB | 注入提示里声明的请求体上限 |
| `allowLoopbackMediaUrls` | `false` | 用本机媒体 URL 代替内联 base64 |
| `contextTokens` | `0` | 可选，用于注入提示里的上下文说明 |
| `logFile` | `$DSH_HOME/logs/native-video.log` | JSONL 诊断日志 |

### 支持的格式

默认按 `video_url` 改写：MP4、M4V、MOV、WEBM、MKV、AVI、MPG、MPEG、TS、
M2TS、FLV、WMV、OGV、3GP。

音频（仅当端点报告 `audio: true`）：WAV、MP3、M4A、OGG、OPUS、FLAC、AAC。
在面板或设置文件里把后缀映射到 `input_audio` 即可。

面板里可以添加自定义后缀。端点会校验 data URI，所以自定义后缀先按通用的
`video/mp4` 或 `audio/wav` 发送；真正的容器由端点的 ffmpeg 从字节里识别。

## 工作原理

1. DSH 把视频附件序列化成两种形式之一：文件句柄（`[File ... sha256:...]`）或
   `@路径` 引用。
2. 路由检查文件存在、后缀已映射、大小在限制内；文件句柄还会核对声明的大小和
   SHA-256。
3. 把句柄替换成 `video_url` 部件，内容是原始字节的 `data:` URL，并附一句说明。
4. 注入系统提示，要求模型直接查看这个部件，不要跑 ffmpeg 或抽帧。
5. 请求转发给端点，响应流原样回传。

只有用户消息会被改写，工具结果或助手消息无法夹带路径；模型白名单是第二道门。

## 隐私与安全

- 监听地址默认 `127.0.0.1`。
- 请求体不会写进日志。发生改写时，日志只记录媒体文件名、大小、SHA-256 前缀、
  部件类型、传输方式和各消息的部件种类，不记录视频内容和提示词。
- 分享诊断日志前，建议先删除 `$DSH_HOME/logs/native-video.log`：里面会有文件名
  和模型 id。
- 路由会把 `Authorization` 头透传给端点，这和 pi-ai 原本的行为一致；本地端点
  用占位 key 即可。

## 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 模型页底部没有 **原生媒体输入** | 客户端半边没加载。确认插件开关已打开，然后重启 DSH。 |
| 8799 报 `EADDRINUSE` | 端口被另一个 DSH 实例或程序占用。在面板或设置文件里换 `listenPort`。 |
| 提示“固定端口没有监听成功” | 固定端口被占用，面板退回页面端口。释放端口或换一个。 |
| 提示“还没有任何模型保存到本路由” | 先把 Base URL 指向本路由的提供方保存，再勾选它的模型。 |
| `400 unsupported content[].type` | 端点不接受 `video_url`。换带视频 `mmproj` 的模型或端点。 |
| 请求体过大 / 413 | 降低 **单文件上限**、剪短视频，或提高 `maxInlineBytes` / `upstreamBodyLimitBytes`。 |
| 音频被拒绝 | 端点报告 `audio: false`，它的 `mmproj` 没有音频编码器。 |
| 模型像没看见视频 | 看日志：`partType` 必须是 `video_url`，`forwardedParts` 里要出现 `video_url`。 |

## 开发

```powershell
# 端到端改写测试（假端点，覆盖文件句柄和 @ 引用两种形式）
node .\scripts\smoke-test.mjs

# 发布前扫描常见个人信息
pwsh -NoProfile -File .\scripts\check-pii.ps1
```

目录结构：

```text
dsh-native-video/
├─ index.js              Host 半：路由、改写、设置 API
├─ client.js             Client 半：模型页设置面板
├─ package.json          插件清单 + 客户端声明
├─ cordis.patch.yml      加载器补丁
├─ icon.svg
├─ locale/               插件页中英文元数据
├─ docs/FEATURES.md      完整行为说明
├─ examples/             脱敏后的设置与 provider 示例
├─ scripts/              冒烟测试、PII 扫描
├─ INSTALL.md            中文安装说明
└─ README.md
```

欢迎提 Issue 和 PR。CI 会在 Node 20 和 22 上运行语法检查和冒烟测试。

## 许可证

[MIT](LICENSE) © 2026 dsh-native-video contributors

本项目与 DeepSeek 官方无关。DeepSeek Harness / DSH 是杭州深度求索人工智能
基础技术研究有限公司的产品。

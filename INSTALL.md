# 安装说明（原生媒体输入 / dsh-native-video）

> **单包下载**：[dsh-native-video.zip](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/dsh-native-video.zip)
> **适用版本**：DeepSeek Harness 桌面版 **0.2.2-rc.5**（包内声明
> `>=0.2.2-rc.5 <0.3.0`）

这是一个 DeepSeek Harness（DSH）插件：把聊天里附加的视频作为**原生内容部件**
发给 OpenAI 兼容端点，让带视觉编码器的本地模型真正“看见”视频，而不是只收到
一段文件路径文本。端点支持时，同一条路由也能发送音频部件。

## 一、运行要求

- DeepSeek Harness 桌面版 **0.2.2-rc.5**（开发与验证版本）。
- 一个接受 `video_url` 部件的 OpenAI 兼容端点，例如带视频 `mmproj` 的
  llama.cpp 服务（其 `/props` 里 `modalities.video` 为 `true`）。
- 不需要联网，不需要额外依赖，纯 JS 插件。

## 二、下载与安装

### 单包安装（推荐）

1. 下载
   **[dsh-native-video.zip](https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/dsh-native-video.zip)**。
2. **把整个 `dsh-native-video` 文件夹解压到一个固定位置**，例如
   `D:\dsh-plugins\dsh-native-video`。
   - 不要放在“下载”临时目录或解压软件的临时目录里：插件是按这个路径引用
     的，文件夹被移动或删除，插件就失效了。
   - 文件夹名可以改，但里面的 `package.json`、`index.js`、`client.js`、
     `cordis.patch.yml`、`locale` 必须保持原样。
3. 打开 DSH，进入 **设置 → 插件**（Settings → Plugins）。
4. 点 **添加插件 / Add plugin**，选择 **本地目录**，选中第 2 步的
   `dsh-native-video` 文件夹（是文件夹本身，不是里面的某个文件）。
5. 在插件列表里找到 **原生媒体输入**，确认右侧开关是打开的。
6. **重启 DSH**，让插件的界面部分加载。

### 一条命令（可选）

已安装 PowerShell 7 的用户可以在下载目录运行：

```powershell
iwr https://github.com/hgrh6268-lgtm/dsh-native-video/releases/latest/download/install.ps1 -OutFile install.ps1
.\install.ps1
```

脚本会把插件解压到 `%USERPROFILE%\dsh-plugins\dsh-native-video` 并打印路径，
然后按第 3–6 步在 DSH 里添加即可。脚本只做下载、解压和打印，可以先打开检查。

### 从源码安装

```powershell
git clone https://github.com/hgrh6268-lgtm/dsh-native-video.git
```

然后在 **添加插件 → 本地目录** 里选中克隆下来的文件夹。仓库根目录本身就是
可安装的插件包。

> 如果找不到“添加插件”，也可以直接对 DSH 里的 Agent 说：
> “把 `D:\dsh-plugins\dsh-native-video` 这个目录作为插件安装进来。”

### 从开发版升级

如果你装过早期的开发版 `@local/dsh-native-video`，请先删除或停用它，再安装
公开版：两个包的加载器行 id 都是 `native-video`，不能同时启用。设置文件
`%DSH_HOME%\native-video\settings.json` 兼容，会继续沿用。

## 三、配置模型提供方

1. 打开 **设置 → 模型**，点 **添加模型提供方 → 自定义模型 API**。
2. **Base URL** 填：

   ```text
   http://127.0.0.1:8799/plugin/native-video/v1
   ```

3. 协议选 **OpenAI Chat Completions**；API Key 随便填一个占位值。
4. 点 **获取可用模型**（或手动添加）并保存模型。这个地址会把 `GET /models`
   转发给上游，所以发现模型通常能直接用。
5. 页面底部会出现 **原生媒体输入** 一行，点 **详情**：
   - **上游端点** 填你的模型服务地址，例如 `http://127.0.0.1:8086`；
     也可以点 **探测本地端口**。
   - 在 **仅这些模型生效** 里勾选第 4 步保存的模型。
   - 需要的话调整 **单文件上限**，然后点 **保存**。
6. 回到聊天，选中该提供方的模型，用 `@` 或 `+` 附加视频并提问。

> 全部模型都不勾选时，插件只做原样转发，不会改写任何请求。

## 四、说明

- 视频以 base64 内联发送，默认单文件上限 128 MiB；调大会同时增加两端内存
  占用。
- 音频只有端点 `/props` 报告 `audio: true` 时才可发送；视频专用的 `mmproj`
  通常不包含音频编码器。
- 面板里的端口、路径、格式改动保存后立即生效；直接编辑
  `%DSH_HOME%\native-video\settings.json` 则需要重启 DSH。
- 运行日志在 `%DSH_HOME%\logs\native-video.log`。它只记录部件类型、媒体文件
  名、大小和 SHA-256 前缀，不记录正文；分享日志前建议先删除。
- 监听地址默认是 `127.0.0.1`，只对本机开放。

## 五、卸载

设置 → 插件 → 关闭 **原生媒体输入** 的开关（或从列表移除），然后删掉插件
文件夹即可。

## 六、文件清单

```
dsh-native-video/
├─ package.json        插件清单（bundle / client 声明）
├─ index.js            Host 半：路由、请求改写、设置 API
├─ client.js           Client 半：模型页底部的设置面板
├─ cordis.patch.yml    加载器补丁（插入插件行）
├─ icon.svg            插件图标
├─ locale/
│  ├─ en.json          插件页英文标题/描述
│  └─ zh.json          插件页中文标题/描述
├─ docs/
│  └─ FEATURES.md      完整行为说明
├─ examples/           设置与 provider 的脱敏示例
├─ README.md           英文说明
├─ README.zh-CN.md     中文说明
├─ CHANGELOG.md        版本记录
├─ LICENSE             MIT
└─ INSTALL.md          本文件
```

# 纯纯镇 v7.0.0 · Ollama 本地模型上手指南

> 适用：Windows 10/11，RTX 3070 Laptop（8GB 显存）+ 16GB 内存。  
> 目标：让纯纯镇连上本机 Ollama，使居民拥有可用的“行为引擎”。

## 1. Ollama 是什么？为什么是可选的

Ollama 是一个在本机运行大模型的工具：它负责下载模型、加载到显卡/内存，并在 `11434` 端口提供 HTTP API。它的 OpenAI 兼容接口前缀是：

```text
http://127.0.0.1:11434/v1
```

纯纯镇 v7.0.0 既支持 **OpenAI 兼容的 Chat Completions 接口**，也支持 **Ollama 原生 `/api/chat`**。普通模式会在 Base URL 后拼接 `/chat/completions`；Ollama 原生模式会关闭 qwen3 的思考链，推荐本地模型使用。因此：

- **想本地、免费、尽量不让对话离开本机**：安装 Ollama 并拉取模型。
- **不想装 Ollama**：直接在网页里填写 DeepSeek、OpenAI 或其他兼容服务的 Base URL、模型名和 API Key，纯纯镇同样能用。
- **不需要 embedding 模型**：纯纯镇只调用聊天补全，不用额外拉取嵌入模型。

> 重要：模型是纯纯镇的“行为引擎”，不是装饰。**没有配置可用模型，或模型请求失败时，居民不会思考、也不会行动。应用没有规则/固定台词兜底。**

## 2. 在 Windows 上安装 Ollama

系统要求：Windows 10 22H2 或更新版本；NVIDIA 显卡建议驱动版本 551.61 或更新（到 NVIDIA 官网或 GeForce Experience 更新）。Ollama 默认安装在当前用户目录，一般不需要管理员权限。

1. 打开 [https://ollama.com/download/windows](https://ollama.com/download/windows)，下载 `OllamaSetup.exe` 并运行。
2. 安装完成后，从开始菜单启动 Ollama，托盘区会出现 Ollama 图标。**新开一个 PowerShell 或 cmd 窗口**，让 PATH 生效。
3. 检查版本：

```powershell
ollama --version
```

4. 检查后台服务和 API。标准 Windows 安装器会把 Ollama 作为“登录后自动启动的后台应用”运行，不一定注册为 Windows 服务；所以优先看进程和 API，而不是只看服务名：

```powershell
# 看进程：通常能看到 ollama / ollama app
Get-Process ollama* -ErrorAction SilentlyContinue

# 更可靠：访问 Ollama API，能返回 JSON（其中含 models 列表）就说明在运行
Invoke-RestMethod http://127.0.0.1:11434/api/tags
```

`Get-Service Ollama` 只适用于你另外用 NSSM 等方式把 Ollama 注册成 Windows 服务的情况；标准安装方式查不到该服务并不代表 Ollama 没运行。若 API 能返回 JSON 但 `models` 为空，继续下一步拉取模型。

## 3. 拉取并测试模型

下面以 `qwen3:8b` 为例。**Ollama 的模型标签、大小和可用性会变化**，`qwen3:8b` 只是示例；如果拉取失败或 `ollama list` 里没有，请到 [Ollama 模型库](https://ollama.com/search) 搜索当前可用的 7B/8B 模型（优先 Q4 量化标签），用实际的 `名称:标签` 替换后文。

```powershell
# 拉取模型；首次需要下载数 GB，取决于网速
ollama pull qwen3:8b

# 确认本地已有的模型名称
ollama list

# 可选：查看参数量、量化方式、上下文长度等信息
ollama show qwen3:8b

# 直接测试模型能否用中文回答
ollama run qwen3:8b "用一句中文介绍自己"
```

- `ollama run` 能返回一句通顺的中文，就说明模型、显存和推理链路基本正常。
- 模型名必须与 `ollama list` 的 `NAME` 列完全一致，包括 `:8b` 这样的标签。不要只凭记忆填写。
- 显存紧张或想更快，可以改用同一系列 4B 的指令模型；**不要选 32B**（原因见第 5 节）。
- 测试时可另开一个窗口运行 `ollama ps`：能看到模型已加载，以及它跑在 `100% GPU` 还是 `100% CPU`。

### 验证应用会使用的 OpenAI 兼容端点

Ollama 的原生 API 是 `/api/chat`，但纯纯镇走的是 `/v1/chat/completions`。可以先用 PowerShell 按应用的方式发一次非流式请求：

```powershell
$body = '{"model":"qwen3:8b","messages":[{"role":"user","content":"Reply with OK"}],"stream":false}'
Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:11434/v1/chat/completions' -ContentType 'application/json' -Body $body
```

如果返回内容里能看到 `choices` 和回复文字，说明 Base URL 格式、模型名和模型加载都正常。若这一步就失败，先修 Ollama，不要改纯纯镇。

## 4. 在纯纯镇里配置模型

### 启动应用

需要 Node.js 20.10 或更新版本，**不需要 `npm install`**。在项目目录执行：

```powershell
cd puretown
node --version
node server.mjs
```

也可以使用 `npm start`。默认访问地址是 [http://127.0.0.1:3210/](http://127.0.0.1:3210/)；如果改过 `PORT`，请用实际端口。启动后保持该终端窗口运行。

### 个人配置：顶栏「模型 API」

1. 打开纯纯镇并登录，点击顶栏的 **「模型 API」**。
2. 填写以下字段：

| 字段 | 填写内容 |
| --- | --- |
| API Base URL | `http://127.0.0.1:11434/v1` |
| 模型名 | `qwen3:8b`（换成 `ollama list` 里的实际名称） |
| API Key（可选） | 留空 |

3. 勾选 **「Ollama 原生模式（关闭思考链，qwen3 推荐）」**。Qwen3 在 Ollama 的 OpenAI 兼容接口里会先输出大段思考内容，常导致 JSON 超时或空内容；原生模式使用 `/api/chat` 并发送 `think:false`，直接得到 JSON。
4. 点击 **「测试连接」**。测试会发出一次真实请求，并要求模型返回 JSON；首次加载模型可能较慢，测试请求大约 45 秒超时。可以先用 `ollama run` 预热模型，再回来点测试。如果提示超时或“空内容/不是合法 JSON”，见第 8 节。
5. 测试通过后点击 **「保存配置」**。请确认 **「使用我自己的 API」** 开关已打开；否则个人配置不会生效（会继续使用全局模型）。
5. 离开页面再回来确认配置仍在，然后回到小镇查看居民是否开始活动。

> 为什么 Base URL 要带 `/v1`：不勾选原生模式时，应用会按 OpenAI 兼容方式补成 `http://127.0.0.1:11434/v1/chat/completions`；勾选原生模式时，应用会去掉末尾的 `/v1`，改请求 `http://127.0.0.1:11434/api/chat`。两种方式都建议统一填到 `/v1`，不要填成 `/api`，也不要重复填写接口路径。
>
> 如果之前配置过云端模型，请把旧的 API Key 清空；本地 Ollama 不需要 Key。

### 部署者默认模型（环境变量）

开源版没有管理员后台；要给全站配默认模型，请在 `.env.local` / `.env` 里设置 `PURETOWN_API_BASE`、`PURETOWN_API_MODEL`、`PURETOWN_API_KEY`、`PURETOWN_API_STYLE`（见下文）。用户在顶栏「模型 API」中启用并保存了个人配置后，会优先使用自己的配置；不想逐人配置时，直接使用部署者的默认模型。

> 本机 `.env.local` 已开启 `PURETOWN_WARMUP=1`。纯纯镇启动后会在后台加载一次全局模型，终端会显示「正在预热模型…」和「模型已就绪」；首次冷启动仍需约 30 秒。`PURETOWN_WARMUP=1` 只建议对本地 Ollama 使用，云端 API 会产生一次小请求。

### 可选：环境变量兜底

网页里的模型配置优先；环境变量只在首次启动、网页尚未配置全局模型时作为兜底。一般用户直接用网页配置即可。

PowerShell 当前窗口临时生效：

```powershell
$env:PURETOWN_API_BASE = "http://127.0.0.1:11434/v1"
$env:PURETOWN_API_MODEL = "qwen3:8b"
$env:PURETOWN_API_KEY = ""
$env:PURETOWN_API_STYLE = "ollama"   # 原生 /api/chat，关闭思考链
node server.mjs
```

cmd 窗口中对应的是 `set PURETOWN_API_BASE=http://127.0.0.1:11434/v1`，其余两项同理。更持久的做法是把这三个变量写入项目根目录的 `.env.local`（应用会读取），修改后重启纯纯镇。

## 5. RTX 3070 Laptop 8GB 显存怎么选

**结论：7B/8B 的 Q4 模型 + 约 4K 上下文 + 同时 1 个请求；关闭其他占显存的程序；不要用 32B。**

- **模型权重**（例如 8B 的量化文件，通常约 5GB）要常驻显存；除此之外，**上下文缓存（KV cache）**会随着对话变长而增大，Windows 桌面、浏览器和显卡驱动也要占用一部分显存。8GB 能装下 8B Q4，但留给上下文的余量不多。
- 上下文从 4K 拉到 8K、16K，或者同时处理多个请求，都会增加显存占用。**建议保持 4K 左右，只开一个并发请求。**
- 16GB 内存不是显存。显存不足时，模型会把部分或全部计算放到内存/CPU，生成速度会明显下降；32B 的 Q4 权重通常要十几到二十 GB，8GB 显存 + 16GB 内存不适合跑。
- 运行模型前先关闭游戏、OBS、视频剪辑、3D 渲染等吃显存的程序，也留意浏览器硬件加速。可以在任务管理器的“性能 → GPU”里看“专用 GPU 内存”，或用 `nvidia-smi` 查看占用进程。
- 首次加载模型较慢属于正常现象，加载完成后会快很多。支持“思考模式”的模型会先消耗一部分生成时间在思考上，响应也会更慢。

### 本机 NVIDIA 驱动说明（RTX 3070 Laptop）

本机 NVIDIA 驱动较旧（`546.30`）。Ollama 官方要求 NVIDIA 驱动 **550 或更新**；直接使用 CUDA 时会报 `CUDA error: device kernel image is invalid`，模型无法加载。

当前采用的可用方案是让 Ollama 走 Vulkan（不走 CUDA），仍然使用 GPU：

```powershell
# 只对 Ollama 生效的变通方案：隐藏 CUDA，让 Ollama 用 Vulkan
[Environment]::SetEnvironmentVariable('CUDA_VISIBLE_DEVICES','-1','User')
# 然后从系统托盘退出 Ollama，再重新打开 Ollama
```

- 这样 `ollama ps` 里会显示 `100% GPU`，模型可以正常运行。
- 该变量对当前用户的其它 CUDA 程序也会生效。如果你还要用其它 CUDA 软件，建议更新 NVIDIA 驱动到 550 以上，再把 `CUDA_VISIBLE_DEVICES` 删除。
- 驱动更新属于系统级安装，需要管理员权限和可能的重启；本项目不会自动替你更新驱动。
- 本机已在 Windows「启动」文件夹加入 `Ollama Serve.vbs`，登录时用 `CUDA_VISIBLE_DEVICES=-1` 以 Vulkan 启动 Ollama 服务；这是为了绕开旧 CUDA 驱动问题。如果以后更新了驱动或不需要 Ollama 随系统启动，可以删除这个文件。

通过用户环境变量限制 Ollama（先退出托盘中的 Ollama，在 PowerShell 执行，然后从开始菜单重新启动）：

```powershell
setx OLLAMA_NUM_PARALLEL 1
setx OLLAMA_MAX_LOADED_MODELS 1
setx OLLAMA_KEEP_ALIVE 30m

# 可选：显式把默认上下文固定在 4K 左右
setx OLLAMA_CONTEXT_LENGTH 4096
```

- `OLLAMA_NUM_PARALLEL=1`：同一模型一次只处理一个请求。
- `OLLAMA_MAX_LOADED_MODELS=1`：不同时保留多个模型，避免互相挤显存。
- `OLLAMA_KEEP_ALIVE=30m`：模型在两次请求之间保持加载 30 分钟，减少反复加载的等待；它不会让多个模型同时常驻。
- `setx` 只影响之后启动的进程，所以设置后一定要退出并重启 Ollama。

运行一次模型后执行 `ollama ps`，输出示例（ID、大小和剩余时间以实际为准）：

```text
NAME        ID       SIZE      PROCESSOR    UNTIL
qwen3:8b    ...      5.2 GB    100% GPU     29 minutes from now
```

`PROCESSOR` 为 `100% GPU` 最理想；若是 `100% CPU` 或 CPU/GPU 混合，说明显存不够，优先换 4B 模型、降低上下文、关闭其他 GPU 程序后再试。要把显存让给游戏或其他程序时，执行 `ollama stop qwen3:8b` 可立即卸载模型。

## 6. Linux / 云端部署（可选）

只有把 Ollama 装在 Linux 或远程服务器上时才需要这一节；Windows 本机用户可跳过。让朋友通过公网访问纯纯镇本身的部署步骤（ECS 公网 IP、Caddy/Nginx、HTTPS、systemd 和账号安全）见 [DEPLOY.md](DEPLOY.md)。常见 Linux 安装方式：

```bash
curl -fsSL https://ollama.com/install.sh | sh
systemctl status ollama
ollama pull qwen3:8b
curl -s http://127.0.0.1:11434/api/tags
```

> **安全提醒**
>
> - Ollama 默认只监听 `127.0.0.1:11434`，本地 API 默认没有鉴权。**保持只监听本机，不要把 11434 端口直接暴露到公网。**
> - 纯纯镇的 Node 服务与 Ollama 在同一台机器：Base URL 填 `http://127.0.0.1:11434/v1` 即可。
> - 如果 Ollama 在另一台机器，Base URL 必须是 **纯纯镇的 Node 服务器能够访问到的地址**（内网 IP、VPN、受保护的隧道或带认证的反向代理），而不是你个人电脑的 `127.0.0.1`。浏览器能访问不代表 Node 服务器能访问。
> - 需要跨机器访问时，把 Ollama 留在内网并只允许 Node 服务器访问，前面加认证和 TLS；不要为了方便直接开放到公网。云主机没有可用 GPU 时，本地跑大模型通常很慢，优先考虑云端 API。

## 7. 常见错误与排查

**`ollama` 找不到（无法将“ollama”项识别为命令）**

- 重新打开一个 PowerShell/cmd 窗口，再执行 `where.exe ollama` 和 `ollama --version`。
- 仍找不到时，确认 `%LOCALAPPDATA%\Programs\Ollama` 下有程序；从开始菜单启动一次 Ollama，或重新运行安装器。安装后没有重启终端是最常见原因。

**端口 11434 没有监听 / 网页测试提示无法连接**

- 确认托盘中有 Ollama，必要时从开始菜单重新启动。再用 `Invoke-RestMethod http://127.0.0.1:11434/api/tags` 复查。
- 如果还不行，先退出托盘中的 Ollama，在一个终端中运行 `ollama serve` 观察报错。日志在 `%LOCALAPPDATA%\Ollama\server.log`（在资源管理器地址栏输入 `%LOCALAPPDATA%\Ollama` 即可打开）。
- 如果手工启动过 `ollama serve` 又同时运行托盘版，可能发生端口占用；保留一个即可。

**404 / “模型服务地址或模型名不存在”**

- 先核对 Base URL：标准写法是 `http://127.0.0.1:11434/v1`。常见错误是漏写 `/v1`、写成 `/api`、末尾重复拼接 `/chat/completions`。当前版本的地址拼接对漏写 `/v1` 有一定容错，但请始终按标准格式填写，不要依赖容错。
- 另一个常见原因是模型名不存在或标签不对。打开 `ollama list` 核对，响应体里若出现 `model not found` 就按实际名称重新 `ollama pull` 并修改「模型名」。
- 404 不一定是 Ollama 没启动；先区分是地址错了还是模型名错了。

**401 / 403，或“模型服务拒绝了 API Key”**

- 本地 Ollama 默认不校验 API Key，**API Key 留空即可**。若出现 401/403，先清空之前保存的云端 Key，再测试。
- 如果你通过带鉴权的反向代理/网关访问 Ollama，才需要在「API Key」里填该网关要求的密钥，并确认网关允许纯纯镇服务器的来源。

**模型名不匹配**

- 模型名按 `ollama list` 的 `NAME` 列逐字填写，大小写和 `:标签` 都要一致；注意区分 `qwen3:8b`、`qwen3:4b`、`qwen3:latest` 等不同标签。
- 先在终端 `ollama run <模型名> "你好"` 验证，再回网页填写。不要把“服务名”当成模型名。

**500 / “Ollama 返回错误（500）”且所有居民同时出错（`llama-server completion error: Compute error.`）**

- 这不是六个居民各自出错，而是 Ollama 的模型 runner 进入了异常状态（常见于 GPU/Vulkan 长时间运行、显存或 runner 卡死）。六个居民共用同一个 `qwen3:8b` 模型，所以会一起失败；先直接请求 `/api/chat` 就能看到真正的 500 正文。
- **v4.3.1 起**：客户端检测到 500 且正文含 `Compute error` / `llama-server completion error` 时，会自动请求 `/api/generate`（`keep_alive:0`）卸载模型，再重试一次，让下一次请求重新加载新的 runner；不需要重启纯纯镇。
- 如果仍然持续：在托盘/开始菜单退出 Ollama 后重新打开，或执行 `ollama stop qwen3:8b`；然后换个终端测试一次 `/api/chat`。查看 `ollama ps` 的 `PROCESSOR` 是否仍是 GPU，以及 `%LOCALAPPDATA%\Ollama\server.log` 是否出现 CUDA/Vulkan/OOM 报错。
- 如果错误是 `CUDA error` / `out of memory`：关闭其他占显存的程序，按第 5 节固定 4K 上下文、并发 1、只加载一个模型；仍不稳定可换 `qwen3:4b` 或改用云端 API。
- 自动卸载/重试只影响模型加载，不会修改世界数据、居民记忆或关系；居民会在下一次行动时机自动重试。

**内存/显存不足（OOM）或非常慢**

- 检查是否误用了 32B/更大模型、是否同时加载了多个模型、上下文是否过大，以及是否还开着其他 GPU 程序。`ollama ps` 中 `PROCESSOR` 若显示 CPU，说明没有完全跑在 GPU 上。
- 改用 7B/8B 的 Q4 模型或 4B 模型，保持约 4K 上下文和单并发，按第 5 节设置 `OLLAMA_NUM_PARALLEL=1`、`OLLAMA_MAX_LOADED_MODELS=1`。16GB 内存下，CPU 推理也会很慢。

**超时，或测试通过但居民仍不思考、不行动**

- 纯纯镇没有规则兜底：模型未配置、连接失败、超时、返回空内容或不合法 JSON 时，居民会表现为“不想、不动”。先确认测试通过并已保存，且 Ollama 和 Node 都在运行。
- 测试按钮超时约 45 秒，日常生成请求默认约 55 秒；本机 `.env.local` 已把日常超时放宽到 **150 秒**。v4 的决策包含作息、家庭、建房和人生选项，8B 模型在旧 Vulkan 驱动上可能需要 1–2 分钟才能完成一次决策；首次加载模型、显存不足或模型带思考模式时更慢。先用 `ollama run` 预热，再点测试；若希望更及时的互动，建议在网页「模型 API」换成 DeepSeek/OpenAI 兼容接口，或换更小的模型并关闭其他显存占用。
- 查看启动纯纯镇的终端里是否有报错，以及 `%LOCALAPPDATA%\Ollama\server.log`。如果测试能通过但居民仍不动，查看纯纯镇服务端日志中对应的模型请求错误，确认当前账号实际使用的是哪个配置（个人配置启用后会覆盖全局配置）。

## 8. 完成检查清单

- [ ] `ollama --version` 能输出版本号。
- [ ] `Invoke-RestMethod http://127.0.0.1:11434/api/tags` 能返回含 `models` 的 JSON。
- [ ] `ollama list` 里能看到目标模型（例如 `qwen3:8b` 或你实际选用的 7B/8B/4B 模型）。
- [ ] `ollama run <模型名> "用一句中文介绍自己"` 能正常返回中文。
- [ ] 纯纯镇 Base URL 为 `http://127.0.0.1:11434/v1`，不是只写到 11434，也没有重复拼 `/chat/completions`。
- [ ] 模型名与 `ollama list` 完全一致；本地 Ollama 的 API Key 留空。
- [ ] 顶栏「模型 API」已测试通过并保存；个人配置的「使用我自己的 API」已勾选（或已在 `.env` 配好部署者默认模型）。
- [ ] 显存策略已落实：8B Q4 左右、约 4K 上下文、单并发、关闭其他 GPU 程序；没有使用 32B。
- [ ] 没有额外安装 embedding 模型（纯纯镇不需要）。
- [ ] 打开纯纯镇后，居民能够开始思考并产生行动。

参考：[Ollama Windows 文档](https://docs.ollama.com/windows)、[OpenAI 兼容接口说明](https://docs.ollama.com/api/openai-compatibility)、[本地 FAQ（并发、上下文与 keep_alive）](https://docs.ollama.com/faq)、[模型库](https://ollama.com/search)。

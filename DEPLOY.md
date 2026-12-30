# 公网联机部署与账号安全

这份文档回答两个问题：**不靠局域网、用公网 IP 怎么让朋友一起访问**；以及**放上公网前，账号和服务器要补哪些安全措施**。

> 当前项目是单进程 Node 应用，数据写在 `data/db.json` / `data/world.json`。它适合“一台服务器 + 一个小镇”的个人/小规模社会学实验；不适合直接暴露在公网上运行。推荐把 Node 放在 **Caddy/Nginx + HTTPS** 后面，只让反向代理接公网。

## 一、推荐架构

```text
浏览器（公网域名 https://town.example.com）
        │  HTTPS 443
        ▼
   Caddy / Nginx（TLS、反向代理、限流）
        │  HTTP 127.0.0.1:3210
        ▼
   纯纯镇 Node 进程（只监听本机）
        │
        ├─ data/（账号、世界、设置；定期备份）
        └─ 模型 API：云端 DeepSeek/OpenAI 兼容接口，或家里 GPU 上的 Ollama
```

- 阿里云 ECS **2 vCPU / 2GB 内存** 可以跑 Node + 纯纯镇 + SQLite/JSON 数据，**不要指望它本地跑 qwen3:8b**。
- 模型推理放在有 GPU 的机器上；ECS 通过 HTTPS 调用云端 API，或通过 SSH 反向隧道/内网专线调用家里的 Ollama。
- 不要把 `3210` 直接开放到公网；只开放 `80/443`。

## 二、不需要局域网：两条路

### 路线 A：ECS 带公网 IP（推荐）

你已有的阿里云 ECS 本身就可以有公网 IP。步骤概括：

1. 在阿里云安全组放行 **TCP 80、443**；不要放行 3210。
2. 在 ECS 安装 Node.js 20.10+（Node 24 也可以）。
3. 把项目放到 `/opt/puretown`，安装 Caddy（自动 HTTPS）或 Nginx + Certbot。
4. 配置 `.env`（见下），用 systemd 常驻 Node。
5. 用域名解析到 ECS 公网 IP；Caddy 自动申请证书。
6. 给 ECS 配强 SSH 密钥登录、关闭密码登录、开启自动安全更新。

Caddy 示例（`/etc/caddy/Caddyfile`）：

```caddyfile
town.example.com {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3210
}
```

systemd 示例（`/etc/systemd/system/puretown.service`）：

```ini
[Unit]
Description=PureTown AI social experiment
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/puretown
EnvironmentFile=/opt/puretown/.env
ExecStart=/usr/bin/node server.mjs
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

生产环境 `.env` 示例（权限建议 `chmod 600`）：

```dotenv
HOST=127.0.0.1
PORT=3210
PURETOWN_DATA=/opt/puretown/data
PURETOWN_SECRET=请换成至少32字节随机串
PURETOWN_PUBLIC_URL=https://town.example.com
PURETOWN_COOKIE_SECURE=1
PURETOWN_TRUST_PROXY=1
PURETOWN_ALLOW_REGISTRATION=0

# 模型：推荐云端 API；不要把家里的 Ollama 端口裸露到公网
PURETOWN_API_BASE=https://api.deepseek.com/v1
PURETOWN_API_MODEL=deepseek-chat
PURETOWN_API_KEY=...
PURETOWN_API_STYLE=openai
PURETOWN_AI_CONCURRENCY=1
```

> `HOST=0.0.0.0` 也可以让 Node 直接监听公网网卡，但必须放在防火墙和 TLS 后面；对个人部署，推荐仍让 Node 只监听 `127.0.0.1`，由 Caddy/Nginx 暴露 443。

### 路线 B：家里的公网 IP / 端口映射

如果家里宽带拿到的是**真公网 IPv4**（不是运营商 CGNAT），可以在路由器把 443 转发到运行纯纯镇的电脑，再用 DDNS 指向域名。缺点是：IP 会变、电脑要 24 小时开机、家庭网络暴露面更大；有 CGNAT 时这条路走不通。更稳的是路线 A，或使用 Cloudflare Tunnel / Tailscale Funnel 这类内网穿透服务（它们不需要在路由器开端口，但流量走第三方）。

## 三、账号安全：现在已经做的

- 密码使用 **scrypt + 随机盐**，不存明文；比较用 `timingSafeEqual`。
- 登录失败按 **IP + 用户名** 限流（10 分钟内最多 8 次失败）。
- 会话 token 只存 **SHA-256 哈希**，Cookie 为 `HttpOnly`、`SameSite=Strict`；修改密码会注销该用户的其他会话。
- 生产环境支持 **`Secure` Cookie**（`PURETOWN_COOKIE_SECURE=1` 或 HTTPS `PURETOWN_PUBLIC_URL`）与 **HSTS**。
- 支持 **`PURETOWN_TRUST_PROXY=1`**，让 Caddy/Nginx 后面的登录限流能拿到真实客户端 IP（读取 `X-Forwarded-For` 第一个地址）。
- 所有 POST 检查 **Origin 与 Host 同源**；CSP、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff` 已启用。
- API Key 使用 **AES-256-GCM** 加密，主密钥来自 `PURETOWN_SECRET` 或服务器本地 `data/secret.key`；不会回显到浏览器。
- 支持 **「退出所有设备」**。
- 账号只能编辑自己的身体/居民资料；居民的生活由居民自己的模型决定。

## 四、上线前还必须做

1. **必须上 HTTPS**：没有 TLS 的登录和 API Key 都等于明文。用 Caddy 自动证书，或 Nginx + Certbot。
2. **设置 `PURETOWN_SECRET`**：固定、足够长的随机串，不要依赖自动生成的本地文件；备份它，否则 API Key 无法解密。
3. **关闭注册**：`PURETOWN_ALLOW_REGISTRATION=0`，只给朋友开账号；需要时再打开。
4. **别开放 3210**：ECS 安全组只放 80/443；Node 监听 `127.0.0.1`。
5. **强制强密码**：至少 12 位混合字符；不要在聊天工具里发临时密码后不修改。
6. **定期备份**：至少备份 `data/db.json`、`data/world.json`、`data/secret.key` 和 `.env`；世界 JSON 里有居民、建筑、家庭和对话数据。
7. **限制 SSH**：只用密钥登录，禁用 root 密码登录，限制来源 IP；系统及时打补丁。
8. **模型隔离**：如果 Ollama 在家里，用 SSH 反向隧道或 Cloudflare Tunnel 把它映射到 ECS 的 `127.0.0.1:11434`，不要在公网放 `11434`。
9. **考虑 2FA**：当前没有内置 TOTP；公网多用户时建议在反向代理层加访问控制（Cloudflare Access、Basic Auth 或 VPN），或后续集成 TOTP。
10. **日志与监控**：至少用 `journalctl -u puretown -f` 看服务日志；反向代理记录访问日志；异常登录尝试要能发现。

## 五、关于数据库

当前数据层是 **单进程 JSON 文件**，好处是零依赖、备份简单，适合一台 ECS 上的个人实验。它等同于一个文件型数据库，但不是为多实例/高并发设计的。

- 单服务器：把 `PURETOWN_DATA` 放在持久磁盘，定时备份；足够支持几十个账号和几个小镇的实验。
- 多实例/公开多用户：建议迁移到 **PostgreSQL**。最少需要表：`users`、`sessions`、`settings`、`worlds`（world JSON 可放 JSONB 或规范化表）、`api_configs`。迁移时可先保留 `PURETOWN_API_STYLE` 等字段。
- 不要把 `data/` 放进公开静态目录；它只应由 Node 进程读写。
- 当前所有模型调用由 Node 进程发出；如果以后多实例，需要把引擎/调度做成单写者或加分布式锁，否则多个进程会同时改世界。

## 六、2GB ECS 上的现实选择

- Node + Caddy + JSON 存储：内存占用很小，2GB 足够。
- 本地 LLM：2GB 内存/无 GPU 不够；请使用外部 API，或把 Ollama 放在家里的 GPU 机器上。
- 公网联机后，注意模型 API 费用/并发；`PURETOWN_AI_CONCURRENCY=1` 对 8GB 显存更稳，对云端 API 可按预算调整。
- 如果需要公网访客只观察不操作，后续可以在反向代理层做只读账号/访问白名单；当前应用没有游客角色。

---

有问题时先看：`journalctl -u puretown -n 100`、Caddy/Nginx 访问日志，以及 `data/` 是否可写。

## 九、本机 + 云服务器 + 域名的最优分工

参考配置：8GB 显存 GPU + 16GB 内存；本地 `qwen3:8b` 实测占约 6.6GB 显存，AI 并发 1。

推荐把 **Node 应用、data/、Ollama、本地 GPU** 全部放在这台电脑，阿里云 ECS 只做公网入口：

```text
浏览器
  │ https://town.example.com
  ▼
阿里云 ECS：Caddy（TLS/反代）+ WireGuard/Tailscale/SSH 反向隧道
  │ 加密隧道（不暴露 3210 / 11434）
  ▼
这台电脑：纯纯镇 Node（127.0.0.1:3210）+ Ollama（127.0.0.1:11434）
  ├─ data/db.json、data/world.json：账号、居民、账本
  └─ 8GB 显存 GPU：qwen3:8b（并发 1）
```

这样本机 CPU/内存/GPU 都用于小镇，ECS 不承担模型和居民状态；ECS 只负责域名、证书和公网转发。步骤：

1. 域名解析：在域名 DNS 给 `town.example.com` 加一条 A 记录，指向云服务器公网 IP。
2. ECS 安全组只放行 22/80/443；关闭 3210、11434 的公网入站。
3. ECS 安装 Caddy + WireGuard（或 Tailscale）。Caddy 反代到隧道地址（如 `http://10.8.0.2:3210`），并自动申请 HTTPS。
4. 本机 `.env.local` 保持 `HOST=127.0.0.1`、`PURETOWN_DATA=./data`、`PURETOWN_API_BASE=http://127.0.0.1:11434/v1`、`PURETOWN_API_MODEL=qwen3:8b`、`PURETOWN_AI_CONCURRENCY=1`；Node 与 Ollama 开机自启。
5. 本机作为 WireGuard 客户端接入 ECS 私网；或 `ssh -N -R 3210:127.0.0.1:3210 user@ecs` 建立反向隧道，再让 Caddy 指向该端口。不要把 Ollama 端口映射到公网。
6. 首次打开 `https://town.example.com` 直接注册账号（开源版开放注册，不需要邀请码）；需要限制时可设置 `PURETOWN_ALLOW_REGISTRATION=0`。
7. 备份本机 `data/`；若本机关机/断网，公网入口会打不开或居民停摆——这是把推理留在本机的代价。需要公网高可用时，才把 Node 放到 ECS、本机只做 Ollama，或用云端 API 兜底。

**最大 AI 镇民**：程序硬上限 48 位；8GB 显存 + qwen3:8b 建议同时只跑 1 个推理，48 位会排队，实际流畅体验约 6–12 位。要接近 48 位：本机换 4B 级模型（显存允许时并发 2）、或配置云端大模型 API 并把 `PURETOWN_AI_CONCURRENCY` 调到 2–4；8GB 显存不要强上 2 路 8B。每位用户可创建的居民数由 `PURETOWN_MAX_RESIDENTS` 配置（默认 1，1–48）。

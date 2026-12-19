# 崂山千问录 · 项目总览

> 赛事：HackFlows-2026（AdventureX Gallery）
> 状态日期：2026-12-19 晚
> 本文档汇总了目前已知的全部信息，可直接用于项目提交页与团队交接。

---

## 一、提交页速填字段

### 项目名称

崂山千问录 · 千问娘崂山道士互动展台

### 一句话介绍（≤160 字）

面向线下展台的竖屏语音交互小程序：千问娘以崂山道长人设迎客，观众用一句话完成求签、观手相、观面相，DeepSeek 实时生成签文与寄语，本机 Qwen3-TTS 合成 Serena 女声，并与 Panthera-HT 六轴机械臂同步摇签。

### 项目简介（≤2000 字）

《崂山千问录》是一款面向线下展台的竖屏语音互动程序，以《聊斋·崂山道士》为故事原型，主视觉是原创角色「千问娘」——一位温柔俏皮的小道长。观众走到展台前，可以直接开口：「请帮我算一卦」。千问娘先问观众想选哪种玩法：抽签、看手相还是看面相，再顺着一句话问出心愿，全程由语音驱动，屏幕只做视觉反馈，操作不依赖鼠标。

核心玩法有三种：

1. **抽签**：观众说「准备好了」后，屏幕上签筒出现，机械臂同步摆动，页面签筒跟随机械臂第六关节的实测角度一起摇晃。摇完停稳等待 5 秒，机械臂自动回到默认姿势。观众说「抽好了」或报出签号（1–18），即可得到签诗与解读，并继续追问「下一步呢」「给我提醒」。
2. **看手相**：摄像头对准手掌，本机 MediaPipe Hand Landmarker 做手掌定位，拍照后把画面与心愿交给 DeepSeek 生成解读，配合同一音色的语音播报；等待期间有安抚语，超时或失败时回退本地寄语。
3. **看面相**：同样在本机完成人脸定位（BlazeFace），拍照后交给多模态模型生成「所见 + 寄语」，不推断身份、心理或命运。

每次解读文字生成后立即开始语音合成，通过本机常驻显存的 Qwen3-TTS 1.7B 进程实时流式播放，24 kHz 单声道 PCM 分块下发，语速以 PyAV atempo 提升到 1.45 倍并保留原声调；固定引导台词与预录寄语直接播放 Serena 温柔版录音。

技术栈：FastAPI + uvicorn（HTTP/WebSocket 一体服务）、原生 JavaScript + WebAudio 前端、faster-whisper small 中文识别、DeepSeek 对话与视觉接口、Qwen3-TTS 1.7B（speech.cpp protocol 4）、Panthera-HT 桌面控制台扩展与机械臂（串口 CAN 控制）。

亮点：语音到机械臂的完整链路（姿态 4 就位 → 第六关节 ±20° 摆动 3 次 → 停稳后等 5 秒 → 预设回默认姿势），页面签筒实时跟随机械臂角度；手相与面相在本地完成视觉定位、只把必要画面发给云端；所有外部服务都留了可插拔的适配器入口。

### 团队与分工

| 姓名 | 角色 | 负责内容 |
|---|---|---|
| 袁永宏 | 队长 · 硬件与机械臂 | Panthera-HT 接入、桌面控制台扩展、姿势 4 就位 / 摇签 / 回默认、实机联调与安全 |
| 王思宇 | 前端与交互体验 | 竖屏展台页面、剧情引导、三玩法界面、签筒与解签展示、全屏与设置面板 |
| 王智 | 语音与大模型 | DeepSeek 意图 / 解签 / 识图、Qwen3-TTS 流式配音与语速、本机 ASR 联调 |
| 单世杰 | 视觉识别与内容素材 | MediaPipe 手相 / 面相本地定位与拍照链路、千问娘视频与配音素材、签库与台词整理 |
| 四人共同 | — | 创意策划、玩法设计、现场布展与演示、文档整理 |

- **参赛赛道**：硬件类
- **演示方式**：现场演示（展台主机 + 机械臂 + 摄像头），工作人员首次授权麦克风
- **邮箱**：【待填】
- **拟选主题**：【待填】；建议标签：语音交互 / 机械臂 / AIGC / 文旅
- **代码仓库**：https://github.com/yyh1223-bit/laoshan-qianwen

---

## 二、项目定位

- **形式**：展台竖屏互动（1080×1920），浏览器全屏运行，手机竖屏自适应。
- **内容**：崂山道士 × 中式占卜（民俗娱乐）主题的沉浸式语音体验。
- **主视觉**：千问娘立绘/视频素材（摇扇、摊手、指签、笑脸等）。
- **灵感参考**：15 强产品表格第 1 名《Parallax》的镜头引导；知乎第一名作品的星空氛围设计。
- **目标**：观众无需操作设备，全程语音完成一次完整仪式，并看到实体机械臂与页面同步摇签。

---

## 三、体验流程

| 阶段 | 用户动作 | 系统反应 |
|---|---|---|
| 待机 | 走近展台 | 千问娘摇扇视频循环，定时语音招揽「路过的客官，可要来卜一卦？」 |
| 唤醒 | 说「请帮我算一卦」 | 进入三选一：抽签 / 看手相 / 看面相 |
| 选择 | 说「抽签」等 | 机械臂前往「姿势 4」；页面显示选项与提示 |
| 心愿 | 说「我想问事业」 | 识别主题（事业/感情/学业/财运/心境）后确认「准备好了」 |
| 抽签 | 说「准备好了」 | 千问娘伸手 → 签筒入场 → 机械臂与页面同步摆动 3 次 |
| 取签 | 说「抽好了」或「第十二签」 | 页面展示签诗与解读，语音同步播报 |
| 追问 | 说「下一步呢」/「谢谢」 | 结合上下文回答，最后送客回待机 |
| 手相/面相 | 说「看手相」/「看面相」→ 喊「准备好了」→ 说「拍照」 | 本机视觉定位 → 拍照 → DeepSeek 识图解读 → 语音播报 → 追问 → 送客 |

---

## 四、功能清单

### 4.1 待机与迎客

- 页面打开即播放原人物摇扇视频（默认待机）。
- 开启语音后招呼客人，待机时约每 30 秒换一句招揽台词。
- 待机时随机切换待机姿态（`pose(4)`/`pose(5)`，约 18 秒一次）。
- 说完话看到「我在听」再回答，避免扬声器回声误触发。
- 待办：摄像头本地人体检测 + 有人停留约 2 秒触发迎客词 + 机械臂挥手（见第九节）。

### 4.2 语音输入与意图

- 本机识别：faster-whisper `small`，中文，CPU int8；音频只在本机服务处理，不写入文件。
- 浏览器语音识别作为备用（需要联网）。
- 唤醒词/关键词：算卦、算算、卜卦、算命、千问娘、帮我算等。
- 阶段判断：「抽签」「看手相」「看面相」「准备好了」「抽好了」「第十二签」「下一步」「谢谢」「回到待机」等。
- DeepSeek 意图识别只在选择与心愿阶段启用；超时 2.6 秒回退原话。
- 语音识别状态由 `/api/status` 的 `asr` 字段暴露（ready/loading）。

### 4.3 抽签

- 18 支签，签库 `LOTS` 与台词在 [script.js](<C:\Users\Didi1\Documents\Codex\2026-12-19\thread-01a28c2c-2958-7bf1-9c8d-776153713164-2\outputs\Laoshan\public\script.js>)。
- 主题：事业 / 感情 / 学业 / 财运 / 心境 / 心愿。
- 摇签后说「抽好了」随机取签，报「一至十八」号则取指定签。
- 解签：DeepSeek 结合签诗与心愿生成约 30 字中文口语解读（最多 42 字）；无密钥或失败时使用本地预写解读。
- 追问沿用本轮上下文（历史文本保留最近约 300 字）。
- 结果页可重听（缓存约 90 秒）。
- 结束自动回待机；可随时说「回到待机」或 Esc 重置。

### 4.4 看手相（观掌）

- 预览在本机完成：MediaPipe Tasks Vision Hand Landmarker。
- 说「拍照」或点按钮，取一张镜内照片 + 本轮心愿发给本机服务，再由服务发给 DeepSeek（图片内存处理）。
- 模型：可接收图片的 DeepSeek 模型；`detail=high`。
- 等待安抚语；人脸/手掌不可辨时要求重拍。
- 超时或失败：页面标注「本地寄语」，用本机定位到的姿态提示 + 预录寄语，追问也给预设建议。
- 源文件：`public/mirror.js`、`public/mirror.css`。

### 4.5 看面相（观相）

- 本机定位：BlazeFace Short Range。
- 拍照后图片最长边 512 像素，发 DeepSeek 识图（`detail=low`）。
- 返回 JSON：`{seen: 一句具体视觉观察, text: 寄语}`；不可辨则 `{"retry": true}`。
- 超时或失败回退本地寄语，等待超过 8.5 秒自动提示。
- 对话内容限制在民俗娱乐与生活寄语。

### 4.6 语音输出

- 固定引导台词：预录 WAV（Serena 温柔版），`public/assets/voice`，替换同名文件即可换声。
- 动态解读/追问：本机 Qwen3-TTS 1.7B Q4（Serena 音色，中文，GPU，seed 138），常驻显存 worker。
- 协议：speech.cpp worker protocol 4；输出 24 kHz 单声道 s16 PCM，分块流式播放。
- 语速：PyAV `atempo` **1.45**（保留原声调）；固定引导与预录寄语按原速。
- 同一进程供抽签、手相、面相共用；切换玩法会停上一轮声音。
- 合成结果在内存保留约 90 秒用于重听。
- 语音模型预热期间仍可播放固定台词。
- 环境变量 `QWEN_LOCAL_DIR` 可指向含 `bin/speech.exe` 与 `Q4.gguf` 的目录。
- 备用：阿里云实时音色适配器入口（`ALIYUN_TTS_URL` / `ALIYUN_TTS_TOKEN` / `ALIYUN_VOICE`），当前按句返回完整音频，未直连实时 WebSocket。

### 4.7 机械臂联动（Panthera-HT）

- 控制台是唯一连接机械臂的进程；网页只通过本机 WebSocket 请求「就位 / 摇签 / 取消」。
- 姿势：姿势 2 = 默认（全关节 0）；姿势 4 = 准备抽签。
- 姿势 4 关节值（rad）：`[1.5268, 1.6129, 1.6996, -0.00754, 0.00503, -0.00628]`。
- 触发：开启对话 → 前往姿势 4；确认抽签 → 第六关节摇摆。
- 摇摆参数：幅度 ±20°，周期参数 0.5 秒，3 次，限速 1 rad/s（受速度限制实际周期更长）。
- 收尾：摇完 → 手腕连续停稳（偏差 ≤0.05 rad 且速度 ≤0.12 rad/s）→ 等待 **5 秒** → 调用默认姿势六关节预设 → 到位后保持位置，夹爪设置不变。
- 等待期间的任何扰动只重新计时，不会取消回程；回位失败自动重试 3 次；16 秒未停稳也继续执行回位。
- 页面跟随第六关节实测角度（显示限幅 ±25°）。
- 保护：心跳 1.2 秒、就位超时、反馈缺失/故障/堵转提醒、`停止`/`Esc`/断开取消；联动中断进入 `armError` 状态，需要说「回到待机」重来。
- 安全：机械臂没有避障，需现场确认路径与签筒固定；急停为硬件。

### 4.8 其他

- 设置面板（H）：识别内容、关闭麦克风、回待机、测试台词。
- 空格按默认剧本推进；Esc 重置；F 全屏。
- 音乐：Ishikari Lore（Kevin MacLeod，CC BY 4.0），循环播放并在对白期间降音量。
- 字体：Ma Shan Zheng（OFL）。

---

## 五、技术架构

```
浏览器 (public/: index.html, app.js, script.js, wrist.js, mirror.js, speech.js, art.js, stage.css)
   │  HTTP /api/*  +  WebSocket /ws
   ▼
本机服务 server.py (FastAPI + uvicorn, 127.0.0.1:8796)
   ├─ local_voice.py ── speech.cpp worker (Qwen3-TTS 1.7B, 常驻显存) ── 24kHz PCM 流
   ├─ faster-whisper small (本机 ASR)
   ├─ panthera_link.py ◄──WebSocket /ws/panthera──► 桌面控制台扩展 qianwen_stage.py
   │                                                      └─ Panthera-HT 机械臂 (COM11 / CAN)
   └─ DeepSeek API (意图 / 解签 / 识图)
```

### 技术栈

| 层 | 技术 |
|---|---|
| 前端 | 原生 HTML/CSS/JS、WebAudio、Canvas、MediaPipe Tasks Vision（Hand Landmarker、BlazeFace） |
| 后端 | Python 3.12、FastAPI、uvicorn、aiohttp、websockets |
| 语音识别 | faster-whisper small（CPU int8） |
| 语音合成 | Qwen3-TTS 1.7B Q4 / speech.cpp worker 协议 4；PyAV atempo 1.45 |
| 大模型 | DeepSeek chat（`deepseek-flash`，`thinking: disabled`；支持图片） |
| 机械臂 | Panthera-HT 六轴 + 夹爪（Livelybot 通信板，串口 CP2102N / COM11） |
| 桌面控制台 | PyQt5 桌面程序 `panthera_desktop.py` + 扩展 `qianwen_stage.py` |

### 关键模块文件

| 文件 | 说明 |
|---|---|
| `outputs/Laoshan/server.py` | 本机服务（HTTP + WS + 静态资源 + 各 /api 路由） |
| `outputs/Laoshan/local_voice.py` | 常驻 TTS 进程封装、PCM 流、atempo 滤镜 |
| `outputs/Laoshan/panthera_link.py` | 网页服务与控制台之间的单连接联动协议 |
| `outputs/Laoshan/panthera/qianwen_stage.py` | 控制台扩展：姿势 4、摇摆、等待 5 秒、回默认姿势 |
| `outputs/Laoshan/panthera/install.py` | 把扩展补丁安装到桌面控制台（备份 .before-qianwen） |
| `outputs/Laoshan/public/app.js` | 页面状态机、语音路由、抽签流程、DeepSeek 调用 |
| `outputs/Laoshan/public/wrist.js` | 机械臂联动状态与心跳、页面角度跟随 |
| `outputs/Laoshan/public/mirror.js` | 手相/面相本地定位与拍照流程 |
| `outputs/Laoshan/public/speech.js` | 语音识别与语音播放 |
| `outputs/Laoshan/public/script.js` | 台词、签库、主题 |
| `outputs/Laoshan/Start.cmd` | 一键启动服务并打开展台页面 |
| `outputs/Laoshan/README.md` | 展台操作、玩法、部署、机械臂、接口说明 |

---

## 六、关键参数表

| 参数 | 值 |
|---|---|
| 网页服务 | `http://127.0.0.1:8796/`（仅回环） |
| 展台分辨率 | 1080×1920 竖屏；手机自适应 |
| ASR | faster-whisper small，中文，CPU int8 |
| ASR 等待 | 阶段意图识别 2.6 秒超时 |
| TTS | Qwen3-TTS 1.7B Q4，Serena，zh，GPU，seed 138 |
| TTS 采样率 | 24 kHz 单声道 s16 |
| TTS 语速 | 1.45 倍（atempo，保留音调） |
| TTS 超时 | 单次生成 22 秒；结果缓存约 90 秒 |
| 识图超时 | 手相 16 秒 / 面相 7 秒（后续请求 12 / 7 秒） |
| 识图回退 | 等待超过 8.5 秒显示「本地寄语」 |
| 面相图片 | 最长边 512 px |
| 机械臂就位 | 姿势 4；速度 ≤0.3 rad/s；力矩 ≤60% |
| 机械臂摇摆 | 第六关节 ±20°，周期参数 0.5 秒，3 次，限速 1 rad/s |
| 机械臂等待 | 停稳后 5 秒（超时保护 17 秒），回默认自动重试 3 次 |
| 机械臂角度显示 | ±25° 限幅 |
| 心跳 | 网页 → 服务 240 ms；服务 → 控制台 150 ms；超时阈值 1.2 秒 |
| 页面超时 | 就位 32 秒；摇签 45 秒 |
| 外部事件接口 | `/api/event`：motion / lot / speech / round |
| 松果 UDP | 9001（`PINE_BIND` / `PINE_IP`） |
| 兼容桥接 | `ARM_BRIDGE`（默认未配置） |

---

## 七、机械臂联调记录

### 当前版本（2026-12-19 晚）

- 位置：`outputs/Laoshan/panthera/qianwen_stage.py`（已安装到 `%LOCALAPPDATA%\PantheraHT\app\qianwen_stage.py`）。
- 控制台入口增加了调试模式 `--stage-auto`：自动连接并开启一次「千问娘联动」，日志写入 `%LOCALAPPDATA%\PantheraHT\stage-auto.log`。
- 测试结果（21:00 前后一轮）：

| 时间 | 事件 |
|---|---|
| 20:59:57 | 姿势 4 到位（最大偏差 0.0427 rad） |
| 21:00:00 | 关节 6 摇摆开始（±20°，0.5 s，3 次，限速 1.0 rad/s） |
| 21:00:05 | 摇签完成，停稳后等待 5 秒 |
| 21:00:10 | 开始回默认姿势 |
| 21:00:15 | 回位到位（最大偏差 0.0013 rad） |

- 网页端结果：轨迹 −20.196° ~ +20.196°；报「第十二签」→ 春雨签（所问 事业）正常显示；说「谢谢」正常回待机；页面无 JS 报错。
- 实测摇摆总时长约 5 秒（3 个周期），因 1 rad/s 限速实际周期长于 0.5 秒设定值。

### 历史问题与处理

| 问题 | 处理 |
|---|---|
| 等待期间位置或速度变化导致自动回程被取消 | 等待逻辑改为「停稳后计时」，扰动只重置计时、不取消回程 |
| 到位判定在最后回中时偶发误判 | 最后回中需连续稳定 0.32 秒 |
| 摇签轨迹曾用自研插值（跟随偏差 0.065 rad 即停） | 改为直接用控制台 `_cmd_wrist_shake` 预设动作，网页跟随实测角度 |
| 定位反馈缺失/超时 | fresh_states 以时间戳判断最新电机状态，>0.12 秒报错 |

---

## 八、已完成与待办

### 已完成

- 网页三玩法（抽签 / 手相 / 面相）与完整语音状态机。
- 60 条台词配音（原版 + 温柔版）、本地 Qwen3-TTS 批量工具。
- DeepSeek 接入（意图识别、解签、识图）。
- 本机文字/图片处理、本地视觉定位组件。
- 本地 TTS 常驻显存 + 流式播放 + 语速 1.45 倍。
- Panthera-HT 机械臂姿势 4、同步摇签、停稳 5 秒回默认姿势，实机验证通过。
- 控制台扩展一键安装与备份；调试模式 `--stage-auto` 与日志。
- 打包产物：`outputs/Laoshan-Portrait.zip`（2026-12-19 20:38 生成，60 MB；之后又改了语速、等待、自动模式，需重新打包）。

### 待办 / 未完成

- 待机迎客的摄像头人体检测（本地检测有人停留约 2 秒 → 播迎客词 + 机械臂挥手一次），目前只有方案。
- 手相 / 面相与实机摄像头的完整联调（本地定位组件与回退逻辑已写，未经实机验证）。
- 阿里云实时 TTS 的直连 WebSocket 适配（目前只有按句返回音频的适配入口）。
- 成品 ZIP 需在最新改动后重新打包。
- 提交页需要准备的图片素材、PDF 附件、演示视频（见第十一节）。

---

## 九、目录与启动

### 项目目录

```
C:\Users\Didi1\Documents\Codex\2026-12-19\thread-01a28c2c-2958-7bf1-9c8d-776153713164-2\
├─ outputs\
│  ├─ Laoshan\                 ← 当前主程序
│  │  ├─ server.py             ← 本机服务（端口 8796）
│  │  ├─ local_voice.py        ← 本地流式配音（TEMPO=1.45）
│  │  ├─ panthera_link.py      ← 联动协议
│  │  ├─ panthera\             ← 控制台扩展源码与安装脚本
│  │  ├─ public\               ← 前端页面与素材
│  │  ├─ Start.cmd             ← 展台启动入口
│  │  └─ README.md
│  ├─ Laoshan-Portrait.zip     ← 打包产物（需重打）
│  └─ 预览截图：待机预览.png / 抽签预览.png / 解签预览.png / 手相解读.png / 面相解读.png / 三种玩法.png
├─ work\                       ← 开发与测试脚本、截图、日志、Panthera 源码副本
└─ …

C:\Users\Didi1\Documents\Codex\2026-12-19\new-chat\      ← 初版项目
└─ outputs\voice-20261219\                               ← 60 条配音批次（原版 / Soft-WAV 温柔版）

%LOCALAPPDATA%\PantheraHT\
├─ app\panthera_desktop.py     ← 桌面控制台（已打扩展补丁）
├─ app\qianwen_stage.py        ← 联动扩展
├─ app\panthera_poses.json     ← 姿势 2 / 姿势 4
├─ stage-link.json             ← 联动鉴权
└─ stage-auto.log              ← 调试模式日志
```

### 启动

```powershell
# 1) 启动展台服务（会打开浏览器页面）
cd "C:\Users\Didi1\Documents\Codex\2026-12-19\thread-01a28c2c-2958-7bf1-9c8d-776153713164-2\outputs\Laoshan"
.\Start.cmd

# 2) 启动控制台（正常模式，手动勾选联动）
%LOCALAPPDATA%\PantheraHT\启动 Panthera 桌面控制台.cmd

# 3) 启动控制台（调试模式：自动连接 + 自动联动一次）
%LOCALAPPDATA%\PantheraHT\runtime\pythonw.exe "%LOCALAPPDATA%\PantheraHT\app\panthera_desktop.py" --stage-auto
```

- 网页默认地址：`http://127.0.0.1:8796/`（只开一个展台页面）。
- 现场用 Edge 或 Chrome，按 F 全屏。
- 工作人员首次点「开启语音」并允许麦克风。
- 控制台勾选「千问娘联动」并确认后显示「已联动 · 等待对话」。
- 重新安装控制台扩展：`py -3 outputs\Laoshan\panthera\install.py`，之后重开控制台。
- 分发用的 `.env` 不放进压缩包；缺失时用本地预写解读与固定配音。

### 测试脚本（work 与 D:\deepseek ha 下）

- `arm_full_test.py`：完整互动 + 机械臂流程的 Playwright 实机测试。
- `measure_voice.py`：测量动态语音时长与字/秒。
- `tempo_test.py`：固定文本下 1.15 / 1.30 / 1.45 三档语速对比。

### GitHub 仓库

公开仓库：https://github.com/yyh1223-bit/laoshan-qianwen （main 分支）

- 已通过 GitHub Git Data API 上传（本机到 github.com:443 的连接不稳定，改用 api.github.com）。
- 远端包含全部 103 个文件（`PROJECT.md`、`PROJECT-INTRO.md`、程序与素材）。`.env`、`__pycache__`、`.venv` 未入库；模型权重（`Q4.gguf`、`speech.exe`）与配音批次目录不在仓库内。
- 本地 `outputs/Laoshan` 有自己的提交历史（7 次提交），远端为快照提交。后续本机网络可用时，先对齐再推送：

```powershell
cd "C:\Users\Didi1\Documents\Codex\2026-12-19\thread-01a28c2c-2958-7bf1-9c8d-776153713164-2\outputs\Laoshan"
git fetch origin
git pull --allow-unrelated-histories origin main   # 或 git push --force-with-lease origin main 用本地历史覆盖
```

公开仓库前确认 `.env` 未入库，模型权重（`Q4.gguf`、`speech.exe`）与配音批次目录不随仓库分发。

---

## 十、素材与署名

| 素材 | 说明 |
|---|---|
| 千问娘视频 | 原项目素材（摇扇、表情、伸手等） |
| 音乐 | Ishikari Lore — Kevin MacLeod（incompetech.com），CC BY 4.0 |
| 字体 | Ma Shan Zheng，OFL（`public/assets/OFL.txt`） |
| 视觉定位组件 | MediaPipe Tasks Vision（Hand Landmarker、BlazeFace），Apache 2.0，位于 `public/assets/vision` |
| 配音 | Qwen3-TTS Serena 温柔版，本地生成 |

---

## 十一、提交页清单（HackFlows-2026）

| 项目 | 要求 | 当前状态 |
|---|---|---|
| 项目名称 | ≤120 字 | 崂山千问录 · 千问娘崂山道士互动展台 |
| 一句话介绍 | ≤160 字 | 见第一节 |
| 项目简介 | ≤2000 字 | 见第一节 |
| Markdown 详细说明 | 不限 | 本文档 |
| 团队信息 | 公开姓名、邮箱、分工 | 袁永宏 · 王思宇 · 王智 · 单世杰（分工见第一节）；邮箱【待填】 |
| 拟选主题 / 赛道 / 标签 / 技术栈 | 按活动配置 | 赛道：硬件类；主题【待填】；标签：语音交互 / 机械臂 / AIGC / 文旅；技术栈见第五节 |
| Demo / 代码仓库 / 视频链接 | 可访问链接 | 现场演示；GitHub 仓库 https://github.com/yyh1223-bit/laoshan-qianwen ；视频【待填】 |
| 图片素材 | 16:9，主体居中 4:3；JPG/PNG/WebP/GIF/AVIF；单张 ≤5 MiB；≤30 个 | 已有预览截图（`outputs/` 下）；未裁切 |
| PDF 附件 | ≤10 份，单份 ≤10 MiB，总计 ≤128 MiB | 【待填】 |

---

## 十二、已知限制与注意事项

- DeepSeek 识图依赖网络与账号额度；断网时手相/面相走本地寄语，抽签走本地解读。
- 动态语音依赖原电脑的语音模型与推理程序；迁移后需设置 `QWEN_LOCAL_DIR`。
- 机械臂按预设关节动作运行，没有避障；需现场确认路径、签筒固定与急停。
- 页面/软件「停止」不代替硬件急停。
- 展示环境建议固定 IP 回环访问；服务只监听 127.0.0.1。
- `.env` 内含 DeepSeek API 密钥，禁止对外分发；公开 ZIP 已排除密钥与模型权重。
- 语音识别使用本机 faster-whisper；浏览器识别为备用，会联网。

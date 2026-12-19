# 文件功能表

仓库共 104 个文件（根目录 11 个、panthera 2 个、前端 9 个、素材 82 个）。

## 一、根目录（程序入口与文档）

| 文件 | 大小 | 功能 |
|---|---|---|
| [server.py](server.py) | 20.6 KB | 本机服务：静态页面、`/api/*` 路由、WebSocket `/ws` 与 `/ws/panthera`、DeepSeek 调用、识图、语音接口、事件接口 |
| [local_voice.py](local_voice.py) | 7.7 KB | Qwen3-TTS 1.7B 常驻进程封装、流式 PCM、PyAV atempo 1.45 倍语速 |
| [panthera_link.py](panthera_link.py) | 5.7 KB | 网页服务与桌面控制台之间的单连接联动协议（心跳、取消、故障） |
| [Start.cmd](Start.cmd) | 982 B | 一键启动：探测 Python 3.12、Qwen 模型目录、faster-whisper 缓存，运行 `server.py` |
| [requirements.txt](requirements.txt) | 138 B | Python 依赖清单 |
| [.env.example](.env.example) | 192 B | 环境变量模板（密钥占位，真实 `.env` 未入库） |
| [.gitignore](.gitignore) | 28 B | 忽略 `.env`、`__pycache__`、`.venv` |
| [README.md](README.md) | 13.3 KB | 展台使用说明：启动、语音操作、手相/面相、流式配音、机械臂联动、接口、素材署名 |
| [PROJECT.md](PROJECT.md) | 23.1 KB | 项目总览：提交页字段、架构、参数、联调记录、团队分工 |
| [PROJECT-INTRO.md](PROJECT-INTRO.md) | 10.7 KB | 1500 字项目详细说明 + 代码附录 |

## 二、机械臂控制台扩展（`panthera/`）

| 文件 | 大小 | 功能 |
|---|---|---|
| [qianwen_stage.py](panthera/qianwen_stage.py) | 22.0 KB | 控制台扩展：姿势 4 就位、第六关节 ±20° 摇摆 3 次、停稳等 5 秒、回默认姿势；心跳/取消/故障保护；`--stage-auto` 自动联动 |
| [install.py](panthera/install.py) | 3.6 KB | 给桌面控制台打扩展补丁并自动备份原程序（`.before-qianwen`） |

## 三、前端代码（`public/`）

| 文件 | 大小 | 功能 |
|---|---|---|
| [index.html](public/index.html) | 3.6 KB | 页面骨架：竖屏布局、设置面板、按钮 |
| [stage.css](public/stage.css) | 9.0 KB | 主界面样式：山海星空背景、签筒、签文卡片、按钮 |
| [mirror.css](public/mirror.css) | 3.1 KB | 手相/面相取景界面样式 |
| [app.js](public/app.js) | 15.8 KB | 页面状态机、语音路由、抽签流程、追问、送客、WebSocket 连接 |
| [art.js](public/art.js) | 4.2 KB | 立绘、签筒、签文卡片的 Canvas 绘制 |
| [script.js](public/script.js) | 6.5 KB | 台词库 `LINES`、十八支签 `LOTS`、主题词 |
| [speech.js](public/speech.js) | 10.3 KB | 语音识别（本机/浏览器）、语音播放、PCM 流播放 |
| [wrist.js](public/wrist.js) | 3.1 KB | 机械臂联动状态、心跳、页面签筒跟随角度 |
| [mirror.js](public/mirror.js) | 12.4 KB | 手相/面相本地定位（MediaPipe）与拍照流程 |

## 四、多媒体素材

### 千问娘视频与立绘（`public/assets/qianwen/`）

| 文件 | 大小 | 功能 |
|---|---|---|
| `01_idle_loop.mp4` | 3.9 MB | 待机摇扇循环 |
| `02_inspect_palm_loop.mp4` | 3.8 MB | 看手相（摊掌/端详）循环 |
| `03_guide_shake_loop.mp4` | 3.9 MB | 引签/摇签（伸手）循环 |
| `04_speaking_loop.mp4` | 3.8 MB | 说话循环 |
| `05_tsundere_loop.mp4` | 3.4 MB | 傲娇表情循环 |
| `06_proud_loop.mp4` | 3.5 MB | 得意表情循环 |
| `still.jpg` | 285 KB | 静态立绘（加载占位） |

### 视觉定位组件（`public/assets/vision/`）

| 文件 | 大小 | 功能 |
|---|---|---|
| `vision.js` | 138 KB | MediaPipe Tasks Vision 运行时 |
| `face.tflite` | 230 KB | BlazeFace 人脸检测模型（面相定位） |
| `hand_landmarker.task` | 7.8 MB | Hand Landmarker 手掌关键点模型（手相定位） |
| `wasm/vision_wasm_internal.js` / `.wasm` | 204 KB / 9.6 MB | SIMD 版 WASM 运行时 |
| `wasm/vision_wasm_nosimd_internal.js` / `.wasm` | 204 KB / 9.4 MB | 非 SIMD 版 WASM 运行时 |
| `LICENSE.txt` | 11.4 KB | Apache 2.0 许可 |

### 背景音乐与字体（`public/assets/`）

| 文件 | 大小 | 功能 |
|---|---|---|
| `ishikari-lore.mp3` | 6.7 MB | 循环背景音乐（Kevin MacLeod，CC BY 4.0） |
| `ma.ttf` | 5.9 MB | Ma Shan Zheng 中文书法字体 |
| `OFL.txt` | 4.4 KB | 字体许可 |

### 配音 WAV（`public/assets/voice/`，共 64 个）

| 文件 / 分组 | 数量 | 功能 |
|---|---|---|
| `lot1.wav` ~ `lot18.wav` | 18 | 十八支签的签诗念白（破浪、乘风、知止、听潮、登云、借月、惊雷、扬帆、松间、归舟、拾级、春雨、逐日、东风、留白、琴心、长明、清泉） |
| `work / love / study / money / life / free` | 6 | 各主题的预写解读台词（事业/感情/学业/财运/心境/心愿） |
| `nextWork / nextLove / nextStudy / nextMoney / nextLife / nextFree` | 6 | 各主题「下一步」追问的预写回答 |
| `invite / greet / hello / choose / wish / ready / show / drawn / more / end / bye` | 11 | 抽签流程固定对白：招揽、打招呼、选择、问心愿、准备、签筒入场、取签、追问、送客 |
| `wait / rethink / invalid / listen / later / caution / ponder / holdOn` | 8 | 辅助对白：等待、换心愿、签号无效、我在听、暂不开放、提醒、思考、稍候 |
| `mirrorWish / palmReady / faceReady / palmFrame / faceFrame / observing` | 6 | 手相/面相流程：问心愿、准备就绪、取景提示、观察 |
| `cameraFail / blurry / visionFail / mirrorHelp / mirrorWait / mirrorAgain / mirrorChoose / mirrorBye / moreMirror` | 9 | 手相/面相异常与收尾：镜头失败、模糊、识别失败、引导、等待、再来一次、换玩法、送客、追问 |

## 五、仓库标签

`voice-assistant` · `robot-arm` · `panthera-ht` · `qwen3-tts` · `deepseek` · `mediapipe` · `fastapi` · `hackathon` · `laoshan`

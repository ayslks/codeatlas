<div align="center">

# CodeAtlas（代码地图集）

**本地优先、静态依赖分析打底、AI 语义增强的代码库交互式架构图谱与 15 分钟渐进式源码导览生成器 —— 零幻觉、零 API Key 即可开箱即用。**

<p>
  <a href="./README.md">English</a> ·
  <a href="./README.zh-CN.md"><strong>简体中文</strong></a>
</p>

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-brightgreen.svg" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Offline-Zero%20API%20Key-10b981.svg" alt="零 Key 离线可用" />
  <img src="https://img.shields.io/badge/Languages-TS%20%7C%20JS%20%7C%20Python%20%7C%20Go%20%7C%20Rust-6366f1.svg" alt="支持语言" />
  <img src="https://img.shields.io/badge/LLM-OpenAI%20%7C%20Claude%20%7C%20Gemini%20%7C%20Ollama-0ea5e9.svg" alt="多模型适配" />
</p>

<br />

<img src="./docs/demo.gif" alt="CodeAtlas 15 秒交互演示" width="100%" />

<p><em>零 Key 启动页 → 实时生成交互架构画布 → 渐进式导览 Spotlight 联动 → 语法高亮源码检查器 → 文件级依赖视图</em></p>

</div>

---

## 为什么选择 CodeAtlas？

市面上的“仓库转架构图”工具大多只把文件树和 README 喂给大模型，让它去“猜”模块间如何调用——结果经常出现**幻觉连线**、Mermaid 语法报错，而且依赖云端服务，私有代码仓库根本不敢用。

**CodeAtlas 彻底反转了这条流水线：**

- **真实静态分析打底（零幻觉）**：真正解析代码中的导入语句、`tsconfig.json` 路径别名、Monorepo workspace 包依赖、`go.mod`、`Cargo.toml`、Python 相对导入、导出符号、PageRank 中心度枢纽以及 Tarjan 强连通分量（SCC）循环依赖。图上的每一条箭头 100% 源自真实代码。
- **零 API Key 离线即用**：不配任何模型 Key，加上 `--no-ai` 即可秒出可交互的真实架构图、循环依赖体检与确定性渐进式阅读路线。
- **架构画布与「15 分钟源码导览」联动**：点击 **Next**（或按键盘 `→` / `←` 方向键），左侧 React Flow 画布自动 Spotlight 聚焦当前模块与动画调用链路，右侧同步展示带行号高亮的真实源码与设计解读。
- **多模型 AI 增强 + Ground-Truth 防幻觉校验**：可选接入 **OpenAI**（含 DeepSeek、OpenRouter、Groq、vLLM 等兼容接口）、**Anthropic Claude**、**Google Gemini** 或 **本地 Ollama**。模型输出会经过严格的 Zod Schema 与真实节点集合校验，自动剔除幻觉引用，异常时优雅降级至静态模式。
- **三合一交付形态**：
  1. **单文件交互式 HTML（`codeatlas.html`）**：零外部依赖，离线双击即可浏览，也可直接部署至 GitHub Pages。
  2. **静态验证版 `ARCHITECTURE.md`**：内置语法安全的 Mermaid 架构图、模块清单与阅读路线，可直接提交到项目文档。
  3. **本地 Web Studio 控制台（`codeatlas serve`）**：浏览器粘贴本地目录或 GitHub 链接，实时 SSE 查看分析进度并自动探测本机 Ollama 模型。

---

## 同类工具横向对比

| 核心能力 | **CodeAtlas** | 常见云端 Wiki / 文件树猜图工具 |
| :--- | :---: | :---: |
| 100% 真实静态导入图谱（杜绝幻觉连线） | ✅ | ❌ |
| **零 API Key** 离线直接可用 | ✅ | ❌ |
| 100% 本地运行，私有公司代码绝对安全 | ✅ | ⚠️ 需上传云端或授 Token |
| 自动检测循环依赖（Tarjan SCC 算法） | ✅ | ❌ |
| 交互画布 + 分步源码导览 Spotlight 联动 | ✅ | ❌ |
| 多模型兼容（OpenAI / Claude / Gemini / 本地 Ollama） | ✅ | ⚠️ 绑定单一模型 |
| 一键导出单文件 HTML + `ARCHITECTURE.md` | ✅ | ⚠️ 仅部分支持 |

---

## 30 秒快速上手

### 1. 零 API Key 分析本地目录或任意 GitHub 仓库

```bash
# 分析当前目录，生成 .codeatlas-out/codeatlas.html 与 ARCHITECTURE.md 并自动打开
npx codeatlas analyze . --no-ai --lang zh --open

# 分析任意 GitHub 仓库（支持完整 URL 或 owner/repo 短写法）
npx codeatlas analyze owner/repo --no-ai --lang zh --open

# 同时导出单文件 HTML、Markdown 文档与 JSON 中间表示
npx codeatlas analyze . --no-ai --lang zh --format html,md,json
```

### 2. 启动本地 Web Studio 可视化控制台

```bash
npx codeatlas serve --open
# 浏览器自动打开 http://127.0.0.1:4173，粘贴任意 GitHub 链接或本地目录即可实时分析！
```

### 3. 开启 AI 语义架构解读与导览（可选）

```bash
# 100% 本地免费（自动调用 Ollama）
npx codeatlas analyze . --provider ollama --model qwen2.5-coder:7b --lang zh --open

# OpenAI 或任意 OpenAI 兼容接口（DeepSeek / OpenRouter / Groq / vLLM）
OPENAI_API_KEY=sk-... npx codeatlas analyze . --provider openai --model gpt-4o-mini --lang zh

# Anthropic Claude
ANTHROPIC_API_KEY=sk-ant-... npx codeatlas analyze . --provider anthropic --lang zh

# Google Gemini
GEMINI_API_KEY=... npx codeatlas analyze . --provider gemini --lang zh
```

---

## v0.1 支持语言

| 语言 | 静态分析深度 |
| :--- | :--- |
| **TypeScript / JavaScript** | 官方 TypeScript Compiler API AST 解析（`import`、`export ... from`、`require`、动态 `import()`）、`tsconfig.json` 路径别名、Monorepo workspace 包解析与导出符号定位 |
| **Python** | 相对导入（`from ..pkg import`）与绝对导入、`__init__.py` 及 `src/` 目录结构、剥离文档字符串与注释、顶层类/函数提取 |
| **Go** | 解析 `go.mod` 模块路径、单行/分组 `import (...)` 块、大写导出 `func` / `struct` / `interface` 提取 |
| **Rust** | 解析 `Cargo.toml` crate 信息、`mod` 声明、`use crate::` / `super::` / `self::`、提取 `pub` 结构体/枚举/Trait/函数 |
| **其他语言** | 自动按目录层级聚类、统计代码行数并提供交互式文件浏览 |

---

## 自举架构图（CodeAtlas 分析自身）

以下架构图由 `npm run dogfood`（`codeatlas analyze . --no-ai`）在 **约 110ms** 内对 CodeAtlas 自身仓库静态生成——共识别 17 个模块、24 条真实跨模块依赖，**0 循环依赖（纯净 DAG）**：

```mermaid
flowchart TD
  subgraph G1["Entry & Interfaces"]
    M1["cli (7 files)"]
    M12["viewer (3 files)"]
    M13["viewer/components (8 files)"]
    M14["viewer/types (1 file)"]
    M15["viewer/utils (2 files)"]
  end
  subgraph G2["Core Engine"]
    M3["core (3 files)"]
    M4["core/analyzers (7 files)"]
    M6["core/graph (1 file)"]
    M9["core/tour (1 file)"]
  end
  subgraph G3["Infrastructure"]
    M5["core/exporters (3 files)"]
    M7["core/ingest (1 file)"]
    M8["core/llm (3 files)"]
  end
  subgraph G4["Shared Foundations"]
    M10["core/types (1 file)"]
  end
  M1 -->|2 imports| M3
  M12 --> M3
  M12 -->|5 imports| M13
  M13 -->|7 imports| M15
  M13 -->|7 imports| M14
  M15 -->|2 imports| M14
  M14 --> M3
  M3 -->|8 imports| M4
  M3 -->|2 imports| M6
  M3 -->|2 imports| M9
  M3 -->|5 imports| M5
  M3 -->|6 imports| M8
  M3 -->|2 imports| M7
  M4 -->|7 imports| M7
  M6 --> M4
  M6 --> M7
  M4 -->|6 imports| M10
  M5 -->|3 imports| M10
  M6 --> M10
  M7 --> M10
  M8 -->|3 imports| M10
  M9 --> M10
```

---

## CLI 完整参数

```bash
codeatlas analyze <target> [options]   # 默认命令（也可直接运行 `codeatlas <target>`）
  -o, --out <dir>          产物输出目录（默认：.codeatlas-out）
  -f, --format <list>      输出格式，逗号分隔：html,md,json（默认：html,md）
  --no-ai                  强制离线静态分析模式，不请求任何大模型
  --provider <name>        模型厂商：openai | anthropic | gemini | ollama
  --model <name>           指定模型名称
  --base-url <url>         自定义 API Base URL（支持 DeepSeek / OpenRouter / vLLM / Ollama）
  -b, --branch <name>      指定远程 Git 仓库分支
  --max-files <number>     超大仓库文件扫描上限（默认：600）
  --include-tests          将测试文件纳入依赖图谱
  --lang <en|zh>           导览与文档语言（默认：en，支持 zh）
  --open                   生成完成后自动在默认浏览器打开 codeatlas.html

codeatlas serve [options]  # 别名：`codeatlas ui`
  -p, --port <number>      服务端口（默认：4173）
  -H, --host <host>        监听地址（默认：127.0.0.1）
  --open                   自动打开 Web Studio 控制台

codeatlas init             # 在当前目录生成 .codeatlasrc.json 示例配置
```

---

## 本地开发与贡献

```bash
git clone https://github.com/ayslks/codeatlas.git
cd codeatlas
npm install
npm run typecheck
npm run build
npm test
npm run dogfood   # 对自身运行自举分析 -> .codeatlas-demo/
```

欢迎阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 为 CodeAtlas 添加新的语言静态分析器（如 Java、C/C++、PHP、Ruby 等）或改进交互体验！

---

## 开源协议

基于 [MIT](./LICENSE) 协议开源。如果这个项目帮你省下了读陌生源码的时间，欢迎点一颗 ⭐ Star！

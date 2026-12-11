# InkFrame — 零基础 ESP32-S3 墨水屏无线相框

> 面向零基础新手的开源黑白 / 4灰阶电子墨水屏无线相框。免装 App、免焊接、内置浏览器硬件模拟器与零依赖 Node.js 演示服务，几分钟即可在电脑/手机上体验完整效果，并一键烧录到 ESP32-S3 实体设备。

[![CI](https://github.com/sysu19351015/ink-screen/actions/workflows/ci.yml/badge.svg)](https://github.com/sysu19351015/ink-screen/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## 核心特性

- **局域网 Web / PWA 手机端应用**：手机浏览器打开即可使用，支持添加到主屏幕（PWA 离线缓存），免装任何 App。
- **单图 & 多图批量上传**：支持从手机相册一次选择多张照片，自动裁剪、抖动转换并排队推送到墨水屏。
- **黑白 2 色 (1-bit) & 4 灰阶 (2-bit) 专业抖动**：
  - 内置 **Floyd-Steinberg**、**Atkinson**、**4×4 Bayer 有序抖动** 三种算法；
  - 支持亮度、对比度、Gamma 实时调节；
  - 交互式手势/鼠标裁剪、缩放、旋转与实时墨水屏效果预览。
- **多图轮播与低功耗控制**：
  - 自定义轮播间隔（分钟级）、顺序 / 随机播放；
  - 夜间免打扰时段（Quiet Hours）自动跳过刷新；
  - 相册拖拽/按钮排序、删除、一键立即上屏；
  - ESP32-S3 深度睡眠（Deep Sleep）模式，电池续航可达数周至数月。
- **✨ 墨水屏创意工坊（社区热门玩法合集）**：
  - **✍️ 手绘涂鸦与家庭留言板**：手机触屏 4 灰阶手绘、撤销、留言板/请勿打扰模板与文字印章；
  - **📅 极简日历与倒计时**：当月高亮日历、年度进度条与自定义纪念日/目标倒计时；
  - **📜 每日诗词与文学卡片**：精选诗词名句库、横排/竖排古风排版与篆刻方印；
  - **🌤️ TRMNL 风格桌面仪表盘**：免 Key Open-Meteo 实时天气（带离线降级）+ 桌面状态牌 + To-Do 清单；
  - **📶 访客 Wi-Fi 扫码卡片**：零依赖纯 JS 标准二维码生成，放在客厅扫码免密连 Wi-Fi。
- **零硬件提前体验**：
  - 内置**浏览器墨水屏硬件模拟器**（带真实黑白闪烁刷新动画、多尺寸分辨率切换）；
  - **零依赖 Node.js 本地演示服务器**（无需 `npm install`，只要有 Node.js 18+ 即可运行）。
- **零基础实体制作**：
  - 完整的 ESP32-S3 PlatformIO 固件（Captive Portal 热点配网 + mDNS `inkframe.local` + LittleFS 存储 + GxEPD2 驱动）；
  - 详尽的[免焊接硬件采购与烧录指南](docs/HARDWARE_GUIDE.md)。

---

## 系统架构

```mermaid
flowchart LR
    Phone["📱 手机浏览器 / PWA\n裁剪 · 抖动 · 预览 · 批量上传"]
    Phone -->|"HTTP REST API\n(INK1 二进制帧 + JSON)"| Target
    subgraph Target["运行目标（二选一，协议完全一致）"]
        Node["💻 Node.js 本地演示服务器\n+ 浏览器墨水屏模拟器"]
        ESP["🔌 ESP32-S3 实体相框\nLittleFS + GxEPD2 + Deep Sleep"]
    end
    ESP -->|"SPI"| Panel["🖼️ 黑白 / 4灰阶 墨水屏\n(4.2\" / 5.83\" / 7.5\")"]
```

---

## 30 秒快速体验（无需任何硬件）

只需安装 [Node.js](https://nodejs.org/)（18+），无需 `npm install`：

```bash
git clone https://github.com/sysu19351015/ink-screen.git
cd ink-screen
node server/server.js
```

启动后在浏览器打开 `http://localhost:3000`（同一 Wi-Fi 下手机也可直接访问终端显示的局域网 IP）：
1. 顶部内置 **墨水屏硬件模拟器**，实时呈现当前画面与 e-ink 刷新闪烁效果；
2. 点击 **上传照片**，体验裁剪、旋转、1-bit / 2-bit 4灰阶切换与三种抖动算法对比；
3. 在 **相册管理** 中排序/切换照片，在 **轮播设置** 中配置自动轮播与夜间免打扰。

---

## 项目结构

```text
inkframe-epaper/
├── web/                    # 手机端 PWA 前端（零构建依赖，纯 HTML/CSS/ESM）
│   ├── index.html          # 主界面（模拟器 + 上传裁剪 + 相册 + 设置）
│   ├── manifest.json       # PWA 清单
│   ├── sw.js               # Service Worker 离线缓存
│   ├── css/style.css       # 响应式亮/暗主题样式
│   └── js/                 # 模块化算法、编解码、裁剪、模拟器与控制器
├── server/                 # 零依赖 Node.js 本地演示服务器
│   ├── server.js           # HTTP 静态托管 + REST API 服务
│   ├── storage.js          # 本地磁盘相册与配置持久化
│   └── sample-generator.js # 首次启动自动生成示例 INK1 帧
├── firmware/               # ESP32-S3 PlatformIO 固件
│   ├── platformio.ini      # 常见 ESP32-S3 开发板配置
│   ├── include/            # 引脚预设、配置、模块头文件
│   └── src/                # Wi-Fi Captive Portal、LittleFS、GxEPD2、Web API、Deep Sleep
├── scripts/                # 辅助构建脚本（前端资源 gzip 打包为 C 头文件）
├── shared/                 # INK1 二进制帧格式与协议规范
├── tests/                  # Node.js 内置 test runner 自动化测试
└── docs/                   # 零基础硬件指南、API 文档与排错 FAQ
```

---

## 运行自动化测试

```bash
node --test tests/*.test.js
```

---

## 文档导航

- [零基础免焊接硬件采购与烧录指南](docs/HARDWARE_GUIDE.md)
- [墨水屏创意工坊玩法指南](docs/CREATIVE_MODES.md)
- [INK1 二进制图像协议说明](shared/protocol.md)
- [HTTP REST API 接口文档](docs/API.md)
- [常见问题与排错指南 (FAQ)](docs/TROUBLESHOOTING.md)

---

## License

[MIT](LICENSE)

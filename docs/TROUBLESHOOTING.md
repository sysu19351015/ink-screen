# 常见问题与排错指南 (FAQ)

## 1. 本地演示服务器

### Q：运行 `node server/server.js` 提示 `SyntaxError: Cannot use import statement`？
- 请确认 Node.js 版本 >= 18（运行 `node -v` 检查），并确保在项目根目录运行。

### Q：手机打不开局域网地址 `http://192.168.x.x:3000`？
- 请确认手机与电脑连接在**同一个 Wi-Fi**；
- Windows 防火墙可能会拦截 3000 端口，请在弹窗中允许 Node.js 访问专用网络。

---

## 2. ESP32-S3 烧录与配网

### Q：PlatformIO 上传固件时提示找不到串口或超时？
1. 更换一根**支持数据传输**的 Type-C 线；
2. 按住板子上的 **`BOOT`** 键不放，再短按一次 **`RST`** 键，松开 `BOOT` 键即可手动进入下载模式；
3. Windows 如仍无 COM 口，请安装 CH340 / CP2102 或 ESP32-S3 原生 USB CDC 驱动。

### Q：连不上家里 Wi-Fi？
- ESP32-S3 仅支持 **2.4GHz Wi-Fi**，不支持 5GHz 频段；
- 如果路由器开启了双频合一，请临时拆分 2.4G 频段或关闭 WPA3-Only 模式。

### Q：墨水屏完全不刷新或花屏？
1. 核对 `docs/HARDWARE_GUIDE.md` 中的 8 根线序，特别检查 `CS / DC / RST / BUSY` 是否接反；
2. 确认 `platformio.ini` 选择的环境与屏幕型号一致（如 7.5" V2 对应 `esp32s3_7in5_v2`）；
3. 检查 FPC 排线金手指方向是否插紧并锁好卡扣。

### Q：开启 Deep Sleep 后手机连不上网页了？
- 这是正常省电行为！深度睡眠期间 Wi-Fi 关闭以延长电池续航。
- 只需短按一下 ESP32-S3 板载的 **`BOOT`（唤醒）按键**，设备会亮起并保持 2 分钟在线窗口供手机上传新照片。

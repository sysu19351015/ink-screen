# INK1 二进制帧格式与设备配置协议

InkFrame 在浏览器端完成裁剪、灰阶转换与抖动计算，并将结果打包为紧凑的 **INK1** 二进制帧上传至 Node.js 演示服务器或 ESP32-S3 实体设备。这样可以完全消除 MCU 端解码 JPEG/PNG 的内存瓶颈。

## 1. INK1 二进制帧结构

所有多字节整数均为 **Little-Endian（小端序）**。

| 偏移 (Bytes) | 长度 | 类型 | 字段 | 说明 |
| --- | --- | --- | --- | --- |
| `0..3` | 4 | `char[4]` | `magic` | 固定 ASCII `"INK1"` (`0x49 0x4E 0x4B 0x31`) |
| `4` | 1 | `uint8` | `version` | 协议版本，当前为 `1` |
| `5` | 1 | `uint8` | `bpp` | 每像素位数：`1`（黑白 2 色）或 `2`（4 灰阶） |
| `6..7` | 2 | `uint16` | `width` | 图像宽度（像素，如 `800`） |
| `8..9` | 2 | `uint16` | `height` | 图像高度（像素，如 `480`） |
| `10` | 1 | `uint8` | `flags` | 标志位（保留，默认 `0`） |
| `11` | 1 | `uint8` | `reserved` | 保留字节，固定 `0` |
| `12..15` | 4 | `uint32` | `payloadLen` | 像素数据字节数 |
| `16..` | `payloadLen` | `uint8[]` | `payload` | 按行紧凑排列的 MSB-first 像素流 |

### 像素编码规则

- **1-bit 黑白模式 (`bpp = 1`)**：
  - 每行字节数 `rowStride = ceil(width / 8)`，每字节存放 8 个像素（高位 MSB 在左）。
  - `0` = 黑色 (`#000000`)，`1` = 白色 (`#FFFFFF`)。
  - 800×480 图像仅占 **48,016 字节**（约 47 KB）。
- **2-bit 4 灰阶模式 (`bpp = 2`)**：
  - 每行字节数 `rowStride = ceil(width / 4)`，每字节存放 4 个像素（高位 MSB 在左）。
  - `0b00` (0) = 纯黑 (`0`)
  - `0b01` (1) = 深灰 (`85`)
  - `0b10` (2) = 浅灰 (`170`)
  - `0b11` (3) = 纯白 (`255`)
  - 800×480 图像仅占 **96,016 字节**（约 94 KB）。

## 2. 常见墨水屏尺寸预设

| Preset ID | 名称 | 分辨率 | 适用面板 |
| --- | --- | --- | --- |
| `7.5-800x480` | 7.5 英寸横屏（默认） | `800 × 480` | Waveshare / Good Display 7.5" V2 |
| `5.83-648x480` | 5.83 英寸横屏 | `648 × 480` | Waveshare 5.83" V2 |
| `4.2-400x300` | 4.2 英寸横屏 | `400 × 300` | Waveshare 4.2" V2 |
| `7.5-480x800` | 7.5 英寸竖屏 | `480 × 800` | 竖放相框模式 |

## 3. 设备配置 JSON Schema

```json
{
  "deviceName": "InkFrame",
  "panelPreset": "7.5-800x480",
  "width": 800,
  "height": 480,
  "defaultBpp": 2,
  "slideshowEnabled": true,
  "intervalMinutes": 30,
  "order": "sequential",
  "quietHoursEnabled": true,
  "quietStart": "23:00",
  "quietEnd": "07:00",
  "deepSleepEnabled": true,
  "currentPhotoId": null
}
```

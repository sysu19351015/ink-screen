# InkFrame HTTP REST API 文档

Node.js 本地演示服务器与 ESP32-S3 实体固件共享完全一致的 REST API，方便二次开发或对接 Home Assistant / 自动化脚本。

## 端点一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/status` | 获取设备运行状态、平台类型、局域网 IP、相册数量与免打扰状态 |
| `GET` | `/api/config` | 获取当前设备与轮播配置 JSON |
| `PUT` | `/api/config` | 更新设备与轮播配置（支持部分字段更新） |
| `GET` | `/api/photos` | 获取相册元数据列表与 `currentPhotoId` |
| `POST` | `/api/photos?name=...&display=1` | 上传 INK1 二进制帧（`Content-Type: application/octet-stream`） |
| `GET` | `/api/photos/:id/bin` | 下载指定照片的原始 INK1 二进制帧 |
| `POST` | `/api/photos/:id/display` | 将指定照片立即推送至墨水屏显示 |
| `DELETE` | `/api/photos/:id` | 删除指定照片 |
| `POST` | `/api/photos/reorder` | 更新相册顺序，Body：`{"order": ["id1", "id2"]}` |
| `POST` | `/api/slideshow/next` | 立即切换到下一张照片（遵循顺序/随机配置） |
| `POST` | `/api/slideshow/prev` | 立即切换到上一张照片 |
| `GET` | `/api/weather?city=广州` | （Node 演示服务器）通过 Open-Meteo 获取城市实时天气，离线自动降级 |

## 请求示例

### 更新轮播与免打扰配置

```bash
curl -X PUT http://localhost:3000/api/config \
  -H "Content-Type: application/json" \
  -d '{
    "slideshowEnabled": true,
    "intervalMinutes": 30,
    "order": "random",
    "quietHoursEnabled": true,
    "quietStart": "23:00",
    "quietEnd": "07:00"
  }'
```

### 立即切换下一张

```bash
curl -X POST http://localhost:3000/api/slideshow/next
```

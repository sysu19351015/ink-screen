#include "web_server.h"
#include "config.h"

#include <ArduinoJson.h>
#include <LittleFS.h>
#include <vector>

static const char CAPTIVE_PORTAL_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html><html lang="zh-CN"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>InkFrame 配网</title>
<style>
body{font-family:sans-serif;background:#f4f2ec;color:#1c1e1d;padding:24px;max-width:420px;margin:0 auto}
.card{background:#fff;border-radius:14px;padding:20px;box-shadow:0 4px 16px rgba(0,0,0,.08)}
input{width:100%;padding:10px;margin:8px 0 14px;border:1px solid #ccc;border-radius:8px;box-sizing:border-box}
button{width:100%;padding:12px;border:0;border-radius:10px;background:#1c1e1d;color:#fff;font-size:16px;font-weight:600}
</style></head><body>
<div class="card">
<h2>InkFrame 墨水屏配网</h2>
<p>请输入家庭 2.4GHz Wi-Fi 名称与密码，保存后相框将自动重启并接入局域网。</p>
<form method="POST" action="/wifi-save">
<label>Wi-Fi 名称 (SSID)</label><input name="ssid" required placeholder="例如: MyHomeWiFi">
<label>Wi-Fi 密码</label><input name="password" type="password" placeholder="无密码可留空">
<button type="submit">保存并重启连接</button>
</form></div></body></html>
)rawliteral";

InkWebServer::InkWebServer(StorageManager& storage, DisplayDriver& display, WifiManager& wifi)
    : _server(80), _storage(storage), _display(display), _wifi(wifi) {}

void InkWebServer::begin() {
    touchActivity();
    if (_wifi.isPortalMode()) {
        registerPortalRoutes();
    } else {
        registerApiRoutes();
        // Serve PWA static files uploaded to LittleFS (/web)
        _server.serveStatic("/", LittleFS, "/web/").setDefaultFile("index.html");
    }
    _server.begin();
    Serial.println("[Web] Async HTTP server started on port 80");
}

void InkWebServer::queueDisplay(const String& photoId) {
    _pendingPhotoId = photoId;
    _hasPendingDisplay = true;
}

bool InkWebServer::consumePendingDisplay(String& outPhotoId) {
    if (!_hasPendingDisplay) return false;
    outPhotoId = _pendingPhotoId;
    _hasPendingDisplay = false;
    return true;
}

void InkWebServer::registerPortalRoutes() {
    _server.on("/", HTTP_GET, [this](AsyncWebServerRequest* req) {
        touchActivity();
        req->send_P(200, "text/html; charset=utf-8", CAPTIVE_PORTAL_HTML);
    });

    _server.on("/wifi-save", HTTP_POST, [this](AsyncWebServerRequest* req) {
        touchActivity();
        String ssid = req->hasParam("ssid", true) ? req->getParam("ssid", true)->value() : "";
        String pass = req->hasParam("password", true) ? req->getParam("password", true)->value() : "";
        if (ssid.isEmpty()) {
            req->send(400, "text/plain", "SSID required");
            return;
        }
        _storage.saveWifiCredentials(ssid, pass);
        req->send(200, "text/html; charset=utf-8",
                  "<h3>已保存！相框正在重启并连接到 Wi-Fi...</h3><p>稍后请在手机浏览器访问 http://inkframe.local</p>");
        delay(1200);
        ESP.restart();
    });

    _server.onNotFound([](AsyncWebServerRequest* req) {
        req->redirect("http://192.168.4.1/");
    });
}

void InkWebServer::registerApiRoutes() {
    // GET /api/status
    _server.on("/api/status", HTTP_GET, [this](AsyncWebServerRequest* req) {
        touchActivity();
        JsonDocument doc;
        doc["platform"] = "esp32-s3";
        doc["firmwareVersion"] = INKFRAME_FW_VERSION;
        doc["deviceName"] = _storage.config().deviceName;
        doc["ip"] = _wifi.ipAddress();
        doc["uptimeSeconds"] = millis() / 1000;
        doc["photoCount"] = _storage.photos().size();
        doc["currentPhotoId"] = _storage.config().currentPhotoId;
        String out;
        serializeJson(doc, out);
        req->send(200, "application/json", out);
    });

    // GET /api/config
    _server.on("/api/config", HTTP_GET, [this](AsyncWebServerRequest* req) {
        touchActivity();
        req->send(200, "application/json", _storage.configToJson());
    });

    // PUT /api/config
    _server.on(
        "/api/config",
        HTTP_PUT,
        [](AsyncWebServerRequest* req) {},
        nullptr,
        [this](AsyncWebServerRequest* req, uint8_t* data, size_t len, size_t index, size_t total) {
            touchActivity();
            static String body;
            if (index == 0) body = "";
            body.concat(reinterpret_cast<const char*>(data), len);
            if (index + len == total) {
                if (_storage.updateConfigFromJson(body)) {
                    req->send(200, "application/json", _storage.configToJson());
                } else {
                    req->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
                }
            }
        }
    );

    // GET /api/photos
    _server.on("/api/photos", HTTP_GET, [this](AsyncWebServerRequest* req) {
        touchActivity();
        req->send(200, "application/json", _storage.photosToJson());
    });

    // POST /api/photos (raw INK1 binary body)
    _server.on(
        "/api/photos",
        HTTP_POST,
        [](AsyncWebServerRequest* req) {},
        nullptr,
        [this](AsyncWebServerRequest* req, uint8_t* data, size_t len, size_t index, size_t total) {
            touchActivity();
            static std::vector<uint8_t> uploadBuf;
            if (index == 0) {
                if (total > INK1_MAX_FRAME_BYTES) {
                    req->send(413, "application/json", "{\"error\":\"Frame too large\"}");
                    return;
                }
                uploadBuf.clear();
                uploadBuf.reserve(total);
            }
            uploadBuf.insert(uploadBuf.end(), data, data + len);

            if (index + len == total) {
                String name = req->hasParam("name") ? req->getParam("name")->value() : "photo";
                bool displayNow = !req->hasParam("display") || req->getParam("display")->value() != "0";
                PhotoMeta meta;
                if (!_storage.savePhoto(name, uploadBuf.data(), uploadBuf.size(), displayNow, meta)) {
                    req->send(400, "application/json", "{\"error\":\"Invalid INK1 frame or storage full\"}");
                    return;
                }
                if (displayNow) {
                    queueDisplay(meta.id);
                }
                JsonDocument doc;
                doc["id"] = meta.id;
                doc["name"] = meta.name;
                doc["width"] = meta.width;
                doc["height"] = meta.height;
                doc["bpp"] = meta.bpp;
                doc["size"] = meta.size;
                String out;
                serializeJson(doc, out);
                req->send(201, "application/json", out);
            }
        }
    );

    // POST /api/photos/reorder
    _server.on(
        "/api/photos/reorder",
        HTTP_POST,
        [](AsyncWebServerRequest* req) {},
        nullptr,
        [this](AsyncWebServerRequest* req, uint8_t* data, size_t len, size_t index, size_t total) {
            touchActivity();
            static String body;
            if (index == 0) body = "";
            body.concat(reinterpret_cast<const char*>(data), len);
            if (index + len == total) {
                JsonDocument doc;
                if (deserializeJson(doc, body) || !doc["order"].is<JsonArray>()) {
                    req->send(400, "application/json", "{\"error\":\"Invalid order payload\"}");
                    return;
                }
                std::vector<String> ids;
                for (JsonVariant v : doc["order"].as<JsonArray>()) {
                    ids.push_back(v.as<String>());
                }
                _storage.reorderPhotos(ids);
                req->send(200, "application/json", _storage.photosToJson());
            }
        }
    );

    // POST /api/slideshow/next & prev
    _server.on("/api/slideshow/next", HTTP_POST, [this](AsyncWebServerRequest* req) {
        touchActivity();
        PhotoMeta target;
        if (!_storage.stepSlideshow(1, target)) {
            req->send(404, "application/json", "{\"error\":\"Gallery empty\"}");
            return;
        }
        queueDisplay(target.id);
        req->send(200, "application/json", "{\"ok\":true,\"id\":\"" + target.id + "\"}");
    });

    _server.on("/api/slideshow/prev", HTTP_POST, [this](AsyncWebServerRequest* req) {
        touchActivity();
        PhotoMeta target;
        if (!_storage.stepSlideshow(-1, target)) {
            req->send(404, "application/json", "{\"error\":\"Gallery empty\"}");
            return;
        }
        queueDisplay(target.id);
        req->send(200, "application/json", "{\"ok\":true,\"id\":\"" + target.id + "\"}");
    });

    // Dynamic /api/photos/:id[/bin|/display] handler
    _server.onNotFound([this](AsyncWebServerRequest* req) {
        touchActivity();
        String url = req->url();
        if (!url.startsWith("/api/photos/")) {
            req->send(404, "application/json", "{\"error\":\"Not Found\"}");
            return;
        }
        String rest = url.substring(strlen("/api/photos/"));
        int slash = rest.indexOf('/');
        String id = (slash == -1) ? rest : rest.substring(0, slash);
        String action = (slash == -1) ? "" : rest.substring(slash + 1);

        if (action == "bin" && req->method() == HTTP_GET) {
            String path = _storage.photoPath(id);
            if (!LittleFS.exists(path)) {
                req->send(404, "application/json", "{\"error\":\"Not Found\"}");
                return;
            }
            req->send(LittleFS, path, "application/octet-stream");
            return;
        }

        if (action == "display" && req->method() == HTTP_POST) {
            if (!_storage.setCurrentPhoto(id)) {
                req->send(404, "application/json", "{\"error\":\"Photo not found\"}");
                return;
            }
            queueDisplay(id);
            req->send(200, "application/json", "{\"ok\":true}");
            return;
        }

        if (action.isEmpty() && req->method() == HTTP_DELETE) {
            if (!_storage.deletePhoto(id)) {
                req->send(404, "application/json", "{\"error\":\"Photo not found\"}");
                return;
            }
            req->send(200, "application/json", "{\"deleted\":\"" + id + "\"}");
            return;
        }

        req->send(404, "application/json", "{\"error\":\"Unknown photo route\"}");
    });
}

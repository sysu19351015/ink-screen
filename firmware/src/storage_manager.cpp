#include "storage_manager.h"
#include "config.h"

#include <LittleFS.h>
#include <algorithm>

bool StorageManager::begin() {
    if (!LittleFS.begin(true)) {
        Serial.println("[Storage] LittleFS mount failed!");
        return false;
    }
    if (!LittleFS.exists(INKFRAME_PHOTOS_DIR)) {
        LittleFS.mkdir(INKFRAME_PHOTOS_DIR);
    }
    loadConfig();
    loadGallery();
    Serial.printf("[Storage] Mounted LittleFS. Photos=%u, Free=%u KB\n",
                  static_cast<unsigned>(_photos.size()),
                  static_cast<unsigned>((LittleFS.totalBytes() - LittleFS.usedBytes()) / 1024));
    return true;
}

String StorageManager::photoPath(const String& id) const {
    return String(INKFRAME_PHOTOS_DIR) + "/" + id + ".ink1";
}

bool StorageManager::parseInk1Header(const uint8_t* data, size_t len, Ink1Header& out) {
    if (!data || len < INK1_HEADER_SIZE) return false;
    if (data[0] != 'I' || data[1] != 'N' || data[2] != 'K' || data[3] != '1') return false;

    out.version = data[4];
    out.bpp = data[5];
    out.width = static_cast<uint16_t>(data[6]) | (static_cast<uint16_t>(data[7]) << 8);
    out.height = static_cast<uint16_t>(data[8]) | (static_cast<uint16_t>(data[9]) << 8);
    out.flags = data[10];
    out.payloadLen = static_cast<uint32_t>(data[12]) |
                     (static_cast<uint32_t>(data[13]) << 8) |
                     (static_cast<uint32_t>(data[14]) << 16) |
                     (static_cast<uint32_t>(data[15]) << 24);

    if (out.version != INK1_VERSION) return false;
    if (out.bpp != 1 && out.bpp != 2) return false;
    if (out.width == 0 || out.height == 0) return false;

    const uint32_t stride = (out.bpp == 1) ? ((out.width + 7) / 8) : ((out.width + 3) / 4);
    const uint32_t expected = stride * out.height;
    if (out.payloadLen != expected) return false;
    if (len < INK1_HEADER_SIZE + out.payloadLen) return false;
    return true;
}

bool StorageManager::loadConfig() {
    File f = LittleFS.open(INKFRAME_CONFIG_PATH, "r");
    if (!f) {
        return saveConfig();
    }
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, f);
    f.close();
    if (err) return false;

    _config.deviceName = doc["deviceName"] | _config.deviceName;
    _config.panelPreset = doc["panelPreset"] | _config.panelPreset;
    _config.width = doc["width"] | _config.width;
    _config.height = doc["height"] | _config.height;
    _config.defaultBpp = doc["defaultBpp"] | _config.defaultBpp;
    _config.slideshowEnabled = doc["slideshowEnabled"] | _config.slideshowEnabled;
    _config.intervalMinutes = doc["intervalMinutes"] | _config.intervalMinutes;
    _config.order = doc["order"] | _config.order;
    _config.quietHoursEnabled = doc["quietHoursEnabled"] | _config.quietHoursEnabled;
    _config.quietStart = doc["quietStart"] | _config.quietStart;
    _config.quietEnd = doc["quietEnd"] | _config.quietEnd;
    _config.deepSleepEnabled = doc["deepSleepEnabled"] | _config.deepSleepEnabled;
    _config.currentPhotoId = doc["currentPhotoId"] | _config.currentPhotoId;
    return true;
}

bool StorageManager::saveConfig() const {
    File f = LittleFS.open(INKFRAME_CONFIG_PATH, "w");
    if (!f) return false;
    String json = configToJson();
    f.print(json);
    f.close();
    return true;
}

String StorageManager::configToJson() const {
    JsonDocument doc;
    doc["deviceName"] = _config.deviceName;
    doc["panelPreset"] = _config.panelPreset;
    doc["width"] = _config.width;
    doc["height"] = _config.height;
    doc["defaultBpp"] = _config.defaultBpp;
    doc["slideshowEnabled"] = _config.slideshowEnabled;
    doc["intervalMinutes"] = _config.intervalMinutes;
    doc["order"] = _config.order;
    doc["quietHoursEnabled"] = _config.quietHoursEnabled;
    doc["quietStart"] = _config.quietStart;
    doc["quietEnd"] = _config.quietEnd;
    doc["deepSleepEnabled"] = _config.deepSleepEnabled;
    if (_config.currentPhotoId.length() > 0) {
        doc["currentPhotoId"] = _config.currentPhotoId;
    } else {
        doc["currentPhotoId"] = nullptr;
    }
    String out;
    serializeJson(doc, out);
    return out;
}

bool StorageManager::updateConfigFromJson(const String& jsonBody) {
    JsonDocument doc;
    if (deserializeJson(doc, jsonBody)) return false;

    if (doc["deviceName"].is<const char*>()) _config.deviceName = doc["deviceName"].as<String>();
    if (doc["panelPreset"].is<const char*>()) _config.panelPreset = doc["panelPreset"].as<String>();
    if (doc["width"].is<uint16_t>()) _config.width = doc["width"].as<uint16_t>();
    if (doc["height"].is<uint16_t>()) _config.height = doc["height"].as<uint16_t>();
    if (doc["defaultBpp"].is<uint8_t>()) {
        uint8_t b = doc["defaultBpp"].as<uint8_t>();
        if (b == 1 || b == 2) _config.defaultBpp = b;
    }
    if (doc["slideshowEnabled"].is<bool>()) _config.slideshowEnabled = doc["slideshowEnabled"].as<bool>();
    if (doc["intervalMinutes"].is<uint16_t>()) {
        uint16_t m = doc["intervalMinutes"].as<uint16_t>();
        _config.intervalMinutes = constrain(m, 1, 1440);
    }
    if (doc["order"].is<const char*>()) {
        String ord = doc["order"].as<String>();
        if (ord == "sequential" || ord == "random") _config.order = ord;
    }
    if (doc["quietHoursEnabled"].is<bool>()) _config.quietHoursEnabled = doc["quietHoursEnabled"].as<bool>();
    if (doc["quietStart"].is<const char*>()) _config.quietStart = doc["quietStart"].as<String>();
    if (doc["quietEnd"].is<const char*>()) _config.quietEnd = doc["quietEnd"].as<String>();
    if (doc["deepSleepEnabled"].is<bool>()) _config.deepSleepEnabled = doc["deepSleepEnabled"].as<bool>();

    return saveConfig();
}

bool StorageManager::loadGallery() {
    _photos.clear();
    File f = LittleFS.open(INKFRAME_GALLERY_PATH, "r");
    if (!f) return true;
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, f);
    f.close();
    if (err || !doc.is<JsonArray>()) return false;

    for (JsonObject item : doc.as<JsonArray>()) {
        PhotoMeta m;
        m.id = item["id"] | "";
        m.name = item["name"] | m.id;
        m.width = item["width"] | 0;
        m.height = item["height"] | 0;
        m.bpp = item["bpp"] | 1;
        m.size = item["size"] | 0;
        if (m.id.length() > 0 && LittleFS.exists(photoPath(m.id))) {
            _photos.push_back(m);
        }
    }
    return true;
}

bool StorageManager::saveGallery() const {
    JsonDocument doc;
    JsonArray arr = doc.to<JsonArray>();
    for (const auto& p : _photos) {
        JsonObject obj = arr.add<JsonObject>();
        obj["id"] = p.id;
        obj["name"] = p.name;
        obj["width"] = p.width;
        obj["height"] = p.height;
        obj["bpp"] = p.bpp;
        obj["size"] = p.size;
    }
    File f = LittleFS.open(INKFRAME_GALLERY_PATH, "w");
    if (!f) return false;
    serializeJson(doc, f);
    f.close();
    return true;
}

String StorageManager::photosToJson() const {
    JsonDocument doc;
    if (_config.currentPhotoId.length() > 0) {
        doc["currentPhotoId"] = _config.currentPhotoId;
    } else {
        doc["currentPhotoId"] = nullptr;
    }
    JsonArray arr = doc["photos"].to<JsonArray>();
    for (const auto& p : _photos) {
        JsonObject obj = arr.add<JsonObject>();
        obj["id"] = p.id;
        obj["name"] = p.name;
        obj["width"] = p.width;
        obj["height"] = p.height;
        obj["bpp"] = p.bpp;
        obj["size"] = p.size;
    }
    String out;
    serializeJson(doc, out);
    return out;
}

bool StorageManager::savePhoto(const String& name, const uint8_t* data, size_t len, bool displayNow, PhotoMeta& outMeta) {
    Ink1Header hdr;
    if (!parseInk1Header(data, len, hdr)) return false;

    String id = "p_" + String(millis(), HEX) + "_" + String(esp_random() & 0xFFFF, HEX);
    File f = LittleFS.open(photoPath(id), "w");
    if (!f) return false;
    size_t written = f.write(data, len);
    f.close();
    if (written != len) {
        LittleFS.remove(photoPath(id));
        return false;
    }

    outMeta.id = id;
    outMeta.name = name.length() > 0 ? name.substring(0, 48) : id;
    outMeta.width = hdr.width;
    outMeta.height = hdr.height;
    outMeta.bpp = hdr.bpp;
    outMeta.size = static_cast<uint32_t>(len);

    _photos.push_back(outMeta);
    if (displayNow || _config.currentPhotoId.isEmpty()) {
        _config.currentPhotoId = id;
        saveConfig();
    }
    return saveGallery();
}

bool StorageManager::readPhotoBinary(const String& id, std::vector<uint8_t>& outBuf) const {
    File f = LittleFS.open(photoPath(id), "r");
    if (!f) return false;
    size_t sz = f.size();
    outBuf.resize(sz);
    size_t readBytes = f.read(outBuf.data(), sz);
    f.close();
    return readBytes == sz;
}

bool StorageManager::deletePhoto(const String& id) {
    auto it = std::find_if(_photos.begin(), _photos.end(), [&](const PhotoMeta& p) { return p.id == id; });
    if (it == _photos.end()) return false;

    LittleFS.remove(photoPath(id));
    _photos.erase(it);
    if (_config.currentPhotoId == id) {
        _config.currentPhotoId = _photos.empty() ? "" : _photos.front().id;
        saveConfig();
    }
    return saveGallery();
}

bool StorageManager::setCurrentPhoto(const String& id) {
    auto it = std::find_if(_photos.begin(), _photos.end(), [&](const PhotoMeta& p) { return p.id == id; });
    if (it == _photos.end()) return false;
    _config.currentPhotoId = id;
    return saveConfig();
}

bool StorageManager::reorderPhotos(const std::vector<String>& orderedIds) {
    std::vector<PhotoMeta> next;
    next.reserve(_photos.size());
    for (const auto& id : orderedIds) {
        for (const auto& p : _photos) {
            if (p.id == id) {
                next.push_back(p);
                break;
            }
        }
    }
    for (const auto& p : _photos) {
        bool exists = std::any_of(next.begin(), next.end(), [&](const PhotoMeta& m) { return m.id == p.id; });
        if (!exists) next.push_back(p);
    }
    _photos = std::move(next);
    return saveGallery();
}

bool StorageManager::stepSlideshow(int direction, PhotoMeta& outTarget) {
    if (_photos.empty()) return false;
    if (_photos.size() == 1) {
        outTarget = _photos[0];
        _config.currentPhotoId = outTarget.id;
        saveConfig();
        return true;
    }

    int curIdx = -1;
    for (size_t i = 0; i < _photos.size(); i++) {
        if (_photos[i].id == _config.currentPhotoId) {
            curIdx = static_cast<int>(i);
            break;
        }
    }

    size_t nextIdx = 0;
    if (_config.order == "random" && direction > 0) {
        do {
            nextIdx = esp_random() % _photos.size();
        } while (static_cast<int>(nextIdx) == curIdx);
    } else {
        int base = (curIdx < 0) ? 0 : curIdx;
        int n = static_cast<int>(_photos.size());
        nextIdx = static_cast<size_t>((base + direction + n) % n);
    }

    outTarget = _photos[nextIdx];
    _config.currentPhotoId = outTarget.id;
    saveConfig();
    return true;
}

bool StorageManager::loadWifiCredentials(String& ssid, String& password) const {
    File f = LittleFS.open(INKFRAME_WIFI_PATH, "r");
    if (!f) return false;
    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, f);
    f.close();
    if (err) return false;
    ssid = doc["ssid"] | "";
    password = doc["password"] | "";
    return ssid.length() > 0;
}

bool StorageManager::saveWifiCredentials(const String& ssid, const String& password) {
    JsonDocument doc;
    doc["ssid"] = ssid;
    doc["password"] = password;
    File f = LittleFS.open(INKFRAME_WIFI_PATH, "w");
    if (!f) return false;
    serializeJson(doc, f);
    f.close();
    return true;
}

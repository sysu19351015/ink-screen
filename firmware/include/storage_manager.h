#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <vector>

struct FrameConfig {
    String deviceName = "InkFrame";
    String panelPreset = "7.5-800x480";
    uint16_t width = 800;
    uint16_t height = 480;
    uint8_t defaultBpp = 2;
    bool slideshowEnabled = true;
    uint16_t intervalMinutes = 30;
    String order = "sequential"; // "sequential" | "random"
    bool quietHoursEnabled = true;
    String quietStart = "23:00";
    String quietEnd = "07:00";
    bool deepSleepEnabled = true;
    String currentPhotoId = "";
};

struct PhotoMeta {
    String id;
    String name;
    uint16_t width = 0;
    uint16_t height = 0;
    uint8_t bpp = 1;
    uint32_t size = 0;
};

struct Ink1Header {
    uint8_t version;
    uint8_t bpp;
    uint16_t width;
    uint16_t height;
    uint8_t flags;
    uint32_t payloadLen;
};

class StorageManager {
public:
    bool begin();

    const FrameConfig& config() const { return _config; }
    bool updateConfigFromJson(const String& jsonBody);
    String configToJson() const;

    const std::vector<PhotoMeta>& photos() const { return _photos; }
    String photosToJson() const;

    static bool parseInk1Header(const uint8_t* data, size_t len, Ink1Header& out);

    bool savePhoto(const String& name, const uint8_t* data, size_t len, bool displayNow, PhotoMeta& outMeta);
    bool readPhotoBinary(const String& id, std::vector<uint8_t>& outBuf) const;
    bool deletePhoto(const String& id);
    bool setCurrentPhoto(const String& id);
    bool reorderPhotos(const std::vector<String>& orderedIds);
    bool stepSlideshow(int direction, PhotoMeta& outTarget);

    String photoPath(const String& id) const;

    // Wi-Fi credentials persistence
    bool loadWifiCredentials(String& ssid, String& password) const;
    bool saveWifiCredentials(const String& ssid, const String& password);

private:
    FrameConfig _config;
    std::vector<PhotoMeta> _photos;

    bool loadConfig();
    bool saveConfig() const;
    bool loadGallery();
    bool saveGallery() const;
};

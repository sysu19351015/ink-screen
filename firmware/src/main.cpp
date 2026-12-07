#include <Arduino.h>
#include <vector>

#include "config.h"
#include "pins.h"
#include "storage_manager.h"
#include "display_driver.h"
#include "wifi_manager.h"
#include "web_server.h"
#include "power_manager.h"

static StorageManager storage;
static DisplayDriver display;
static WifiManager wifi;
static InkWebServer webServer(storage, display, wifi);

static uint32_t lastSlideshowMs = 0;

static void renderPhotoById(const String& id) {
    if (id.isEmpty()) return;
    std::vector<uint8_t> buf;
    if (!storage.readPhotoBinary(id, buf)) {
        Serial.printf("[Main] Failed to read photo %s\n", id.c_str());
        return;
    }
    display.renderInk1(buf.data(), buf.size());
}

void setup() {
    Serial.begin(115200);
    delay(300);
    Serial.println("\n=== InkFrame ESP32-S3 Boot ===");

    if (!storage.begin()) {
        Serial.println("[Main] Fatal: LittleFS failed");
        return;
    }

    display.begin();

    // Fast path: scheduled Deep Sleep timer wakeup -> update e-paper and return to sleep
    if (PowerManager::wokeByTimer() && storage.config().deepSleepEnabled) {
        Serial.println("[Main] Timer wakeup for scheduled slideshow");
        if (storage.config().slideshowEnabled && !PowerManager::isInQuietHours(storage.config())) {
            PhotoMeta nextPhoto;
            if (storage.stepSlideshow(1, nextPhoto)) {
                renderPhotoById(nextPhoto.id);
            }
        } else {
            Serial.println("[Main] Quiet hours active or slideshow disabled; skipping refresh");
        }
        display.hibernate();
        PowerManager::enterDeepSleepMinutes(storage.config().intervalMinutes);
        return;
    }

    // Interactive path: start Wi-Fi (or Captive Portal) + Async Web Server
    bool connected = wifi.begin(storage);
    webServer.begin();

    if (!connected) {
        display.showStatusScreen(
            "InkFrame Wi-Fi Setup",
            "1. Connect phone to Wi-Fi: " + String(INKFRAME_AP_SSID),
            "2. Open http://192.168.4.1"
        );
    } else if (!storage.config().currentPhotoId.isEmpty()) {
        renderPhotoById(storage.config().currentPhotoId);
    } else {
        display.showStatusScreen(
            "InkFrame Ready",
            "Open http://inkframe.local",
            "or http://" + wifi.ipAddress()
        );
    }

    lastSlideshowMs = millis();
}

void loop() {
    wifi.loop();

    // Render any photo newly uploaded or selected via REST API
    String pendingId;
    if (webServer.consumePendingDisplay(pendingId)) {
        renderPhotoById(pendingId);
        lastSlideshowMs = millis();
    }

    const FrameConfig& cfg = storage.config();

    // If plugged in (Deep Sleep disabled), run slideshow in foreground loop
    if (!wifi.isPortalMode() && cfg.slideshowEnabled && !cfg.deepSleepEnabled) {
        uint32_t intervalMs = static_cast<uint32_t>(cfg.intervalMinutes) * 60UL * 1000UL;
        if ((millis() - lastSlideshowMs) >= intervalMs) {
            lastSlideshowMs = millis();
            if (!PowerManager::isInQuietHours(cfg)) {
                PhotoMeta nextPhoto;
                if (storage.stepSlideshow(1, nextPhoto)) {
                    renderPhotoById(nextPhoto.id);
                }
            }
        }
    }

    // If battery Deep Sleep is enabled, go to sleep after idle window
    if (!wifi.isPortalMode() && cfg.deepSleepEnabled) {
        if ((millis() - webServer.lastActivityMs()) >= INKFRAME_AWAKE_WINDOW_MS) {
            display.hibernate();
            PowerManager::enterDeepSleepMinutes(cfg.intervalMinutes);
        }
    }

    delay(20);
}

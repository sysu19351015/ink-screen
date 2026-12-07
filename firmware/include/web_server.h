#pragma once

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include "storage_manager.h"
#include "display_driver.h"
#include "wifi_manager.h"

class InkWebServer {
public:
    InkWebServer(StorageManager& storage, DisplayDriver& display, WifiManager& wifi);

    void begin();
    uint32_t lastActivityMs() const { return _lastActivityMs; }
    bool consumePendingDisplay(String& outPhotoId);

private:
    AsyncWebServer _server;
    StorageManager& _storage;
    DisplayDriver& _display;
    WifiManager& _wifi;

    volatile uint32_t _lastActivityMs = 0;
    bool _hasPendingDisplay = false;
    String _pendingPhotoId;

    void touchActivity() { _lastActivityMs = millis(); }
    void registerPortalRoutes();
    void registerApiRoutes();
    void queueDisplay(const String& photoId);
};

#pragma once

#include <Arduino.h>
#include <DNSServer.h>
#include "storage_manager.h"

class WifiManager {
public:
    bool begin(StorageManager& storage);
    void loop();

    bool isConnected() const;
    bool isPortalMode() const { return _portalMode; }
    String ipAddress() const;
    void syncTime();

private:
    DNSServer _dnsServer;
    bool _portalMode = false;

    bool connectSta(const String& ssid, const String& password, uint32_t timeoutMs = 15000);
    void startCaptivePortal();
};

#include "wifi_manager.h"
#include "config.h"

#include <WiFi.h>
#include <ESPmDNS.h>
#include <time.h>

bool WifiManager::begin(StorageManager& storage) {
    String ssid, password;
    if (storage.loadWifiCredentials(ssid, password)) {
        Serial.printf("[WiFi] Connecting to saved SSID: %s\n", ssid.c_str());
        if (connectSta(ssid, password)) {
            if (MDNS.begin(INKFRAME_MDNS_HOST)) {
                MDNS.addService("http", "tcp", 80);
                Serial.printf("[WiFi] mDNS active: http://%s.local\n", INKFRAME_MDNS_HOST);
            }
            syncTime();
            return true;
        }
    }

    startCaptivePortal();
    return false;
}

bool WifiManager::connectSta(const String& ssid, const String& password, uint32_t timeoutMs) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(ssid.c_str(), password.c_str());

    const uint32_t start = millis();
    while (WiFi.status() != WL_CONNECTED && (millis() - start) < timeoutMs) {
        delay(250);
    }

    if (WiFi.status() == WL_CONNECTED) {
        _portalMode = false;
        Serial.printf("[WiFi] Connected! IP: %s\n", WiFi.localIP().toString().c_str());
        return true;
    }
    Serial.println("[WiFi] STA connection timed out");
    return false;
}

void WifiManager::startCaptivePortal() {
    _portalMode = true;
    WiFi.mode(WIFI_AP);
    WiFi.softAP(INKFRAME_AP_SSID, INKFRAME_AP_PASSWORD);
    delay(200);

    IPAddress apIp = WiFi.softAPIP();
    _dnsServer.start(53, "*", apIp);
    Serial.printf("[WiFi] Captive Portal AP '%s' started at http://%s\n",
                  INKFRAME_AP_SSID, apIp.toString().c_str());
}

void WifiManager::loop() {
    if (_portalMode) {
        _dnsServer.processNextRequest();
    }
}

bool WifiManager::isConnected() const {
    return WiFi.status() == WL_CONNECTED;
}

String WifiManager::ipAddress() const {
    return _portalMode ? WiFi.softAPIP().toString() : WiFi.localIP().toString();
}

void WifiManager::syncTime() {
    configTime(INKFRAME_TZ_OFFSET_SEC, 0, INKFRAME_NTP_SERVER_1, INKFRAME_NTP_SERVER_2);
    struct tm timeinfo;
    if (getLocalTime(&timeinfo, 4000)) {
        Serial.printf("[Time] NTP synced: %02d:%02d\n", timeinfo.tm_hour, timeinfo.tm_min);
    }
}

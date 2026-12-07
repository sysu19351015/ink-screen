#pragma once

#include <Arduino.h>

// Firmware version & branding
#define INKFRAME_FW_VERSION       "1.0.0"
#define INKFRAME_DEFAULT_NAME     "InkFrame"
#define INKFRAME_MDNS_HOST        "inkframe"
#define INKFRAME_AP_SSID          "InkFrame-Setup"
#define INKFRAME_AP_PASSWORD      ""  // Open AP for effortless phone onboarding

// Storage paths on LittleFS
#define INKFRAME_PHOTOS_DIR       "/photos"
#define INKFRAME_CONFIG_PATH      "/config.json"
#define INKFRAME_GALLERY_PATH     "/gallery.json"
#define INKFRAME_WIFI_PATH        "/wifi.json"

// INK1 Binary Frame Header constants (matches shared/protocol.md)
#define INK1_HEADER_SIZE          16
#define INK1_VERSION              1
#define INK1_MAX_FRAME_BYTES      (512 * 1024)

// Power & portal timing
#define INKFRAME_AWAKE_WINDOW_MS  (120UL * 1000UL) // Stay awake 2 min for phone uploads when woken by button
#define INKFRAME_NTP_SERVER_1     "ntp.aliyun.com"
#define INKFRAME_NTP_SERVER_2     "pool.ntp.org"
#define INKFRAME_TZ_OFFSET_SEC    (8 * 3600)       // UTC+8 default (China Standard Time)

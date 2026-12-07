#include "power_manager.h"
#include "pins.h"

#include <esp_sleep.h>
#include <time.h>

static int parseHHMM(const String& hhmm) {
    int colon = hhmm.indexOf(':');
    if (colon <= 0) return 0;
    int h = hhmm.substring(0, colon).toInt();
    int m = hhmm.substring(colon + 1).toInt();
    return h * 60 + m;
}

bool PowerManager::wokeByTimer() {
    return esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_TIMER;
}

bool PowerManager::isInQuietHours(const FrameConfig& cfg) {
    if (!cfg.quietHoursEnabled) return false;
    struct tm timeinfo;
    if (!getLocalTime(&timeinfo, 100)) {
        // Time not synced yet; avoid blocking display updates
        return false;
    }

    int start = parseHHMM(cfg.quietStart);
    int end = parseHHMM(cfg.quietEnd);
    int now = timeinfo.tm_hour * 60 + timeinfo.tm_min;

    if (start == end) return false;
    if (start < end) {
        return now >= start && now < end;
    }
    return now >= start || now < end;
}

void PowerManager::enterDeepSleepMinutes(uint32_t minutes) {
    uint64_t sleepUs = static_cast<uint64_t>(max<uint32_t>(1, minutes)) * 60ULL * 1000000ULL;
    esp_sleep_enable_timer_wakeup(sleepUs);

    // Allow physical BOOT/WAKE button (active LOW) to wake device into Web UI mode
    pinMode(BTN_WAKE_PIN, INPUT_PULLUP);
    esp_sleep_enable_ext0_wakeup(static_cast<gpio_num_t>(BTN_WAKE_PIN), 0);

    Serial.printf("[Power] Entering ESP32-S3 Deep Sleep for %u min (wake button GPIO %d)\n",
                  static_cast<unsigned>(minutes), BTN_WAKE_PIN);
    Serial.flush();
    esp_deep_sleep_start();
}

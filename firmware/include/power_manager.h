#pragma once

#include <Arduino.h>
#include "storage_manager.h"

class PowerManager {
public:
    static bool wokeByTimer();
    static bool isInQuietHours(const FrameConfig& cfg);
    static void enterDeepSleepMinutes(uint32_t minutes);
};

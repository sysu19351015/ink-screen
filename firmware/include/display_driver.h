#pragma once

#include <Arduino.h>
#include "storage_manager.h"

class DisplayDriver {
public:
    bool begin();
    bool renderInk1(const uint8_t* data, size_t len);
    void showStatusScreen(const String& title, const String& line1, const String& line2 = "");
    void hibernate();

    uint16_t width() const;
    uint16_t height() const;

private:
    bool _initialized = false;
};

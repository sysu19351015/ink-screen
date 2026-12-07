#include "display_driver.h"
#include "config.h"
#include "pins.h"

#include <SPI.h>
#include <GxEPD2_BW.h>

#if defined(INKFRAME_PANEL_4IN2_V2)
using PanelType = GxEPD2_420_GDEY042T81;
#else
// Default: Waveshare / Good Display 7.5" V2 (800x480)
using PanelType = GxEPD2_750_T7;
#endif

static GxEPD2_BW<PanelType, PanelType::HEIGHT> epd(
    PanelType(EPD_PIN_CS, EPD_PIN_DC, EPD_PIN_RST, EPD_PIN_BUSY)
);

bool DisplayDriver::begin() {
    if (_initialized) return true;
    SPI.begin(EPD_PIN_SCK, -1, EPD_PIN_MOSI, EPD_PIN_CS);
    epd.init(115200, true, 2, false);
    epd.setRotation(0);
    _initialized = true;
    Serial.printf("[Display] Initialized %ux%u e-paper panel\n", epd.width(), epd.height());
    return true;
}

uint16_t DisplayDriver::width() const {
    return epd.width();
}

uint16_t DisplayDriver::height() const {
    return epd.height();
}

bool DisplayDriver::renderInk1(const uint8_t* data, size_t len) {
    if (!_initialized && !begin()) return false;

    Ink1Header hdr;
    if (!StorageManager::parseInk1Header(data, len, hdr)) {
        Serial.println("[Display] Invalid INK1 header");
        return false;
    }

    const uint8_t* payload = data + INK1_HEADER_SIZE;
    const uint16_t drawW = min<uint16_t>(hdr.width, epd.width());
    const uint16_t drawH = min<uint16_t>(hdr.height, epd.height());
    const uint32_t stride = (hdr.bpp == 1) ? ((hdr.width + 7) / 8) : ((hdr.width + 3) / 4);

    // 2x2 Bayer matrix used when mapping 2-bit 4-grayscale onto 1-bit BW panels
    static const uint8_t bayer2x2[2][2] = {
        { 0, 2 },
        { 3, 1 }
    };

    epd.setFullWindow();
    epd.firstPage();
    do {
        epd.fillScreen(GxEPD_WHITE);
        if (hdr.bpp == 1) {
            for (uint16_t y = 0; y < drawH; y++) {
                const uint8_t* row = payload + y * stride;
                for (uint16_t x = 0; x < drawW; x++) {
                    bool isWhite = (row[x >> 3] >> (7 - (x & 7))) & 1;
                    if (!isWhite) {
                        epd.drawPixel(x, y, GxEPD_BLACK);
                    }
                }
            }
        } else {
            // 2-bit 4-grayscale (0=black, 1=dark gray, 2=light gray, 3=white)
            for (uint16_t y = 0; y < drawH; y++) {
                const uint8_t* row = payload + y * stride;
                for (uint16_t x = 0; x < drawW; x++) {
                    uint8_t shift = 6 - ((x & 3) * 2);
                    uint8_t level = (row[x >> 2] >> shift) & 0x03;
                    // Level 0 -> always black, Level 3 -> always white,
                    // Levels 1 & 2 -> spatially modulated via 2x2 Bayer pattern
                    uint8_t threshold = bayer2x2[y & 1][x & 1];
                    bool isWhite = (level > threshold) || (level == 3);
                    if (!isWhite) {
                        epd.drawPixel(x, y, GxEPD_BLACK);
                    }
                }
            }
        }
    } while (epd.nextPage());

    Serial.printf("[Display] Rendered INK1 %ux%u (%u-bit)\n", hdr.width, hdr.height, hdr.bpp);
    return true;
}

void DisplayDriver::showStatusScreen(const String& title, const String& line1, const String& line2) {
    if (!_initialized && !begin()) return;
    epd.setFullWindow();
    epd.firstPage();
    do {
        epd.fillScreen(GxEPD_WHITE);
        epd.drawRect(16, 16, epd.width() - 32, epd.height() - 32, GxEPD_BLACK);
        epd.setTextColor(GxEPD_BLACK);
        epd.setTextSize(3);
        epd.setCursor(40, epd.height() / 2 - 48);
        epd.println(title);
        epd.setTextSize(2);
        epd.setCursor(40, epd.height() / 2 + 4);
        epd.println(line1);
        if (line2.length() > 0) {
            epd.setCursor(40, epd.height() / 2 + 38);
            epd.println(line2);
        }
    } while (epd.nextPage());
}

void DisplayDriver::hibernate() {
    if (_initialized) {
        epd.hibernate();
    }
}

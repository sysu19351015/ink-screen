#pragma once

/**
 * Pin mappings for popular solderless ESP32-S3 e-paper hardware kits.
 * Select your board in platformio.ini via build_flags.
 */

#if defined(INKFRAME_BOARD_XIAO_EPAPER)
// Seeed Studio XIAO ESP32S3 + ePaper Breakout Board (Plug-and-Play, 0 soldering)
#define EPD_PIN_SCK     7
#define EPD_PIN_MOSI    9
#define EPD_PIN_CS      44
#define EPD_PIN_DC      10
#define EPD_PIN_RST     38
#define EPD_PIN_BUSY    4
#define BTN_WAKE_PIN    1   // User button / wake trigger
#define BAT_ADC_PIN     2   // Optional battery divider ADC

#else
// Default: ESP32-S3-DevKitC-1 + Waveshare e-Paper HAT (Dupont jumper wires)
#define EPD_PIN_SCK     12
#define EPD_PIN_MOSI    11
#define EPD_PIN_CS      10
#define EPD_PIN_DC      9
#define EPD_PIN_RST     8
#define EPD_PIN_BUSY    7
#define BTN_WAKE_PIN    0   // Built-in BOOT button wakes device into web edit mode
#define BAT_ADC_PIN     4   // Optional LiPo voltage divider (100k/100k)
#endif

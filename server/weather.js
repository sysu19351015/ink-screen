/**
 * Zero-dependency Open-Meteo live weather fetcher with built-in city coordinates
 * and graceful offline fallback for the InkFrame Desk Dashboard.
 */

export const CITY_PRESETS = {
  广州: { name: '广州', lat: 23.1291, lon: 113.2644 },
  深圳: { name: '深圳', lat: 22.5431, lon: 114.0579 },
  北京: { name: '北京', lat: 39.9042, lon: 116.4074 },
  上海: { name: '上海', lat: 31.2304, lon: 121.4737 },
  杭州: { name: '杭州', lat: 30.2741, lon: 120.1551 },
  成都: { name: '成都', lat: 30.5728, lon: 104.0668 },
  武汉: { name: '武汉', lat: 30.5928, lon: 114.3055 },
  南京: { name: '南京', lat: 32.0603, lon: 118.7969 },
  香港: { name: '香港', lat: 22.3193, lon: 114.1694 },
  台北: { name: '台北', lat: 25.033, lon: 121.5654 },
  Tokyo: { name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  London: { name: 'London', lat: 51.5072, lon: -0.1276 }
};

/**
 * Map WMO weather interpretation code to Chinese description and vector icon key.
 */
export function mapWmoWeatherCode(code) {
  if (code === 0) return { condition: '晴朗', icon: 'sun' };
  if (code === 1 || code === 2) return { condition: '晴转多云', icon: 'partly-cloudy' };
  if (code === 3 || code === 45 || code === 48) return { condition: '阴天多云', icon: 'cloud' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: '有雨', icon: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: '降雪', icon: 'snow' };
  }
  if (code >= 95) return { condition: '雷阵雨', icon: 'storm' };
  return { condition: '多云', icon: 'partly-cloudy' };
}

/**
 * Fetch current weather for a city via Open-Meteo (free, no API key required).
 * Falls back cleanly to demo weather data if offline or timed out.
 */
export async function fetchCityWeather(cityQuery = '广州', { fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  const cleanCity = String(cityQuery || '广州').trim().slice(0, 32) || '广州';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let geo = CITY_PRESETS[cleanCity];
    if (!geo) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        cleanCity
      )}&count=1&language=zh&format=json`;
      const geoRes = await fetchImpl(geoUrl, { signal: controller.signal });
      if (geoRes.ok) {
        const geoJson = await geoRes.json();
        const first = geoJson?.results?.[0];
        if (first) {
          geo = { name: first.name || cleanCity, lat: first.latitude, lon: first.longitude };
        }
      }
    }

    if (!geo) {
      throw new Error(`未找到城市: ${cleanCity}`);
    }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}` +
      `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const data = await res.json();
    const cur = data?.current;
    if (!cur) throw new Error('Missing current weather payload');

    const mapped = mapWmoWeatherCode(Number(cur.weather_code));
    return {
      city: geo.name,
      temperature: Math.round(Number(cur.temperature_2m)),
      humidity: Math.round(Number(cur.relative_humidity_2m ?? 55)),
      windSpeed: Math.round(Number(cur.wind_speed_10m ?? 10)),
      condition: mapped.condition,
      weatherIcon: mapped.icon,
      source: 'open-meteo',
      updatedAt: new Date().toISOString()
    };
  } catch (err) {
    return {
      city: cleanCity,
      temperature: 22,
      humidity: 58,
      windSpeed: 10,
      condition: '晴转多云（离线演示）',
      weatherIcon: 'partly-cloudy',
      source: 'offline-fallback',
      note: err.message,
      updatedAt: new Date().toISOString()
    };
  } finally {
    clearTimeout(timer);
  }
}

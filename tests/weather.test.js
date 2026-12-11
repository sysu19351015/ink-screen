import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { fetchCityWeather, mapWmoWeatherCode } from '../server/weather.js';
import { createInkFrameServer } from '../server/server.js';

test('mapWmoWeatherCode maps clear, rain, snow, and storm codes cleanly', () => {
  assert.deepEqual(mapWmoWeatherCode(0), { condition: '晴朗', icon: 'sun' });
  assert.deepEqual(mapWmoWeatherCode(2), { condition: '晴转多云', icon: 'partly-cloudy' });
  assert.deepEqual(mapWmoWeatherCode(61), { condition: '有雨', icon: 'rain' });
  assert.deepEqual(mapWmoWeatherCode(73), { condition: '降雪', icon: 'snow' });
  assert.deepEqual(mapWmoWeatherCode(95), { condition: '雷阵雨', icon: 'storm' });
});

test('fetchCityWeather parses mocked Open-Meteo response and falls back gracefully offline', async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      current: {
        temperature_2m: 26.4,
        relative_humidity_2m: 68,
        weather_code: 0,
        wind_speed_10m: 14.2
      }
    })
  });

  const live = await fetchCityWeather('广州', { fetchImpl: mockFetch });
  assert.equal(live.city, '广州');
  assert.equal(live.temperature, 26);
  assert.equal(live.humidity, 68);
  assert.equal(live.windSpeed, 14);
  assert.equal(live.weatherIcon, 'sun');
  assert.equal(live.source, 'open-meteo');

  const failingFetch = async () => {
    throw new Error('network unreachable');
  };
  const fallback = await fetchCityWeather('北京', { fetchImpl: failingFetch });
  assert.equal(fallback.city, '北京');
  assert.equal(fallback.source, 'offline-fallback');
  assert.equal(typeof fallback.temperature, 'number');
});

test('GET /api/weather endpoint responds with JSON weather payload', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inkframe-weather-'));
  const { server } = createInkFrameServer({ dataDir: tmpDir, seedSamples: false });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/weather?city=${encodeURIComponent('广州')}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.city, '广州');
    assert.equal(typeof body.temperature, 'number');
    assert.ok(['open-meteo', 'offline-fallback'].includes(body.source));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

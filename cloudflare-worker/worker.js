const STATION_ID = 'KOHWADSW119';
const ALLOWED_ORIGINS = new Set([
  'https://kc8gw.com',
  'https://www.kc8gw.com',
  'http://localhost:8000',
  'http://127.0.0.1:8000'
]);
const STATUS_STALE_MS = 120000;

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://kc8gw.com',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Vary': 'Origin'
  };
}

function json(body, status, origin, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors(origin),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl || (status === 200 ? 'public, max-age=60' : 'no-store')
    }
  });
}

function secretMatches(header, secret) {
  const expected = `Bearer ${secret}`;
  if (!header || header.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= header.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });

    const requestUrl = new URL(request.url);
    if (requestUrl.pathname === '/metar-status') {
      if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405, origin, 'no-store');
      if (!env.METAR_STATUS) return json({ error: 'METAR_STATUS KV binding is not configured' }, 503, origin, 'no-store');
      try {
        const stamp = Number(await env.METAR_STATUS.get('last_seen'));
        const online = Number.isFinite(stamp) && stamp <= Date.now() + 30000 && Date.now() - stamp <= STATUS_STALE_MS;
        return json({ online }, 200, origin, 'no-store');
      } catch {
        return json({ error: 'Status is temporarily unavailable' }, 503, origin, 'no-store');
      }
    }

    if (requestUrl.pathname === '/metar-status/heartbeat') {
      if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin, 'no-store');
      if (!env.METAR_STATUS || !env.METAR_STATUS_KEY) return json({ error: 'METAR status storage is not configured' }, 503, origin, 'no-store');
      if (!secretMatches(request.headers.get('Authorization'), env.METAR_STATUS_KEY)) return json({ error: 'Unauthorized' }, 401, origin, 'no-store');
      try {
        await env.METAR_STATUS.put('last_seen', String(Date.now()), { expirationTtl: 600 });
        return json({ ok: true }, 200, origin, 'no-store');
      } catch {
        return json({ error: 'Unable to record status' }, 503, origin, 'no-store');
      }
    }

    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405, origin, 'no-store');
    if (requestUrl.pathname !== '/' && requestUrl.pathname !== '/weather') {
      return json({ error: 'Not found' }, 404, origin, 'no-store');
    }
    if (!env.WU_API_KEY) return json({ error: 'WU_API_KEY secret is not configured' }, 500, origin);

    const api = new URL('https://api.weather.com/v2/pws/observations/current');
    api.searchParams.set('stationId', STATION_ID);
    api.searchParams.set('format', 'json');
    api.searchParams.set('units', 'e');
    api.searchParams.set('numericPrecision', 'decimal');
    api.searchParams.set('apiKey', env.WU_API_KEY);

    try {
      const response = await fetch(api.toString(), {
        headers: { 'Accept': 'application/json', 'User-Agent': 'KC8GW-Weather/1.0' },
        cf: { cacheTtl: 60, cacheEverything: true }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return json({ error: 'Weather Underground request failed', status: response.status }, 502, origin);

      const src = data.observations?.[0];
      if (!src) return json({ error: 'No current observation is available for KOHWADSW119' }, 503, origin);
      const imperial = src.imperial || {};

      return json({
        stationId: STATION_ID,
        observation: {
          neighborhood: src.neighborhood || 'KC8GW Personal Weather Station',
          obsTimeUtc: src.obsTimeUtc,
          obsTimeLocal: src.obsTimeLocal,
          humidity: src.humidity,
          winddir: src.winddir,
          uv: src.uv,
          solarRadiation: src.solarRadiation,
          temp: imperial.temp,
          heatIndex: imperial.heatIndex,
          windChill: imperial.windChill,
          dewpt: imperial.dewpt,
          windSpeed: imperial.windSpeed,
          windGust: imperial.windGust,
          pressure: imperial.pressure,
          precipRate: imperial.precipRate,
          precipTotal: imperial.precipTotal
        }
      }, 200, origin);
    } catch {
      return json({ error: 'Weather data is temporarily unavailable' }, 502, origin);
    }
  }
};

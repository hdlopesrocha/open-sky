// Vercel serverless proxy for JPL Horizons (the upstream API does not send CORS headers).
export default async function handler(req, res) {
  try {
    const rawUrl = req.url || '/api/horizons';
    const qIndex = rawUrl.indexOf('?');
    const search = qIndex >= 0 ? rawUrl.slice(qIndex) : '';
    const upstream = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api${search}`, {
      headers: { Accept: 'application/json' },
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=1800');
    res.send(text);
  } catch {
    res.status(502).json({ error: 'JPL Horizons proxy is temporarily unavailable.' });
  }
}

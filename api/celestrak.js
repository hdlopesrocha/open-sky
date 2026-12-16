// Vercel serverless proxy for CelesTrak GP data, cached at the edge to be polite to the upstream service.
export default async function handler(req, res) {
  try {
    const rawUrl = req.url || '/api/celestrak';
    const qIndex = rawUrl.indexOf('?');
    const search = qIndex >= 0 ? rawUrl.slice(qIndex) : '';
    const upstream = await fetch(`https://celestrak.org/NORAD/elements/gp.php${search}`, {
      headers: { Accept: 'text/plain' },
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');
    res.send(text);
  } catch {
    res.status(502).json({ error: 'CelesTrak proxy is temporarily unavailable.' });
  }
}

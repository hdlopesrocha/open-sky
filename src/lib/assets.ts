/**
 * Resolve a file in `public/` against Vite's configured base URL.
 *
 * With the default base (`/`) this returns `/textures/...`, used by the Android
 * WebView shell and self-hosted root deployments. When built for GitHub Pages
 * with `VITE_BASE=/open-sky/`, it returns `/open-sky/textures/...` so textures,
 * star maps and other public assets keep working under a sub-path.
 */
export function publicAsset(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${path.replace(/^\/+/, '')}`;
}

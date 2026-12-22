// Shared by the MCP boundary and UI. Markdown is explicit; raw HTML is never enabled.
export const ARTICLE_LIMITS = Object.freeze({ title: 500, url: 2048, text: 100000, textBytes: 400000, scope: 300 });
export const MCP_BODY_LIMIT = 1024 * 1024; // Includes worst-case JSON escaping.
export function validSourceUrl(value) {
  if (typeof value !== 'string' || value.length > ARTICLE_LIMITS.url || /[\u0000-\u0020\u007f]/u.test(value)) return false;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
}
export function validateArticle(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['title','url','text','scope','format'].includes(key))) return false;
  if (value.format !== undefined && !['text','markdown'].includes(value.format)) return false;
  for (const key of ['title','text']) if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > ARTICLE_LIMITS[key]) return false;
  if (!validSourceUrl(value.url) || new TextEncoder().encode(value.text).length > ARTICLE_LIMITS.textBytes) return false;
  return value.scope === undefined || (typeof value.scope === 'string' && value.scope.length <= ARTICLE_LIMITS.scope);
}

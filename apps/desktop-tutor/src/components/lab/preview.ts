/**
 * Build the Live Preview document: index.html with its linked stylesheets and
 * scripts inlined from the project files, so the sandboxed iframe needs no server.
 */
export function buildPreview(files: Record<string, string>, entry = 'index.html'): string | null {
  const html = files[entry];
  if (html === undefined) return null;
  const css = (href: string) => files[href.replace(/^\.?\//, '')];
  return html
    .replace(/<link\b[^>]*?href=["']([^"']+)["'][^>]*>/gi, (tag, href: string) => {
      if (!/rel=["']?stylesheet/i.test(tag)) return tag;
      const text = css(href);
      return text === undefined ? tag : `<style data-from="${href}">\n${text}\n</style>`;
    })
    .replace(/<script\b([^>]*?)src=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, _a, src: string) => {
      const text = css(src);
      return text === undefined ? tag : `<script>\n${text.replace(/<\/script>/gi, '<\\/script>')}\n</script>`;
    });
}

/**
 * Build the Live Preview document: index.html with its linked stylesheets and
 * scripts inlined from the project files, so the sandboxed iframe needs no server.
 */
export function buildPreview(files: Record<string, string>, entry = 'index.html', storage: Record<string, string> = {}): string | null {
  const html = files[entry];
  if (html === undefined) return null;
  const css = (href: string) => files[href.replace(/^\.?\//, '')];
  return withStorage(html, storage)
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

/**
 * The preview runs in a sandbox with no origin, where the real localStorage throws.
 * Give it a working one: it starts from what the page saved last time and reports
 * every change to the Code Lab (postMessage { labStorage }), which keeps it.
 */
function withStorage(html: string, storage: Record<string, string>): string {
  const data = JSON.stringify(storage).replace(/</g, '\\u003c');
  const shim = `<script>(function(){try{window.localStorage.length;return}catch(e){}var d=${data};function save(){parent.postMessage({labStorage:d},'*')}var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v);save()},removeItem:function(k){delete d[String(k)];save()},clear:function(){d={};save()},key:function(i){return Object.keys(d)[i]||null}};Object.defineProperty(s,'length',{get:function(){return Object.keys(d).length}});try{Object.defineProperty(window,'localStorage',{value:s,configurable:true})}catch(e){}})();</script>`;
  const head = /<head[^>]*>/i.exec(html);
  return head ? html.slice(0, head.index + head[0].length) + shim + html.slice(head.index + head[0].length) : shim + html;
}

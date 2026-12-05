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
  const shim = CONSOLE_SHIM + `<script>(function(){try{window.localStorage.length;return}catch(e){}var d=${data};function save(){parent.postMessage({labStorage:d},'*')}var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v);save()},removeItem:function(k){delete d[String(k)];save()},clear:function(){d={};save()},key:function(i){return Object.keys(d)[i]||null}};Object.defineProperty(s,'length',{get:function(){return Object.keys(d).length}});try{Object.defineProperty(window,'localStorage',{value:s,configurable:true})}catch(e){}})();</script>`;
  const head = /<head[^>]*>/i.exec(html);
  return head ? html.slice(0, head.index + head[0].length) + shim + html.slice(head.index + head[0].length) : shim + html;
}

/**
 * Everything the page prints (console.log/info/warn/error) and every uncaught error
 * goes to the Code Lab's Debug Console: postMessage { labConsole: { level, text } }.
 */
export const CONSOLE_SHIM = `<script>(function(){function f(v,d){d=d||0;try{if(typeof v==='string')return d?JSON.stringify(v):v;if(v===undefined)return 'undefined';if(typeof v==='number'||typeof v==='boolean'||v===null)return String(v);if(typeof v==='bigint')return v+'n';if(typeof v==='symbol')return v.toString();if(typeof v==='function')return 'ƒ '+(v.name||'anonymous')+'()';if(v instanceof Error)return v.name+': '+v.message;if(d>2)return '…';if(v instanceof Set)return 'Set('+v.size+') {'+Array.from(v,function(x){return f(x,d+1)}).join(', ')+'}';if(v instanceof Map)return 'Map('+v.size+') {'+Array.from(v,function(e){return f(e[0],d+1)+' => '+f(e[1],d+1)}).join(', ')+'}';if(Array.isArray(v)||ArrayBuffer.isView(v))return '['+Array.prototype.map.call(v,function(x){return f(x,d+1)}).join(', ')+']';if(v instanceof Date)return v.toString();if(v instanceof Element)return '<'+v.tagName.toLowerCase()+(v.id?' id="'+v.id+'"':'')+(v.className&&typeof v.className==='string'?' class="'+v.className+'"':'')+'>';return JSON.stringify(v)}catch(e){return String(v)}}function send(l,a){try{parent.postMessage({labConsole:{level:l,text:Array.prototype.map.call(a,function(x){return f(x,0)}).join(' ')}},'*')}catch(e){}}['log','info','warn','error','debug'].forEach(function(l){var o=console[l];console[l]=function(){send(l,arguments);return o&&o.apply(console,arguments)}});window.addEventListener('error',function(e){var t=e.message||'error';send('error',[(/^Uncaught/.test(t)?'':'Uncaught ')+t+(e.lineno?' (line '+e.lineno+')':'')])});window.addEventListener('unhandledrejection',function(e){send('error',['Uncaught (in promise) '+f(e.reason)])})})();</script>`;

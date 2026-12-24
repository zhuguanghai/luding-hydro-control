import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// 将 Vite 构建产物单文件化：JS/CSS 全量内联进 dist/index.html
// 解决浏览器 file:// 直接打开时外置 ES module 被 CORS 拦截导致的白屏问题
const dist = '/mnt/agents/output/app/dist';
let html = readFileSync(join(dist, 'index.html'), 'utf8');

const jsFile = readdirSync(join(dist, 'assets')).find(f => f.endsWith('.js'));
let js = readFileSync(join(dist, 'assets', jsFile), 'utf8');
if (/<\/script/i.test(js)) {
  js = js.replace(/<\/script/gi, '<\\/script');
  console.log('escaped closing script tags in JS');
}
const scriptTag = new RegExp('<script type="module" crossorigin src="\\./assets/' + jsFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"></script>');
if (!scriptTag.test(html)) { console.error('JS tag not found'); process.exit(1); }
html = html.replace(scriptTag, () => '<script type="module">\n' + js + '\n</script>');

const cssFile = readdirSync(join(dist, 'assets')).find(f => f.endsWith('.css'));
const css = readFileSync(join(dist, 'assets', cssFile), 'utf8');
if (/<\/style/i.test(css)) { console.error('unexpected closing style in CSS'); process.exit(1); }
const cssTag = new RegExp('<link rel="stylesheet" crossorigin href="\\./assets/' + cssFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '">');
if (!cssTag.test(html)) { console.error('CSS tag not found'); process.exit(1); }
html = html.replace(cssTag, () => '<style>\n' + css + '\n</style>');

writeFileSync(join(dist, 'index.html'), html);
console.log('inlined OK, index.html bytes =', Buffer.byteLength(html));
const refs = [...new Set([...js.matchAll(/assets\/[\w.-]+/g)].map(m => m[0]))];
console.log('residual asset refs in JS:', JSON.stringify(refs));

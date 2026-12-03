// Webアプリ（PWA）を dist/ に作る: expo export → 相対パス化・manifest・Service Worker追加
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

execSync('npx expo export -p web --output-dir dist', { stdio: 'inherit' });

let html = readFileSync('dist/index.html', 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="ja">')
  .replace(/(src|href)="\/(?!\/)/g, '$1="./')
  .replace(
    '</head>',
    `<link rel="manifest" href="./manifest.webmanifest"/>
<link rel="apple-touch-icon" href="./apple-touch-icon.png"/>
<meta name="theme-color" content="#0E1420"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
<meta name="description" content="経済指標でドル円が何pips動いたか、スキャルピングの記録・分析、メンタル管理、ロット計算ができる無料Webアプリ。"/>
<meta property="og:title" content="スキャルノート｜ドル円の指標pipsとスキャルピング分析"/>
<meta property="og:description" content="経済指標の発表後、ドル円は何pips動いた？過去の統計とトレード記録・メンタル管理を無料で。"/>
<meta property="og:image" content="./icon-512.png"/>
<meta name="twitter:card" content="summary"/>
<style>html,body{background:#0E1420}</style>
</head>`,
  )
  .replace(
    '</body>',
    `<script>if('serviceWorker' in navigator){addEventListener('load',function(){navigator.serviceWorker.register('./sw.js')})}</script>
</body>`,
  );
writeFileSync('dist/index.html', html);

for (const f of readdirSync('public')) copyFileSync(`public/${f}`, `dist/${f}`);

// Service Worker: アプリ本体はキャッシュ優先、データは通信優先（オフラインでも開ける）
const jsFiles = readdirSync('dist/_expo/static/js/web').map((f) => `./_expo/static/js/web/${f}`);
const version = createHash('sha1').update(jsFiles.join()).digest('hex').slice(0, 10);
const shell = ['./', './index.html', './manifest.webmanifest', './icon-192.png', ...jsFiles];
writeFileSync(
  'dist/sw.js',
  `const V='scalpnote-${version}';const SHELL=${JSON.stringify(shell)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
if(u.pathname.includes('/data/')){e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));return}
e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
`,
);
if (!existsSync('dist/data')) mkdirSync('dist/data');
if (existsSync('data/indicators.json')) copyFileSync('data/indicators.json', 'dist/data/indicators.json');
writeFileSync('dist/.nojekyll', '');
console.log('built dist/ version', version);

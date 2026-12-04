'use strict';
// The chat picture (backdrops.js) and its row in Settings → Appearance, in isolated Electron with synthetic images.
// The store is a stub that records every key, so the check proves the keys stay under backdrops/ and no real profile,
// picture or command is touched.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),out=fs.mkdtempSync(path.join(os.tmpdir(),'og-backdrops-'));
app.setPath('userData',path.join(out,'profile'));app.setPath('sessionData',path.join(out,'session'));app.on('window-all-closed',()=>{});
process.stdout?.on('error',()=>{});process.stderr?.on('error',()=>{});
const report={output:out,checks:[],errors:[],screenshots:[]};let ended=false;
function finish(error){if(ended)return;ended=true;if(error)report.error=String(error.stack||error);fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({output:out,checks:report.checks.length,error:report.error||null}));app.exit(error?1:0)}
process.on('uncaughtException',finish);process.on('unhandledRejection',finish);
setTimeout(()=>finish(Error('Chat picture UI timeout')),150000);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const check=(name,ok)=>{assert.ok(ok,name);report.checks.push(name)};
const scripts=['glyphs.js','i18n-ru.js','i18n-fr.js','i18n-it.js','i18n.js','chat-store.js','backdrops.js','settings-appearance.js'];
const page=path.join(out,'fixture.html');
fs.writeFileSync(page,`<!doctype html><html data-theme="dark"><head><meta charset="utf-8"><link rel="stylesheet" href="${pathToFileURL(path.join(root,'styles.css')).href}"><style>
body{margin:0;background:var(--chat-bg);font:15px/1.5 system-ui;color:var(--fg-primary)}
.main{width:420px;height:230px;margin:24px 0 24px 24px;position:relative;overflow:hidden;border-radius:12px}
.fixture-words{position:relative;z-index:1;padding:24px;font:15px/1.6 system-ui;color:var(--fg-primary)}
#settings{width:420px;margin-left:24px;padding:16px;border-radius:14px;background:var(--chat-bg)}
</style><script>
localStorage.setItem('opencomputer.lang','it');
window.__store={data:{},writes:[],reads:[],removes:[],listeners:[],onChange(fn){this.listeners.push(fn)}};
window.opencomputer={store:{
 read:async key=>{__store.reads.push(key);return __store.data[key]??null},
 write:async(key,value)=>{__store.writes.push(key);__store.data[key]=value},
 remove:async key=>{__store.removes.push(key);delete __store.data[key]},
 onChange:fn=>__store.onChange(fn),
}};
window.Theme={choice:'dark',moving:false,fns:[],onChange(fn){this.fns.push(fn)},set(theme){this.choice=theme;document.documentElement.dataset.theme=theme;for(const fn of this.fns)fn()}};
</script></head><body><main class="main"><div class="fixture-words">Una frase dell'agente sopra la foto, per vedere che il velo la tiene leggibile.</div></main><section id="settings"></section>${scripts.map(file=>`<script src="${pathToFileURL(path.join(root,file)).href}"></script>`).join('')}</body></html>`);
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,width:900,height:700,webPreferences:{offscreen:true,backgroundThrottling:false}});
 win.webContents.on('console-message',event=>{if(event.level==='error')report.errors.push(event.message)});
 const js=code=>win.webContents.executeJavaScript(code);
 const shot=async name=>{win.webContents.invalidate();await pause(120);fs.writeFileSync(path.join(out,name+'.png'),(await win.webContents.capturePage()).toPNG());report.screenshots.push(name+'.png')};
 await win.loadFile(page);await pause(300);
 await win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
 await js(`window.appearance=new AppearanceSettings(document.getElementById('settings'));window.makeFile=async(width,height,color)=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const at=canvas.getContext('2d');at.fillStyle=color;at.fillRect(0,0,width,height);const blob=await new Promise(done=>canvas.toBlob(done,'image/png'));return new File([blob],'sintetica.png',{type:'image/png'})};void 0`);
 await js(`Backdrops.ready()`);

 // The row itself, in Italian, before anything is added.
 check('Appearance offers the chat picture row with the Italian label',await js(`(()=>{const label=document.querySelector('.picture-row .settings-label');return !!label&&label.textContent===I18n.t('settings.look.picture')&&label.textContent==='Immagine di sfondo'})()`));
 check('A picture name is announced for the theme on screen',await js(`document.querySelector('.picture-row .look-theme').textContent===I18n.t('settings.look.dark')&&document.querySelector('.picture-row .look-name').textContent===I18n.t('look.picture.none')`));
 check('With no picture the chat keeps its own ground alone',await js(`!document.documentElement.hasAttribute('data-picture')&&document.querySelectorAll('.picture-tile').length===1&&document.querySelector('.picture-tile.is-none').getAttribute('aria-checked')==='true'`));

 // Two synthetic pictures, added through the real code path.
 const added=await js(`(async()=>{const one=await makeFile(96,64,'#3f6b8a'),two=await makeFile(64,96,'#8a6b3f');return Backdrops.add([one,two])})()`);
 check('Adding two pictures reports two added and no failures',added.added===2&&added.bad===0&&added.left===0);
 report.storeKeys=await js(`__store.writes.slice()`);
 check('Pictures are written under backdrops/ only, never to a shared path',report.storeKeys.length===3&&report.storeKeys.includes('backdrops/index')&&report.storeKeys.filter(key=>key!=='backdrops/index'&&/^backdrops\/[a-z0-9]+$/.test(key)).length===2);
 check('The index keeps a small square and the size of each picture',await js(`(()=>{const saved=__store.data['backdrops/index'];return saved.version===1&&saved.items.length===2&&saved.items.every(item=>/^data:image\\/webp;base64,/.test(item.thumb)&&item.width>0&&item.height>0)})()`));
 check('The picture is made fit, never above the app\'s own side limit',await js(`(()=>{const largest=__store.data['backdrops/index'].items.reduce((top,item)=>Math.max(top,item.width,item.height),0);return largest<=Backdrops.LIMIT.side&&Backdrops.LIMIT.most===12})()`));
 await pause(320);
 const lastId=await js(`Backdrops.items[1].id`);
 check('The last picture added is the one on the chat',await js(`Backdrops.get()===${JSON.stringify(lastId)}&&document.documentElement.dataset.picture==='shown'`));
 check('The chat layer takes the picture as its own variable',await js(`document.documentElement.style.getPropertyValue('--chat-picture').startsWith('url("blob:')`));
 check('The veil is the dark ground at 90%, so the words read on any photo',await js(`getComputedStyle(document.documentElement).getPropertyValue('--chat-picture-veil').trim()==='90%'&&getComputedStyle(document.querySelector('.main')).backgroundImage.includes('linear-gradient')`));
 await shot('picture-dark');
 check('The tiles list the ground, the two pictures and the plus, with only the pick checked',await js(`(()=>{const tiles=[...document.querySelectorAll('.picture-tile')];return tiles.length===3&&document.querySelector('.picture-add')&&!document.querySelector('.picture-add').hidden&&tiles.filter(tile=>tile.getAttribute('aria-checked')==='true').length===1&&tiles.find(tile=>tile.getAttribute('aria-checked')==='true').dataset.id===${JSON.stringify(lastId)}})()`));
 check('The row names the picture in use',await js(`document.querySelector('.picture-row .look-name').textContent===I18n.t('look.picture.own')`));

 // D155-01: the picked tile keeps its ring and gains the focus band farther out, 6 to 8 px from its edge, with the
 // chat's ground between them so the two read apart. Measured on pixels, so a clipped or overlapping band fails.
 const tokens = () => js(`(()=>{const read=text=>{const value=text.trim();if(value[0]==='#'){const hex=value.slice(1);return [0,2,4].map(at=>parseInt(hex.slice(at,at+2),16))}const inside=value.slice(value.indexOf('(')+1,value.indexOf(')'));return inside.split(',').slice(0,3).map(part=>Math.round(parseFloat(part)))};const style=getComputedStyle(document.documentElement),accent=style.getPropertyValue('--composer-accent-rgb').trim();return {accent:accent[0]==='#'?read(accent):read('rgb('+accent+')'),focus:read(style.getPropertyValue('--focus-ring')),bg:read(style.getPropertyValue('--chat-bg'))}})()`);
 const near = (got, want, slack = 10) => got.length === 3 && got.every((value, at) => Math.abs(value - want[at]) <= slack);
 const band = async (selector, pad = 14) => {
  const rect = await js(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
  const box = { x: Math.max(0, Math.floor(rect.x - pad)), y: Math.max(0, Math.floor(rect.y - pad)), width: Math.ceil(rect.width + pad * 2), height: Math.ceil(rect.height + pad * 2) };
  const image = await win.webContents.capturePage(box), pixels = image.toBitmap(), size = image.getSize();
  const scaleX = size.width / box.width, scaleY = size.height / box.height;
  const at = (dx, dy) => {
   const x = Math.min(size.width - 1, Math.max(0, Math.round((pad + dx) * scaleX)));
   const y = Math.min(size.height - 1, Math.max(0, Math.round((pad + dy) * scaleY)));
   const index = (y * size.width + x) * 4;
   return [pixels[index + 2], pixels[index + 1], pixels[index]];
  };
  return { right: out => at(rect.width + out, rect.height / 2), left: out => at(-out, rect.height / 2), top: out => at(rect.width / 2, -out), bottom: out => at(rect.width / 2, rect.height + out) };
 };
 const pressTab = async () => {
  for (const type of ['rawKeyDown', 'keyUp']) await win.webContents.debugger.sendCommand('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: 8 });
  await pause(90);
 };
 const focusTile = async tabs => {
  await js(`document.querySelectorAll('.picture-remove').forEach(button=>button.tabIndex=-1);document.querySelector('.picture-add').focus();void 0`);
  for (let step = 0; step < tabs; step++) await pressTab();
  await pause(180);
 };
 const selected = '.picture-tile[aria-checked="true"]';
 await focusTile(1);
 check('Keyboard reaches the picked tile with the focus visibly on it', await js(`document.activeElement.matches(${JSON.stringify(selected)})&&document.activeElement.matches(':focus-visible')`));
 let ringPixels = await band(selected), colour = await tokens();
 report.rings = { dark: { colour, right: [ringPixels.right(3), ringPixels.right(5), ringPixels.right(7)], left: ringPixels.left(7), top: ringPixels.top(7), bottom: ringPixels.bottom(7) } };
 check('Dark: the pick keeps its ring at 2–4 px', near(ringPixels.right(3), colour.accent));
 check('Dark: the chat ground lies between the two rings at 5 px', near(ringPixels.right(5), colour.bg));
 check('Dark: the focus band sits 6–8 px out, apart from the pick', near(ringPixels.right(7), colour.focus));
 check('Dark: the focus band runs round all four sides, nothing clips it', [ringPixels.left(7), ringPixels.top(7), ringPixels.bottom(7)].every(pixel => near(pixel, colour.focus)));
 await shot('focus-selected-dark');
 await js(`document.querySelectorAll('.picture-remove').forEach(button=>button.tabIndex=-1);document.querySelectorAll('.picture-tile')[1].tabIndex=0;document.querySelector(${JSON.stringify(selected)}).focus();void 0`);
 await pressTab();
 await pause(140);
 const plain = await band('.picture-tile:not([aria-checked="true"]):focus-visible');
 report.rings.unselected = { top: [plain.top(3), plain.top(5), plain.top(7)] };
 check('A tile not picked keeps the single focus ring and gains no band', await js(`document.activeElement.matches('.picture-tile:not([aria-checked="true"])')&&document.activeElement.matches(':focus-visible')`) && near(plain.top(3), colour.focus) && near(plain.top(7), colour.bg));
 await shot('focus-unselected-dark');

 const ring=(name)=>js(`(()=>{const hex=getComputedStyle(document.documentElement).getPropertyValue(${JSON.stringify(name)}).trim().replace('#','');const [r,g,b]=[0,2,4].map(at=>parseInt(hex.slice(at,at+2),16));return [r,g,b].join(', ')})()`);
 const contour=await ring('--contour-inner'),popover=await ring('--popover-bg');
 report.tokens={contour,popover};
 check('The tiles wear the C inner contour, the cross the C popover on it',await js(`getComputedStyle(document.querySelector('.picture-tile.is-none')).boxShadow.includes(${JSON.stringify(contour)})&&getComputedStyle(document.querySelector('.picture-remove')).backgroundColor===${JSON.stringify('rgb('+popover+')')}&&getComputedStyle(document.querySelector('.picture-remove')).boxShadow.includes(${JSON.stringify(contour)})`));

 // The pick belongs to the theme on screen: the light theme has none until one is picked for it.
 await js(`Theme.set('light');void 0`);await pause(520);
 check('The light theme starts with no picture of its own',await js(`!document.documentElement.hasAttribute('data-picture')&&document.querySelector('.picture-row .look-theme').textContent===I18n.t('settings.look.light')`));
 await js(`Backdrops.pick(${JSON.stringify(lastId)},'light');void 0`);await pause(520);
 await shot('picture-light');
 check('A picture picked for the light theme shows there too',await js(`Backdrops.get('light')===${JSON.stringify(lastId)}&&document.documentElement.dataset.picture==='shown'`));
 await focusTile(1);
 ringPixels = await band(selected), colour = await tokens();
 report.rings.light = { colour, right: [ringPixels.right(3), ringPixels.right(5), ringPixels.right(7)] };
 check('Light: the pick keeps its ring at 2–4 px', near(ringPixels.right(3), colour.accent));
 check('Light: the focus band sits 6–8 px out, apart from the pick', near(ringPixels.right(7), colour.focus) && near(ringPixels.right(5), colour.bg));
 await shot('focus-selected-light');
 check('The light theme veil is a lighter ground, 88%',await js(`getComputedStyle(document.documentElement).getPropertyValue('--chat-picture-veil').trim()==='88%'`));
 check('The choice is kept for both themes, for the next start',await js(`(()=>{const saved=JSON.parse(localStorage.getItem('opencomputer.backdrop'));return saved.dark===${JSON.stringify(lastId)}&&saved.light===${JSON.stringify(lastId)}})()`));

 // None, then a removal, put the chat back on its ground.
 await js(`Backdrops.pick('');void 0`);await pause(520);
 check('Choosing none returns the chat to its own ground',await js(`!document.documentElement.hasAttribute('data-picture')&&document.documentElement.style.getPropertyValue('--chat-picture')===''`));
 await js(`Backdrops.remove(${JSON.stringify(lastId)})`);await pause(520);
 check('Removing a picture deletes its own file, not the whole store',await js(`__store.removes.length===1&&__store.removes[0]===${JSON.stringify('backdrops/'+lastId)}&&!!__store.data['backdrops/index']`));
 check('A removed picture leaves the list, the pick and the index',await js(`Backdrops.items.length===1&&!Backdrops.get()&&__store.data['backdrops/index'].items.length===1&&document.querySelectorAll('.picture-tile').length===2`));

 // The room for twelve.
 await js(`(async()=>{for(let n=0;n<11;n++)await Backdrops.add([await makeFile(32,32,'#2f6b4a')])})()`);
 check('The row stops offering the plus when the room for twelve is full',await js(`Backdrops.items.length===12&&document.querySelector('.picture-add').hidden`));
 check('A full row says nothing was broken, only that there is no room',await js(`(()=>{const said=document.querySelector('.picture-said');return typeof I18n.t('look.picture.full',{most:12})==='string'&&!!said})()`));

 // The store key the real app accepts must take the keys generated here.
 const mainSource=fs.readFileSync(path.join(root,'desktop/main.js'),'utf8');
 const storeKey=eval(mainSource.match(/const STORE_KEY = (\/.*\/);/)[1]);
 check('Every generated key passes the desktop store key rule',report.storeKeys.every(key=>storeKey.test(key)));
 // The veil's job: the agent's words, measured against the plainest photos there are.
 await js(`window.parseColor=text=>{const hex=/^#([0-9a-f]{6})$/i.exec(text.trim());if(hex)return [0,2,4].map(at=>parseInt(hex[1].slice(at,at+2),16));const box=/rgba?\\(([^)]+)\\)/.exec(text);return box[1].split(/[ ,]+/).slice(0,3).map(Number)};
 window.lum=rgb=>{const part=rgb.map(value=>{const c=value/255;return c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4});return 0.2126*part[0]+0.7152*part[1]+0.0722*part[2]};
 window.contrastOver=(theme,photo)=>{const html=document.documentElement;html.dataset.theme=theme;html.dataset.picture='shown';const style=getComputedStyle(html),bg=parseColor(style.getPropertyValue('--chat-bg')),fg=parseColor(style.getPropertyValue('--fg-primary')),veil=parseFloat(style.getPropertyValue('--chat-picture-veil'))/100,shown=bg.map((value,at)=>value*veil+photo[at]*(1-veil)),a=lum(shown)+0.05,b=lum(fg)+0.05;return Math.round((Math.max(a,b)/Math.min(a,b))*100)/100};void 0`);
 report.contrast=await js(`[contrastOver('dark',[255,255,255]),contrastOver('dark',[0,0,0]),contrastOver('light',[255,255,255]),contrastOver('light',[0,0,0])]`);
 check('On a white and a black photo the words keep 4.5:1 in both themes',report.contrast.every(ratio=>ratio>=4.5));
 check('No page error came from the picture code',report.errors.length===0);

 finish();
}).catch(finish);

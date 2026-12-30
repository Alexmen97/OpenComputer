'use strict';
// Keyboard access to the meaning-search actions and the favorites star, and the reduced-motion mascot in the sky.
// Runs the real app with an isolated profile: electron --use-mock-keychain --force-prefers-reduced-motion tests/a11y-1610-ui.cjs
const {app,shell}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=process.env.OPENCOMPUTER_ROOT||path.resolve(__dirname,'..');
const output=process.env.OUT||fs.mkdtempSync(path.join(os.tmpdir(),'og-a11y-1610-')), report={checks:[],failed:[],errors:[]}; let finished=false;
for(const flag of ['disable-backgrounding-occluded-windows','disable-background-timer-throttling','disable-renderer-backgrounding']) app.commandLine.appendSwitch(flag);
for(const name of ['profile','session']) fs.mkdirSync(path.join(output,name),{recursive:true});
app.setPath('userData',path.join(output,'profile')); app.setPath('sessionData',path.join(output,'session')); shell.writeShortcutLink=()=>true;
function finish(error){if(finished)return;finished=true;const bad=error||report.failed.length||report.errors.length;console.log(JSON.stringify({output,checks:report.checks.length,failed:report.failed,error:error?String(error.stack||error).slice(0,900):null,errors:report.errors}));app.exit(bad?1:0)}
process.on('uncaughtException',finish); process.on('unhandledRejection',finish); setTimeout(()=>finish(Error('timeout')),90000);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let main=()=>null; const update=require(path.join(root,'desktop/update.js')), quick=require(path.join(root,'desktop/quick.js')), setup=update.setup; update.setup=host=>{main=host.window;return setup(host)};
app.on('browser-window-created',(_event,win)=>win.webContents.on('console-message',event=>{if(event.level==='error'&&!/ERR_|40[0-9]/.test(event.message))report.errors.push(event.message)}));
require(path.join(root,'desktop/main.js'));
app.whenReady().then(async()=>{
 let win; for(let k=0;k<200;k++){win=main(); if(win&&!win.webContents.isLoading())break; await wait(50)}
 win.setContentSize(1200,860); win.show(); win.focus(); const wc=win.webContents, js=code=>wc.executeJavaScript(code);
 const check=(name,value,want=true)=>{report.checks.push(name); if(JSON.stringify(value)!==JSON.stringify(want))report.failed.push(name+' got '+JSON.stringify(value)+' want '+JSON.stringify(want))};
 const key=async(keyCode,modifiers=[])=>{wc.sendInputEvent({type:'keyDown',keyCode,modifiers}); if(keyCode==='Enter')wc.sendInputEvent({type:'char',keyCode:'\r'}); if(keyCode==='Space')wc.sendInputEvent({type:'char',keyCode:' '}); wc.sendInputEvent({type:'keyUp',keyCode,modifiers}); await wait(120)};
 const active=()=>js("({classe:document.activeElement?.className||'', testo:(document.activeElement?.textContent||'').trim(), tag:document.activeElement?.tagName||'', hidden:!!document.activeElement?.hidden})");
 for(let k=0;k<300&&!await js("typeof settings!=='undefined'&&!document.documentElement.classList.contains('is-splash')").catch(()=>false);k++)await wait(50);
 for(let k=0;k<150&&!await js("typeof chat!=='undefined'&&!document.documentElement.classList.contains('is-splash')").catch(()=>false);k++)await wait(50);

 // ---- Search mind keyboard: offer -> Non ora / Attiva, loading -> Annulla
 await js(`(()=>{
  const m=spotlight.mind; window.__mk={on:0,cancel:0};
  m.bridge={ state:()=>Promise.resolve({stage:'off',size:124000000}), wake:()=>Promise.resolve(), find:()=>Promise.resolve({items:[]}), on:()=>{window.__mk.on++; m.hear({stage:'loading',size:124000000,got:1240000});}, cancel:()=>{window.__mk.cancel++; m.hear({stage:'off',size:124000000});}, watch:()=>{} };
  try{localStorage.removeItem('opencomputer.search.sense.later')}catch{}
  spotlight.show(); spotlight.mind.hear({stage:'off',size:124000000});
  return 0;
 })()`); await wait(300);
 await js("document.querySelector('.spotlight-input').focus();0");
 await js("document.querySelector('.spotlight-input').focus();0");
 const seq=[]; seq.push(await active());
 for(let n=0;n<2;n++){await key('Tab'); seq.push(await active());}
 check('search: Tab reaches Non ora then Attiva inside the panel', [seq[1].classe.includes('is-quiet'),seq[1].testo,seq[2].classe.includes('is-main'),seq[2].testo], [true,'Non ora',true,'Attiva']);
 await key('Tab'); const wrap=await active(); check('search: Tab after Attiva wraps back to the field, not behind the panel', wrap.classe.includes('spotlight-input'));
 await key('Tab',['shift']); const back1=await active();
 check('search: Shift+Tab from the field reaches Attiva', [back1.classe.includes('mind-button'),back1.testo], [true,'Attiva']);
 await key('Tab',['shift']); const back2=await active();
 check('search: Shift+Tab returns Attiva -> Non ora', [back2.classe.includes('is-quiet'),back2.testo], [true,'Non ora']);
 await key('Tab',['shift']); const field=await active(); check('search: Shift+Tab from Non ora reaches the input', field.classe.includes('spotlight-input'));
 // Focus Attiva and activate with Space
 await key('Tab',['shift']); check('search: focus is on Attiva before Space', (await active()).testo, 'Attiva'); await key('Space'); await wait(300);
 check('search: Space on Attiva activates and moves focus to Annulla', [await js('window.__mk.on'), (await active()).testo, (await active()).classe.includes('mind-button')], [1,'Annulla',true]);
 await key('Enter'); await wait(250);
 check('search: Enter on Annulla cancels and leaves focus on a visible control inside the panel', [await js('window.__mk.cancel'), await js("spotlight.panel.contains(document.activeElement) && document.activeElement.getClientRects().length > 0")], [1,true]);
 // Non ora by keyboard
 await js("document.querySelector('.spotlight-input').focus();0"); await key('Tab'); await key('Enter'); await wait(300);
 check('search: Enter on Non ora closes the offer, stores it and returns focus to the field', [await js("localStorage.getItem('opencomputer.search.sense.later')"), await js("spotlight.mind.root.hidden"), await js("document.activeElement?.classList.contains('spotlight-input')")], ['1',true,true]);
 await js("localStorage.removeItem('opencomputer.search.sense.later'); spotlight.close({focus:false});0"); await wait(300);

 // ---- Reduced motion: the sky computer stays still while reading and in the summary
 await js(`(()=>{const m=spotlight.mind; m.bridge={ state:()=>Promise.resolve({stage:'off',size:124000000}), wake:()=>Promise.resolve(), find:()=>Promise.resolve({items:[]}), on:()=>{}, cancel:()=>{}, watch:()=>{} }; try{localStorage.removeItem('opencomputer.search.sense.later')}catch{} spotlight.show(); m.hear({stage:'off',size:124000000}); return 0})()`); await wait(250);
 await js(`(()=>{const m=spotlight.mind, ids=['aaaaaaaaaaaa','bbbbbbbbbbbb','cccccccccccc']; m.hear({stage:'reading', reading:{order:ids,left:40,ready:0,total:3,now:ids[0]}, share:0}); return 0})()`);
 const fly=[]; for(const d of [100,300,300,300]){await wait(d); fly.push(await js("(()=>{const s=spotlight.mind.sky,g=s.ghost;return [Math.round(g.x*10)/10,Math.round(g.y*10)/10,s.solid,g.tall]})()"));}
 check('reduced motion: mascot stays still while reading', [Math.max(...fly.map(v=>v[0]))-Math.min(...fly.map(v=>v[0]))<=2, Math.max(...fly.map(v=>v[1]))-Math.min(...fly.map(v=>v[1]))<=2, fly.every(v=>v[2]===1&&v[3]===40)], [true,true,true]);
 await js("spotlight.mind.hear({stage:'ready',on:true});0"); await wait(350);
 const end=await js("(()=>{const s=spotlight.mind.sky,g=s.ghost;return {scene:s.scene,x:g.x,y:g.y,tall:g.tall,ending:spotlight.mind.ending}})()");
 check('reduced motion: summary keeps the mascot in the same place and size', [end.x===fly[0][0]||Math.abs(end.x-fly[0][0])<=1, end.tall===40 || end.scene==='', fly.every(v=>v[3]===40)], [true,true,true]);
 check('reduced motion preference is active for this check', await js("matchMedia('(prefers-reduced-motion: reduce)').matches"), true);

 // ---- Favorites star keyboard
 await js(`(()=>{const m=(p,id,name)=>({id:p+':'+id,api:id,provider:p,name,context:400000,efforts:['low','high'],defaultEffort:'high',thinking:'levels',tools:true,vision:true}); for(const p of ['openai','anthropic'])settings.keys[p]='fixture-only'; settings.catalog.openai=[m('openai','a','Alpha One'),m('openai','b','Alpha Two')]; settings.catalog.anthropic=[m('anthropic','c','Beta One'),m('anthropic','d','Beta Two')]; settings.favorite=undefined; localStorage.removeItem('opencomputer.models.favorites'); settings.model='anthropic:c'; settings.changed(); settings.show('anthropic:c'); return 0})()`);
 await wait(300); await js("modelStage.open();0"); await wait(700); await js("modelStage.rows[0].focus();0");
 const starSeq=[]; for(let n=0;n<5;n++){starSeq.push(await active()); await key('Tab');}
 check('favorites: Tab reaches each row and then its star', [starSeq[0].classe.includes('model-row'), starSeq[1].classe.includes('model-row-star'), starSeq[2].classe.includes('model-row'), starSeq[3].classe.includes('model-row-star')], [true,true,true,true]);
 await js("document.querySelector('.model-row[data-model=\"anthropic:d\"] .model-row-star').focus();0"); await key('Enter'); await wait(250);
 let st=await js("({kept:settings.favoriteIds(), pressed:document.querySelector('.model-row[data-model=\"anthropic:d\"] .model-row-star')?.getAttribute('aria-pressed'), cls:document.querySelector('.model-row[data-model=\"anthropic:d\"] .model-row-star')?.className, active:document.activeElement?.className})");
 check('favorites: Enter on a focused star adds it and stays on the star with aria-pressed true', [st.kept.includes('anthropic:d'), st.pressed, st.active.includes('model-row-star')], [true,'true',true]);
 await key('Space'); await wait(250);
 st=await js("({kept:settings.favoriteIds(), pressed:document.querySelector('.model-row[data-model=\"anthropic:d\"] .model-row-star')?.getAttribute('aria-pressed')})");
 check('favorites: Space toggles the star off again', [st.kept.includes('anthropic:d'), st.pressed], [false,'false']);
 await key('Enter'); await wait(250);
 st=await js("({kept:settings.favoriteIds(), pressed:document.querySelector('.model-row[data-model=\"anthropic:d\"] .model-row-star')?.getAttribute('aria-pressed')})");
 check('favorites: Enter adds it back for the Favorites list check', [st.kept.includes('anthropic:d'), st.pressed], [true,'true']);
 // selection still works from the row by keyboard
 await js("modelStage.rows.find(r=>r.dataset.model==='anthropic:d').focus();0"); await key('Enter'); await wait(500);
 check('favorites: Enter on the row still selects the model and closes the picker', [await js('chat.model'), await js('modelStage.state')], ['anthropic:d','closed']);
 // remove from the Favorites list: focus moves to the next row, never to body
 await js("modelStage.open();0"); await wait(500); await js("document.querySelector('.model-row[data-model=\"anthropic:d\"] .model-row-star').focus();0"); await key('Enter'); await wait(400);
 const fstate=await js("({kept:settings.favoriteIds(), activeTag:document.activeElement?.tagName, activeCls:document.activeElement?.className, connected:document.activeElement?.isConnected, inRow:!!document.activeElement?.closest('.model-row')})");
 check('favorites: Enter removes the only favorite and focus lands on a visible model row', [fstate.kept.length, fstate.inRow, fstate.connected], [0,true,true]);
 check('No renderer console errors', report.errors, []);
}).then(()=>finish(),finish);

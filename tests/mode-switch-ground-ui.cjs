'use strict';
// The real app in a disposable profile. While Chat and Agent are switched only the words move: the chat's ground, its
// picture, its texture and its round corner stay where they are. The switch is held at its first moment and compared
// with the picture before it. Run: npm run test:mode-switch-ui (another copy of the app: OPENCOMPUTER_ROOT).
const {app,shell}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.OPENCOMPUTER_ROOT||path.resolve(__dirname,'..'),output=fs.mkdtempSync(path.join(os.tmpdir(),'og-mode-switch-')),report={output,checks:[],errors:[]};let finished=false;
for(const flag of ['disable-backgrounding-occluded-windows','disable-background-timer-throttling','disable-renderer-backgrounding'])app.commandLine.appendSwitch(flag);
for(const name of ['profile','session'])fs.mkdirSync(path.join(output,name));
app.setPath('userData',path.join(output,'profile'));app.setPath('sessionData',path.join(output,'session'));shell.writeShortcutLink=()=>true;
function finish(error){if(finished)return;finished=true;console.log(JSON.stringify({output,checks:report.checks.length,moved:report.moved,error:error?String(error.stack||error).slice(0,600):null}));app.exit(error?1:0)}
process.on('uncaughtException',finish);process.on('unhandledRejection',finish);setTimeout(()=>finish(Error('Mode switch check timeout')),60000);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let main=()=>null;const update=require(path.join(root,'desktop/update.js')),setup=update.setup;update.setup=host=>{main=host.window;return setup(host)};
require(path.join(root,'desktop/main.js'));
app.whenReady().then(async()=>{
 let win;for(let k=0;k<200;k++){win=main();if(win&&!win.webContents.isLoading())break;await wait(50)}
 win.setContentSize(1200,860);const js=code=>win.webContents.executeJavaScript(code);await wait(3000);
 // A new profile meets the welcome tour once the opening has finished: wait for the opening, put the tour away and
 // wait until it has really gone (a click during the opening would be answered by the tour opening afterwards).
 for(let k=0;k<150&&!await js("!document.documentElement.classList.contains('is-splash')&&!!document.querySelector('.tour')").catch(()=>false);k++)await wait(100);
 await wait(300);for(let k=0;k<80&&await js("!!document.querySelector('.tour')");k++){await js("document.querySelector('.tour-skip')?.click()");await wait(100)}
 await wait(200);assert.equal(await js("!!document.querySelector('.tour')"),false,'The welcome tour is gone');
 await js("(async()=>{await Backdrops.ready();const c=document.createElement('canvas');c.width=1600;c.height=1000;const g=c.getContext('2d');for(let i=0;i<80;i++){g.fillStyle='hsl('+i*47+' 60% 50%)';g.fillRect(i*20,0,10,1000)}const b=await new Promise(r=>c.toBlob(r,'image/png'));await Backdrops.add([new File([b],'p.png',{type:'image/png'})])})()");
 // The window's real scale and layout: the boxes are in CSS px relative to the live viewport, the crop scales by
 // the captured window's pixels per CSS px (image width / innerWidth), so the test measures at the window's own scale.
 const [vw,vh,mainLeft,composerLeft]=await js('[innerWidth,innerHeight,document.querySelector(".main").getBoundingClientRect().left,document.querySelector(".composer").getBoundingClientRect().left]');
 // The left strip samples the bare ground between the chat's left edge and the composer: at the window's own scale
 // (125% on a 1x screen) the composer reaches close to the edge and the folder button of the ghost stands in that
 // margin, so the strip must stop short of it. The other boxes hold only ground in both modes.
 const leftX=Math.round(mainLeft)+2,leftWidth=Math.max(8,Math.min(30,Math.floor(composerLeft-mainLeft)-6));
 const places={corner:{x:Math.round(mainLeft)-15,y:26,width:60,height:26},left:{x:leftX,y:300,width:leftWidth,height:200},top:{x:Math.round(mainLeft)+260,y:30,width:300,height:30},bottom:{x:Math.round(mainLeft)+20,y:vh-35,width:300,height:32},bare:{x:vw-250,y:150,width:200,height:200}};
 const grab=async()=>{const image=await win.webContents.capturePage(),scale=image.getSize().width/vw;return Object.fromEntries(Object.entries(places).map(([name,box])=>[name,image.crop(Object.fromEntries(Object.entries(box).map(([key,value])=>[key,Math.round(value*scale)]))).toBitmap()]))};
 report.moved=[];await js("Theme.set('light')");await wait(900);
 for(const look of ['picture','texture','plain']){
  await js(`Backdrops.pick(${look==='picture'?'Backdrops.items[0].id':"''"});window.Look?.set('texture','${look==='texture'?'velvet':'stock'}')`);await wait(1300);
  for(const mode of ['chat','ghost']){
   await js('document.activeElement?.blur();0');const before=await grab();
   await js(`workspaceMode.set('${mode}');window.held=document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations!==Infinity);held.forEach(a=>{a.pause();a.currentTime=0});0`);await wait(150);
   assert.ok(await js('held.length>2'),'The switch is animated');const now=await grab();
   const ground=await js(`Object.values(${JSON.stringify(places)}).every(p=>{const e=document.elementFromPoint(p.x+p.width/2,p.y+p.height/2);return !!e&&e.matches(".thread, .thread-view, .main")})`);
   report.checks.push('ground');assert.ok(ground,`Every measured area is bare ground in ${look} ${mode}`);
   for(const name of Object.keys(places)){let most=0;for(let k=0;k<before[name].length;k++)most=Math.max(most,Math.abs(before[name][k]-now[name][k]));if(most>3)report.moved.push(`${look} ${mode} ${name} ${most}`);report.checks.push(name)}
   await js('held.forEach(a=>a.finish());0');await wait(350)}}
 assert.deepEqual(report.moved,[],'The ground stays while the modes are switched');
}).then(()=>finish(),finish);

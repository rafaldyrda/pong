{
const $=id=>document.getElementById(id);
const cv=$('cv'),cx=cv.getContext('2d'),scr=$('scr'),ov=$('ov');
const W=480,L=720,M=22,T=12,PL=92,R=8,WIN=7;
const PFX='retropong-v2-';            // keeps our game codes apart from other PeerJS apps
const DIFF=[{ai:240,err:40,sp:360},{ai:360,err:22,sp:420},{ai:540,err:8,sp:480}];
const opt={d:1,snd:true};
try{const o=JSON.parse(localStorage.getItem('pong-opt')||'{}');if(o&&typeof o==='object'){if([0,1,2].includes(o.d))opt.d=o.d;if(typeof o.snd==='boolean')opt.snd=o.snd}}catch(e){}
const CODE_LEN=6,MAX_MSG=600,MAX_RATE=90;   // code length; max message size (chars); max messages per second from the other phone
const clampN=(x,a,z)=>Math.min(Math.max(x,a),z);
function rateOK(c){const n=performance.now();if(!c._w||n-c._w>1000){c._w=n;c._n=0}return ++c._n<=MAX_RATE}
function parseMsg(raw){if(typeof raw!=='string'||raw.length>MAX_MSG)return null;try{const d=JSON.parse(raw);return d&&typeof d==='object'&&!Array.isArray(d)?d:null}catch(e){return null}}
function sendMsg(c,o){try{c.send(JSON.stringify(o))}catch(e){}}
let mode='menu',phase='idle',portrait=false;
let pu=W/2,ou=W/2,ouT=W/2,b=null,sMe=0,sOp=0,wait=0,serveDir=1;
let keys={},target=null,last=0;
let peer=null,conn=null,code='',guestU=W/2,lastSend=0;
let rx=null,rxT=0,gPh=null,gState='',joinTimer=null;
const clampP=x=>Math.min(Math.max(x,PL/2),W-PL/2),r1=x=>Math.round(x*10)/10;
let ac=null;
function beep(f,d=.06){if(!opt.snd)return;try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.value=f;g.gain.value=.06;o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+d)}catch(e){}}

function show(id){ov.hidden=!id;for(const p of['pMenu','pHost','pMsg'])$(p).hidden=p!==id;bar()}
function msgPanel(t,s,btn,fn){$('mT').textContent=t;$('mS').textContent=s||'';const m=$('mBtn');m.hidden=!btn;m.textContent=btn||'';m.onclick=fn||null;show('pMsg')}
function bar(){$('diff').style.visibility=mode==='cpu'||mode==='menu'?'visible':'hidden';const p=$('pause');p.disabled=!((mode==='cpu'||mode==='host')&&(phase==='play'||phase==='pause'));p.textContent=phase==='pause'?'Resume':'Pause'}

function size(){portrait=scr.clientWidth<560;const cw=portrait?W:L,ch=portrait?L:W,dpr=Math.min(devicePixelRatio||1,2);cv.width=cw*dpr;cv.height=ch*dpr;cx.setTransform(dpr,0,0,dpr,0,0);draw()}
function toXY(u,v){return portrait?[u,v]:[L-v,u]}
function rect(u,v,lu,lv){const[x,y]=toXY(u,v);if(portrait)cx.fillRect(x-lu/2,y-lv/2,lu,lv);else cx.fillRect(x-lv/2,y-lu/2,lv,lu)}
function draw(){
 const cw=portrait?W:L,ch=portrait?L:W;
 cx.fillStyle='#050505';cx.fillRect(0,0,cw,ch);
 cx.fillStyle='rgba(244,241,232,.35)';for(let i=8;i<W;i+=28)rect(i+6,L/2,12,4);
 cx.fillStyle='#f4f1e8';cx.textAlign='center';cx.textBaseline='middle';
 cx.font='700 56px Silkscreen, monospace';cx.globalAlpha=.55;
 let[x,y]=toXY(W/2,L*.3);cx.fillText(sOp,x,y);[x,y]=toXY(W/2,L*.7);cx.fillText(sMe,x,y);
 cx.font='600 13px Figtree, sans-serif';cx.globalAlpha=.5;
 [x,y]=toXY(W/2,L*.3+42);cx.fillText(mode==='cpu'||mode==='menu'?'CPU':'OPPONENT',x,y);[x,y]=toXY(W/2,L*.7+42);cx.fillText('YOU',x,y);
 cx.globalAlpha=1;cx.shadowColor='rgba(244,241,232,.8)';cx.shadowBlur=12;
 rect(pu,L-M-T/2,PL,T);rect(ou,M+T/2,PL,T);
 if(b){cx.fillStyle=b.w&&Math.floor(performance.now()/90)%2?'rgba(244,241,232,.3)':'#f4f1e8';rect(b.u,b.v,R*2,R*2)}
 cx.shadowBlur=0;
}

/* ---------- simulation (vs computer, or as online host) ---------- */
function serve(){const sp=mode==='cpu'?DIFF[opt.d].sp:420,a=Math.random()*.8-.4;b={u:W/2,v:L/2,du:Math.sin(a)*sp,dv:Math.cos(a)*sp*serveDir,sp,w:1};wait=.8}
function reset(){sMe=0;sOp=0;serveDir=1;serve()}
function hit(pc,dir){const rel=Math.max(-1,Math.min(1,(b.u-pc)/(PL/2+R)));b.sp=Math.min(b.sp*1.06,1100);const a=rel*1.05;b.du=Math.sin(a)*b.sp;b.dv=Math.cos(a)*b.sp*dir;beep(dir<0?520:440)}
function point(me){
 if(me)sMe++;else sOp++;beep(me?880:180,.18);serveDir=me?-1:1;
 if(sMe>=WIN||sOp>=WIN){phase='over';b=null;
  msgPanel(sMe>=WIN?'You win!':(mode==='cpu'?'CPU wins':'Opponent wins'),`Final score ${sMe} – ${sOp}`,'Play again',startPlay)}
 else serve();
}
function moveMe(dt){if(keys.up)pu-=520*dt;if(keys.down)pu+=520*dt;if(target!=null)pu+=(target-pu)*Math.min(1,dt*18);pu=clampP(pu)}
function step(dt){
 if(mode==='cpu'){const D=DIFF[opt.d];let goal=W/2;if(b&&b.dv<0)goal=b.u+Math.sin(b.v*.05)*D.err;const dd=goal-ou,mv=D.ai*dt;ou+=Math.abs(dd)<mv?dd:Math.sign(dd)*mv}
 else ou+=(guestU-ou)*Math.min(1,dt*25);
 ou=clampP(ou);
 if(!b)return;
 if(wait>0){wait-=dt;if(wait<=0)b.w=0;return}
 const pv=b.v;b.u+=b.du*dt;b.v+=b.dv*dt;
 if(b.u<R){b.u=R;b.du=Math.abs(b.du);beep(300,.03)}
 if(b.u>W-R){b.u=W-R;b.du=-Math.abs(b.du);beep(300,.03)}
 const pf=L-M-T,af=M+T;
 if(b.dv>0&&pv+R<=pf&&b.v+R>=pf&&Math.abs(b.u-pu)<=PL/2+R){b.v=pf-R;hit(pu,-1)}
 if(b.dv<0&&pv-R>=af&&b.v-R<=af&&Math.abs(b.u-ou)<=PL/2+R){b.v=af+R;hit(ou,1)}
 if(b.v>L+R*2)point(false);else if(b.v<-R*2)point(true);
}
function startPlay(){if(mode==='host'&&!(conn&&conn.open))return;reset();phase='play';show(null);beep(660)}
function togglePause(){
 if(phase==='play'){phase='pause';msgPanel('Paused',`You ${sMe} – ${sOp} ${mode==='cpu'?'CPU':'Opponent'}`,'Resume',togglePause)}
 else if(phase==='pause'){phase='play';show(null)}
 bar();
}

/* ---------- online (PeerJS: direct phone-to-phone connection) ---------- */
function gen(){const a='abcdefghjkmnpqrstuvwxyz23456789';let s='';const r=new Uint32Array(CODE_LEN);crypto.getRandomValues(r);for(const n of r)s+=a[n%a.length];return s}
function joinLink(c){return location.origin+location.pathname+'?join='+c}
function urlCode(){const q=new URLSearchParams(location.search).get('join');const h=/^#join-([a-z0-9]{6})$/i.exec(location.hash||'');const c=(q||(h&&h[1])||'').toLowerCase();return /^[a-z0-9]{6}$/.test(c)?c:null}
function netOK(){if(typeof Peer==='undefined'||typeof qrcode==='undefined'){msgPanel('Online play unavailable','The connection library did not load. Check your internet connection and reload.',null);return false}return true}
function leaveNet(){clearTimeout(joinTimer);try{conn&&conn.close()}catch(e){}try{peer&&peer.destroy()}catch(e){}conn=null;peer=null}
function toMenu(){leaveNet();mode='menu';phase='idle';b=null;sMe=sOp=0;ou=ouT=W/2;if(urlCode())history.replaceState(null,'',location.pathname);$('jErr').textContent='';show('pMenu')}
function qr(link){const el=$('qr');el.textContent='';try{const q=qrcode(0,'M');q.addData(link);q.make();const img=new Image();img.alt='QR code to join this game';img.src=q.createDataURL(8,0);el.appendChild(img)}catch(e){el.style.lineHeight='1.4';el.style.color='#000';el.textContent='QR code unavailable: share the link below.'}}
function netErrMsg(e){return e&&e.type==='network'||e&&e.type==='server-error'?'Could not reach the connection server. Check your internet and try again.':'Something went wrong with the connection. Try again.'}

function createGame(tries=0){
 if(!netOK())return;
 leaveNet();mode='host';phase='lobby';b=null;sMe=sOp=0;
 const c=gen();code=c;
 $('hCode').textContent=c.toUpperCase();$('hLink').textContent=joinLink(c);$('bCopy').textContent='Copy link';
 qr(joinLink(c));hostLobby('Setting up…');show('pHost');
 const p=new Peer(PFX+c,{debug:0});peer=p;
 p.on('open',()=>{if(peer===p)hostLobby()});
 p.on('error',e=>{if(peer!==p)return;
  if(e.type==='unavailable-id'&&tries<3)createGame(tries+1);
  else if(!(conn&&conn.open))msgPanel("Couldn't create a game",netErrMsg(e),'Try again',()=>createGame());});
 p.on('disconnected',()=>{try{if(peer===p&&!p.destroyed)p.reconnect()}catch(e){}});
 p.on('connection',c2=>{
  if(c2.serialization!=='raw'){c2.on('open',()=>c2.close());return}
  if(conn&&conn.open){c2.on('open',()=>{sendMsg(c2,{t:'full'});setTimeout(()=>c2.close(),500)});return}
  conn=c2;
  c2.on('open',()=>{if(conn===c2)hostLobby()});
  c2.on('data',raw=>{if(conn!==c2||!rateOK(c2))return;const d=parseMsg(raw);if(d&&d.t==='u'){const u=Number(d.u);if(Number.isFinite(u))guestU=W-clampN(u,0,W)}});
  const gone=()=>{if(conn!==c2)return;conn=null;if(mode!=='host')return;if(phase!=='lobby'){phase='lobby';b=null;sMe=sOp=0}hostLobby('Your opponent left. Waiting for a player…');show('pHost')};
  c2.on('close',gone);c2.on('error',gone);
 });
}
function hostLobby(note){const on=!!(conn&&conn.open);$('hStat').textContent=note||(on?'Player joined! Press Start when ready.':'Waiting for a player…');$('bStart').disabled=!on}
function hostNet(t){
 if(!(conn&&conn.open)||t-lastSend<33)return;lastSend=t;
 sendMsg(conn,{t:'s',ph:phase,s:[sMe,sOp],pu:r1(pu),b:b?[r1(b.u),r1(b.v),r1(b.du),r1(b.dv),wait>0?1:0]:null})
}

function joinGame(c){
 c=String(c||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 if(!/^[a-z0-9]{6}$/.test(c)){$('jErr').textContent='Game codes are 6 letters or numbers.';return}
 if(!netOK())return;
 leaveNet();code=c;mode='guest';phase='idle';gPh=null;rx=null;b=null;sMe=sOp=0;gState='joining';
 msgPanel('Joining '+c.toUpperCase(),'Looking for the host…',null);
 const p=new Peer({debug:0});peer=p;
 const fail=(t,s)=>{if(peer!==p)return;gState='fail';leaveNet();msgPanel(t,s,'Try again',()=>joinGame(c))};
 joinTimer=setTimeout(()=>{if(gState==='joining')fail('No game found','Check the code, and make sure the host still has the game open.')},15000);
 p.on('error',e=>{if(e.type==='peer-unavailable')fail('No game found','Check the code, and make sure the host still has the game open.');else if(gState==='joining')fail("Couldn't join",netErrMsg(e))});
 p.on('open',()=>{
  const c2=p.connect(PFX+c,{serialization:'raw'});conn=c2;
  c2.on('open',()=>{clearTimeout(joinTimer);if(conn!==c2)return;gState='on';gPh=null;msgPanel('Connected!','Waiting for the host to start the game.',null)});
  c2.on('data',raw=>{if(conn===c2&&rateOK(c2))onHost(parseMsg(raw))});
  const gone=()=>{if(conn!==c2||mode!=='guest'||gState==='full')return;if(gState==='on'){gState='gone';b=null;msgPanel('Host left','This game has ended.',null)}};
  c2.on('close',gone);c2.on('error',gone);
 });
}
function guestPhaseUI(){
 if(gPh==='play'){show(null);beep(660)}
 else if(gPh==='pause')msgPanel('Paused','The host paused the game.',null);
 else if(gPh==='over')msgPanel(sMe>=WIN?'You win!':'Opponent wins',`Final score ${sMe} – ${sOp}. Waiting for the host to start a rematch.`,null);
 else msgPanel('Connected!','Waiting for the host to start the game.',null);
}
function onHost(P){
 if(!P||typeof P!=='object')return;
 if(P.t==='full'){gState='full';msgPanel('This game is full','Two players are already in this game.',null);return}
 if(P.t!=='s'||gState!=='on')return;
 rxT=performance.now();
 const s=Array.isArray(P.s)?P.s:[0,0],nm=clampN(Math.floor(Number(s[1]))||0,0,WIN),no=clampN(Math.floor(Number(s[0]))||0,0,WIN);
 if(gPh==='play'){if(nm>sMe)beep(880,.18);else if(no>sOp)beep(180,.18)}
 sMe=nm;sOp=no;
 const hp=Number(P.pu);if(Number.isFinite(hp))ouT=W-clampN(hp,0,W);
 const B=Array.isArray(P.b)?P.b.map(Number):null;
 if(B&&B.length===5&&B.every(Number.isFinite)){const nb={u:W-clampN(B[0],0,W),v:L-clampN(B[1],-50,L+50),du:-clampN(B[2],-2000,2000),dv:-clampN(B[3],-2000,2000),w:B[4]?1:0};if(rx&&!nb.w&&Math.sign(nb.dv)!==Math.sign(rx.dv))beep(480);rx=nb}else rx=null;
 const ph=['lobby','play','pause','over'].includes(P.ph)?P.ph:'lobby';if(ph!==gPh){gPh=ph;guestPhaseUI()}
}
function guestNet(t,dt){
 if(conn&&conn.open&&t-lastSend>33){lastSend=t;sendMsg(conn,{t:'u',u:r1(pu)})}
 if(gState!=='on')return;
 ou+=(clampP(ouT)-ou)*Math.min(1,dt*20);
 if(rx){const e=rx.w?0:Math.min(.12,(t-rxT)/1000);b={u:Math.min(Math.max(rx.u+rx.du*e,R),W-R),v:rx.v+rx.dv*e,w:rx.w}}else b=null;
}

/* ---------- loop & input ---------- */
function loop(t){
 const dt=Math.min(.033,(t-last)/1000||0);last=t;
 moveMe(dt);
 if(mode==='host')hostNet(t);
 if(mode==='guest')guestNet(t,dt);
 if((mode==='cpu'||mode==='host')&&phase==='play')step(dt);
 draw();requestAnimationFrame(loop);
}
$('bCpu').addEventListener('click',()=>{leaveNet();mode='cpu';ou=W/2;startPlay()});
$('bHost').addEventListener('click',()=>createGame());
$('bJoin').addEventListener('click',()=>joinGame($('jCode').value));
$('jCode').addEventListener('keydown',e=>{if(e.key==='Enter')joinGame($('jCode').value)});
$('bStart').addEventListener('click',startPlay);
$('bCancel').addEventListener('click',toMenu);
$('mMenu').addEventListener('click',toMenu);
$('menuB').addEventListener('click',toMenu);
$('pause').addEventListener('click',togglePause);
$('bCopy').addEventListener('click',()=>{const l=$('hLink').textContent;const no=()=>{$('bCopy').textContent='Select the link above to copy'};try{navigator.clipboard.writeText(l).then(()=>{$('bCopy').textContent='Copied!'},no)}catch(e){no()}});
function save(){try{localStorage.setItem('pong-opt',JSON.stringify(opt))}catch(e){}}
$('snd').addEventListener('click',()=>{opt.snd=!opt.snd;$('snd').textContent=opt.snd?'Sound on':'Sound off';save()});
const diffBs=[...document.querySelectorAll('#diff button')];
function setD(d){opt.d=d;diffBs.forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.d===d)));save()}
diffBs.forEach(x=>x.addEventListener('click',()=>setD(+x.dataset.d)));
function ptr(e){const r=cv.getBoundingClientRect(),s=r.width/(portrait?W:L);target=portrait?(e.clientX-r.left)/s:(e.clientY-r.top)/s}
cv.addEventListener('pointerdown',e=>{ptr(e);cv.setPointerCapture?.(e.pointerId)});
cv.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||e.buttons)ptr(e)});
cv.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')target=null});
cv.addEventListener('pointerleave',()=>{target=null});
const km={ArrowUp:'up',KeyW:'up',ArrowLeft:'up',KeyA:'up',ArrowDown:'down',KeyS:'down',ArrowRight:'down',KeyD:'down'};
addEventListener('keydown',e=>{if(e.target&&e.target.tagName==='INPUT')return;if(km[e.code]){keys[km[e.code]]=true;target=null;e.preventDefault()}if((e.code==='Space'||e.code==='KeyP')&&(mode==='cpu'||mode==='host')){e.preventDefault();togglePause()}});
addEventListener('keyup',e=>{if(km[e.code])keys[km[e.code]]=false});
addEventListener('beforeunload',leaveNet);

$('snd').textContent=opt.snd?'Sound on':'Sound off';setD(typeof opt.d==='number'?opt.d:1);
new ResizeObserver(size).observe(scr);size();show('pMenu');
const jc=urlCode();if(jc)joinGame(jc);
if(document.fonts)document.fonts.ready.then(draw);
requestAnimationFrame(loop);
}

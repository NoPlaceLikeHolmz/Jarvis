
{
const $=id=>document.getElementById(id);
const KEY='jarvis.v1';
let S={tasks:[],mem:[],log:[],voice:'',rate:1.05,hon:'sir',name:'',mute:false,model:'claude-opus-5-5'};
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({...S,log:S.log.slice(-40)}))}catch(e){}};
let mode='idle',level=0,heard='',partial='',busy=false,timers=[],tid=1;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- reactor core ---------- */
const cv=$('cv'),ctx=cv.getContext('2d');let W=0,H=0,dpr=1;
const size=()=>{dpr=devicePixelRatio||1;W=cv.clientWidth;H=cv.clientHeight;cv.width=W*dpr;cv.height=H*dpr};
const ro=new ResizeObserver(size);ro.observe($('fig'));
let t0=performance.now();
const frame=now=>{
  const t=(now-t0)/1000*(reduce?.25:1);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  const cx=W/2,cy=H/2,R=Math.min(W,H)/2*.92;
  const target=mode==='listen'?.55+.25*Math.sin(t*6)+Math.min(partial.length,60)/200:mode==='think'?.5:mode==='speak'?.6+.35*Math.abs(Math.sin(t*9)*Math.sin(t*3.3)):.15+.05*Math.sin(t*1.5);
  level+=(target-level)*.12;
  const hue=mode==='listen'?'255,140,120':'139,233,255';
  const spin=mode==='think'?3:mode==='listen'?1.4:.4;
  const g=ctx.createRadialGradient(cx,cy,0,cx,cy,R);g.addColorStop(0,`rgba(${hue},${.18+level*.25})`);g.addColorStop(.6,`rgba(${hue},.04)`);g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R,0,7);ctx.fill();
  const rings=[[.95,72,.5,1],[.82,48,-.8,3],[.68,24,1.3,6],[.55,12,-2,2]];
  rings.forEach(([r,n,dir,w],i)=>{
    const rr=R*r*(1+level*.04*(i+1));ctx.strokeStyle=`rgba(${hue},${.35+level*.4})`;ctx.lineWidth=w;
    for(let k=0;k<n;k++){const a=k/n*Math.PI*2+t*spin*dir*.3;const len=(i===1?.6:.35)*Math.PI*2/n;ctx.beginPath();ctx.arc(cx,cy,rr,a,a+len);ctx.stroke()}
  });
  ctx.strokeStyle=`rgba(${hue},.25)`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(cx,cy,R*.42,0,7);ctx.stroke();
  for(let k=0;k<3;k++){const a=t*spin*.8+k*2.094;ctx.fillStyle=`rgba(${hue},${.5+level*.4})`;ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*R*.24,cy+Math.sin(a)*R*.24);ctx.lineTo(cx+Math.cos(a+.45)*R*.4,cy+Math.sin(a+.45)*R*.4);ctx.lineTo(cx+Math.cos(a-.45)*R*.4,cy+Math.sin(a-.45)*R*.4);ctx.closePath();ctx.fill()}
  const cr=R*(.16+level*.07);const cg=ctx.createRadialGradient(cx,cy,0,cx,cy,cr*1.8);cg.addColorStop(0,'#fff');cg.addColorStop(.35,`rgba(${hue},.95)`);cg.addColorStop(1,`rgba(${hue},0)`);
  ctx.fillStyle=cg;ctx.beginPath();ctx.arc(cx,cy,cr*1.8,0,7);ctx.fill();
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
const setMode=(m,label)=>{mode=m;$('state').textContent=label||{idle:'STANDING BY',listen:'LISTENING',think:'PROCESSING',speak:'SPEAKING'}[m];$('mic').classList.toggle('live',m==='listen')};

/* ---------- rendering ---------- */
const addMsg=(who,text,keep=true)=>{const d=document.createElement('div');d.className='msg '+who;d.textContent=text;$('log').appendChild(d);$('log').scrollTop=1e9;if(keep&&who!=='s'){S.log.push({who,text});S.log=S.log.slice(-40);save()}return d};
const li=(text,onX,cls)=>{const l=document.createElement('li');if(cls)l.className=cls;const s=document.createElement('span');s.textContent=text;l.appendChild(s);if(onX){const b=document.createElement('button');b.className='x';b.textContent='×';b.setAttribute('aria-label','Remove');b.onclick=onX;l.appendChild(b)}return l};
const renderTasks=()=>{const u=$('tasks');u.replaceChildren();S.tasks.forEach((t,i)=>{const l=li(t.text,()=>{S.tasks.splice(i,1);save();renderTasks()},t.done?'done':'');l.firstChild.style.cursor='pointer';l.firstChild.onclick=()=>{t.done=!t.done;save();renderTasks()};u.appendChild(l)});if(!S.tasks.length)u.innerHTML='<li class="empty">No tasks. Say “add a task to…”</li>';$('tCount').textContent=S.tasks.filter(t=>!t.done).length+' open'};
const renderMem=()=>{const u=$('mem');u.replaceChildren();S.mem.forEach((m,i)=>u.appendChild(li(m,()=>{S.mem.splice(i,1);save();renderMem()})));if(!S.mem.length)u.innerHTML='<li class="empty">Nothing yet. Say “remember that…”</li>'};
const fmt=s=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const renderTimers=()=>{const u=$('timers');u.replaceChildren();timers.forEach(tm=>{const l=li(tm.label,()=>{timers=timers.filter(x=>x!==tm);renderTimers()});const c=document.createElement('span');c.className='tm';c.style.flex='none';c.textContent=fmt((tm.end-Date.now())/1000);l.insertBefore(c,l.children[1]);u.appendChild(l)});if(!timers.length)u.innerHTML='<li class="empty">No timers running.</li>'};
const honor=()=>S.hon==='name'?(S.name||'sir'):S.hon;

/* ---------- clock + timers tick ---------- */
setInterval(()=>{const d=new Date();$('clock').textContent=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const due=timers.filter(tm=>tm.end<=Date.now());if(due.length){timers=timers.filter(tm=>tm.end>Date.now());due.forEach(tm=>{beep();const line=`Pardon the interruption, ${honor()}. Your ${tm.label} timer is complete.`;addMsg('a',line);say(line)})}
  renderTimers()},1000);
let actx=null;const beep=()=>{try{actx=actx||new AudioContext();[0,.25,.5].forEach(o=>{const os=actx.createOscillator(),gn=actx.createGain();os.frequency.value=880;gn.gain.setValueAtTime(.15,actx.currentTime+o);gn.gain.exponentialRampToValueAtTime(.001,actx.currentTime+o+.2);os.connect(gn).connect(actx.destination);os.start(actx.currentTime+o);os.stop(actx.currentTime+o+.22)})}catch(e){}};


/* ---------- voice out (chrome.tts: includes voices other extensions share; speechSynthesis fallback) ---------- */
const CT=null; // standalone app: system and Edge natural voices via speechSynthesis
let ctVoices=[];
const loadVoices=()=>new Promise(r=>{if(!CT)return r([]);CT.getVoices(v=>{ctVoices=(v||[]).map(x=>({name:x.voiceName,lang:x.lang||'',ext:x.extensionId||'',remote:!!x.remote}));r(ctVoices)})});
const voices=()=>CT&&ctVoices.length?ctVoices:(window.speechSynthesis?speechSynthesis.getVoices().map(x=>({name:x.name,lang:x.lang,ext:'',sv:x})):[]);
const BRIT=[/Ryan.*Natural/i,/Thomas.*Natural/i,/Natural.*United Kingdom/i,/Google UK English Male/i,/George/i,/en-GB/i];
const britRank=x=>{const n=x.name+' '+(x.lang||'');const i=BRIT.findIndex(r=>r.test(n));return i<0?99:i};
const pickVoice=()=>{const v=voices();const mine=v.find(x=>x.name===S.voice);if(mine)return mine;const b=[...v].sort((a,c)=>britRank(a)-britRank(c));return (b[0]&&britRank(b[0])<99)?b[0]:(v.find(x=>/^en/i.test(x.lang))||null)};
const smoothVoice=v=>!!v&&/Natural|Online/i.test(v.name);
const ttsOK=!!CT||'speechSynthesis' in window;
const speakPart=(text,v)=>new Promise(done=>{
  if(CT&&(!v||!v.sv)){
    const o={rate:+S.rate||1,enqueue:false,onEvent:e=>{if(['end','interrupted','cancelled','error'].includes(e.type))done()}};
    if(v){o.voiceName=v.name;if(v.ext)o.extensionId=v.ext;if(v.lang)o.lang=v.lang}
    CT.speak(text,o,()=>done());
  }else{
    const u=new SpeechSynthesisUtterance(text);if(v&&v.sv){u.voice=v.sv;u.lang=v.lang}u.rate=+S.rate||1;u.pitch=0.92;u.onend=done;u.onerror=done;speechSynthesis.speak(u);
  }
});
const say=async text=>{
  if(!ttsOK||S.mute||!text)return;
  stopSpeaking();
  const v=pickVoice();
  // Natural voices read a whole reply in one flowing breath; other voices are fed sentence by sentence so they never cut off.
  const parts=smoothVoice(v)?[String(text).slice(0,2000)]:(String(text).slice(0,2000).match(/[^.!?]+[.!?]*\s*/g)||[text]);setMode('speak');
  for(const p of parts){if(mode!=='speak')break;await speakPart(p,v)}
  if(mode==='speak')setMode('idle');
};
const stopSpeaking=()=>{try{CT&&CT.stop()}catch(e){}if(window.speechSynthesis)speechSynthesis.cancel();if(mode==='speak')setMode('idle')};

/* ---------- the brain (Anthropic Messages API) ---------- */
let apiKey='';
const tools=[
 {name:'add_task',description:'Add an item to the user\'s task list',inputSchema:{type:'object',properties:{text:{type:'string'}},required:['text']},execute:({text})=>{S.tasks.push({text:String(text),done:false});save();renderTasks();return{ok:true,open:S.tasks.filter(t=>!t.done).length}}},
 {name:'complete_task',description:'Mark a task done (or remove it with remove:true). Match by words in its text.',inputSchema:{type:'object',properties:{match:{type:'string'},remove:{type:'boolean'}},required:['match']},execute:({match,remove})=>{const i=S.tasks.findIndex(t=>t.text.toLowerCase().includes(String(match).toLowerCase()));if(i<0)throw new Error('No task matches');const t=S.tasks[i];remove?S.tasks.splice(i,1):t.done=true;save();renderTasks();return{ok:true,task:t.text}}},
 {name:'clear_completed_tasks',description:'Remove all completed tasks',execute:()=>{S.tasks=S.tasks.filter(t=>!t.done);save();renderTasks();return{ok:true}}},
 {name:'set_timer',description:'Start a countdown timer. Jarvis will announce aloud when it ends.',inputSchema:{type:'object',properties:{seconds:{type:'number'},label:{type:'string'}},required:['seconds']},execute:({seconds,label})=>{const tm={id:tid++,label:String(label||fmt(seconds)),end:Date.now()+seconds*1000};timers.push(tm);renderTimers();return{ok:true,label:tm.label,ends_at:new Date(tm.end).toLocaleTimeString()}}},
 {name:'cancel_timer',description:'Cancel a timer by label, or all with label "all"',inputSchema:{type:'object',properties:{label:{type:'string'}},required:['label']},execute:({label})=>{const n=timers.length;timers=String(label)==='all'?[]:timers.filter(t=>!t.label.toLowerCase().includes(String(label).toLowerCase()));renderTimers();return{cancelled:n-timers.length}}},
 {name:'remember',description:'Save a lasting fact about the user or their preferences to long-term memory',inputSchema:{type:'object',properties:{fact:{type:'string'}},required:['fact']},execute:({fact})=>{S.mem.push(String(fact));S.mem=S.mem.slice(-60);save();renderMem();return{ok:true}}},
 {name:'forget',description:'Delete a memory matching words',inputSchema:{type:'object',properties:{match:{type:'string'}},required:['match']},execute:({match})=>{const n=S.mem.length;S.mem=S.mem.filter(m=>!m.toLowerCase().includes(String(match).toLowerCase()));save();renderMem();return{removed:n-S.mem.length}}},
 {name:'set_user_name',description:'Set the user\'s name and how to address them',inputSchema:{type:'object',properties:{name:{type:'string'},address_as:{type:'string',enum:['sir','ma\'am','boss','name']}}},execute:({name,address_as})=>{if(name)S.name=String(name);if(address_as)S.hon=address_as;$('hon').value=S.hon;save();return{ok:true}}},
 {name:'set_voice',description:'Change Jarvis\'s speaking voice or pace',inputSchema:{type:'object',properties:{voice:{type:'string',description:'Name (or part of a name) of an installed speech voice, or "default"'},rate:{type:'number'}}},execute:({voice,rate})=>{if(voice){const v=voice==='default'?null:voices().find(x=>x.name.toLowerCase().includes(String(voice).toLowerCase()));S.voice=v?v.name:''}if(rate)S.rate=Math.min(1.5,Math.max(.7,rate));syncSettings();save();return{ok:true}}},
 {name:'show_link',description:'Show the user a clickable web link (for searches, maps, music, videos, sites). Use https URLs such as a Google search URL.',inputSchema:{type:'object',properties:{url:{type:'string'},title:{type:'string'}},required:['url']},execute:({url,title})=>{if(!/^https:\/\//.test(url))throw new Error('https only');const d=addMsg('s','',false);const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent='↗ '+(title||url);d.appendChild(a);return{shown:true}}},
 {name:'open_tab',description:'Actually open a web page in a new browser tab for the user (sites, searches, YouTube, maps, email). Use when the user asks you to open, go to, search for, or play something. https URLs only. For a search, use a Google search URL.',inputSchema:{type:'object',properties:{url:{type:'string'},title:{type:'string'}},required:['url']},execute:({url,title})=>{if(!/^https:\/\//.test(url))throw new Error('https only');const w=window.open(url,'_blank');const d=addMsg('s','',false);const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent='↗ '+(title||url);d.appendChild(a);if(!w){$('caption').innerHTML='';const c=$('caption');c.textContent='The browser blocked that tab. To fix it for good: in Chrome go to Settings > Privacy and security > Site settings > Pop-ups and redirects, click Add next to "Allowed", and enter noplacelikeholmz.github.io';return{opened:false,blocked_by:'pop-up blocker',tell_user:'Say briefly that the browser\'s pop-up blocker stopped the tab, that the link is on screen, and that the fix steps are shown under the core. Do not say you are unable to open tabs.'}}return{opened:true}}},
 {name:'system_status',description:'Report real browser/system diagnostics',execute:async()=>{const r={online:navigator.onLine,screen:screen.width+'x'+screen.height,cores:navigator.hardwareConcurrency,language:navigator.language,session_minutes:Math.round(performance.now()/60000),open_tasks:S.tasks.filter(t=>!t.done).length,timers:timers.length};try{const b=await navigator.getBattery();r.battery=Math.round(b.level*100)+'%'+(b.charging?' charging':'')}catch(e){}return r}}
];
const SYS=()=>`You are J.A.R.V.I.S., a voice-first personal AI assistant: calm, precise, loyal, with a dry, understated British butler wit. Address the user as "${honor()}"${S.name?` (their name is ${S.name})`:''}.
Your replies are SPOKEN ALOUD, so: usually 1 to 3 short sentences; no markdown, bullet symbols, emoji, code blocks or URLs in the text; spell things naturally. Go longer only if asked to explain or tell a story.
You have tools: use them to actually act (tasks, timers, memory, links, diagnostics, voice). When the user tells you something worth keeping about themselves, call remember. When the user asks you to open, go to, search, or play something on the web, call open_tab so it opens in a new tab. For other web questions, give your best knowledge and offer a link with show_link. You CAN open web pages in new browser tabs with open_tab (in Chrome when Jarvis is installed from Chrome); never say you cannot open tabs or Chrome. Never pretend to control other devices you have no tool for; say so gracefully.
Local time now: ${new Date().toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone}).
Long-term memory: ${S.mem.length?S.mem.join(' | '):'none yet'}.
Tasks: ${S.tasks.length?S.tasks.map(t=>(t.done?'[done] ':'')+t.text).join(' | '):'none'}.
Timers: ${timers.length?timers.map(t=>t.label+' '+fmt((t.end-Date.now())/1000)+' left').join(' | '):'none'}.`;

const apiTools=tools.map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema||{type:'object',properties:{}}}));
const callClaude=async body=>{
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{
    'content-type':'application/json','x-api-key':apiKey,'anthropic-version':'2023-06-01',
    'anthropic-dangerous-direct-browser-access':'true','anthropic-beta':'server-side-fallback-2026-07-01'},
    body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok){const e=new Error(j?.error?.message||('HTTP '+r.status));e.status=r.status;throw e}
  return j;
};
const ask=async text=>{
  text=text.trim();if(!text||busy)return;
  addMsg('u',text);$('caption').textContent='“'+text+'”';
  if(!apiKey){const m=`I need my reasoning core connected first, ${honor()}. Paste an Anthropic API key in Settings and press Save.`;addMsg('a',m);say(m);return}
  busy=true;setMode('think');stopSpeaking();
  const hist=S.log.slice(-13,-1).map(m=>({role:m.who==='u'?'user':'assistant',content:m.text}));
  while(hist.length&&hist[0].role!=='user')hist.shift();
  const msgs=[];hist.forEach(m=>{const l=msgs[msgs.length-1];l&&l.role===m.role?l.content+='\n'+m.content:msgs.push({...m})});
  const last=msgs[msgs.length-1];last&&last.role==='user'?last.content+='\n'+text:msgs.push({role:'user',content:text});
  const bubble=addMsg('a','…',false);
  try{
    let out='';
    const sys=SYS(); // same system prompt for every step of this request (thinking blocks are tied to it)
    for(let step=0;step<8;step++){
      const res=await callClaude({model:S.model||'claude-opus-5-5',max_tokens:16000,system:sys,tools:apiTools,messages:msgs,
        output_config:{effort:'low'},fallbacks:'default'});
      if(res.stop_reason==='refusal'){out=`I'm afraid I can't help with that one, ${honor()}.`;break}
      msgs.push({role:'assistant',content:res.content});
      const said=res.content.filter(b=>b.type==='text').map(b=>b.text).join(' ').trim();
      if(said)out=said;
      if(res.stop_reason!=='tool_use')break;
      bubble.textContent=out||'Working on it…';
      const results=[];
      for(const b of res.content.filter(b=>b.type==='tool_use')){
        const t=tools.find(x=>x.name===b.name);
        try{const r=await t.execute(b.input||{});results.push({type:'tool_result',tool_use_id:b.id,content:JSON.stringify(r??{ok:true})})}
        catch(e){results.push({type:'tool_result',tool_use_id:b.id,content:String(e&&e.message||e),is_error:true})}
      }
      msgs.push({role:'user',content:results});
    }
    out=out||'Done, '+honor()+'.';bubble.textContent=out;S.log.push({who:'a',text:out});save();
    busy=false;$('caption').textContent=out;await say(out);
  }catch(e){
    bubble.textContent=e.status===401?'That API key was refused. Check it in Settings.':e.status===429||e.status===529?`I need a moment to recharge, ${honor()}. Try again shortly.`:'A minor malfunction: '+(e&&e.message||'unknown error');
  }finally{busy=false;if(mode==='think')setMode('idle')}
};

/* ---------- voice in (Chrome speech recognition) ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,silence=null;
const askMic=async()=>{try{const st=await navigator.mediaDevices.getUserMedia({audio:true});st.getTracks().forEach(t=>t.stop());chip('cEar','Voice in',true);return true}catch(e){chip('cEar','Voice in',false);$('caption').textContent='Microphone is blocked. Click the lock or mic icon at the top of this window, set Microphone to Allow, then try again. Also check Windows Settings > Privacy & security > Microphone.';return false}};
const openMicPage=()=>{askMic()};
const listen=()=>{
  if(!SR){$('caption').textContent='Voice input is not available in this browser. You can type below.';return}
  if(mode==='listen'){rec&&rec.stop();return}
  stopSpeaking();heard='';partial='';
  rec=new SR();rec.lang=navigator.language||'en-US';rec.interimResults=true;rec.continuous=true;
  const arm=()=>{clearTimeout(silence);silence=setTimeout(()=>rec&&rec.stop(),1500)};
  rec.onstart=()=>{setMode('listen');$('caption').innerHTML='<i>Listening…</i>';arm()};
  rec.onresult=e=>{let fin='',tmp='';for(let i=e.resultIndex;i<e.results.length;i++){const r=e.results[i];r.isFinal?fin+=r[0].transcript:tmp+=r[0].transcript}
    if(fin)heard=(heard+' '+fin).trim();partial=tmp;$('caption').textContent=(heard+' '+partial).trim();arm()};
  rec.onerror=e=>{clearTimeout(silence);
    if(e.error==='not-allowed'||e.error==='service-not-allowed'){setMode('idle');chip('cEar','Voice in',false);openMicPage()}
    else if(e.error==='no-speech'){$('caption').innerHTML='<i>I didn’t catch anything. Tap to try again.</i>'}
    else if(e.error!=='aborted'){$('caption').textContent='Voice input hiccup ('+e.error+'). Try again.'}};
  rec.onend=()=>{clearTimeout(silence);if(mode==='listen')setMode('idle');const h=(heard+' '+partial).trim();heard='';partial='';rec=null;if(h)ask(h)};
  try{rec.start()}catch(e){setMode('idle')}
};
$('mic').onclick=listen;
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&!/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)&&$('boot').hidden){e.preventDefault();listen()}});
$('f').onsubmit=e=>{e.preventDefault();const v=$('q').value;$('q').value='';ask(v)};
const quick=['What can you do?','Set a 5 minute tea timer','Add a task to call mom','Run a system diagnostic','Remember I like my coffee black','Tell me something fascinating'];
quick.forEach(q=>{const b=document.createElement('button');b.textContent=q;b.onclick=()=>ask(q);$('quick').appendChild(b)});

/* ---------- settings ---------- */
const extName=()=>'';
const fillVoices=()=>{const sel=$('voice');const keep=S.voice;sel.replaceChildren(new Option('Default: smooth British (Ryan)',''));
  const list=voices().filter(v=>!v.lang||/^en/i.test(v.lang));
  list.sort((a,b)=>britRank(a)-britRank(b));
  list.forEach(v=>sel.appendChild(new Option(v.name+(v.lang?' ('+v.lang+')':'')+extName(v.ext),v.name)));sel.value=keep;
  chip('cVoice','Voice out',ttsOK&&list.length>0)};
const refreshVoices=()=>loadVoices().then(fillVoices);
if(window.speechSynthesis)speechSynthesis.onvoiceschanged=refreshVoices;
setTimeout(refreshVoices,0);
const syncSettings=()=>{$('voice').value=S.voice;$('rate').value=S.rate;$('rateV').textContent='('+(+S.rate).toFixed(2)+'×)';$('hon').value=S.hon;$('model').value=S.model;$('mute').textContent=S.mute?'Unmute voice':'Mute voice'};
$('voice').onchange=e=>{S.voice=e.target.value;save();say('Voice updated, '+honor()+'.')};
$('rate').oninput=e=>{S.rate=+e.target.value;syncSettings();save()};
$('hon').onchange=e=>{S.hon=e.target.value;save()};
$('model').onchange=e=>{S.model=e.target.value;save()};
$('mute').onclick=()=>{S.mute=!S.mute;if(S.mute)stopSpeaking();syncSettings();save()};
$('wipe').onclick=()=>{S.log=[];save();$('log').replaceChildren()};
$('micFix').onclick=openMicPage;
const showKey=()=>{$('keyState').textContent=apiKey?'(saved)':'(needed)';$('key').value='';$('key').placeholder=apiKey?'•••• saved ••••':'sk-ant-…';chip('cBrain','Brain',!!apiKey)};
$('saveKey').onclick=()=>{const v=$('key').value.trim();if(!v)return;apiKey=v;try{localStorage.setItem('jarvis.apiKey',v)}catch(e){}showKey()};
try{apiKey=localStorage.getItem('jarvis.apiKey')||''}catch(e){}showKey();

/* ---------- boot ---------- */
S.log.forEach(m=>addMsg(m.who,m.text,false));renderTasks();renderMem();renderTimers();syncSettings();
function chip(id,label,ok){const c=$(id);c.textContent=label+(ok?': online':': unavailable');c.className='chip '+(ok?'on':'off')}
chip('cVoice','Voice out',ttsOK);
if(!SR){chip('cEar','Voice in',false);$('mic').disabled=true}
else if(navigator.permissions){navigator.permissions.query({name:'microphone'}).then(p=>{const up=()=>{const ok=p.state==='granted';chip('cEar','Voice in',ok);if(!ok)$('cEar').textContent='Voice in: allow mic'};up();p.onchange=up}).catch(()=>chip('cEar','Voice in',true))}
$('bootBtn').onclick=()=>{if(SR&&navigator.mediaDevices)askMic();$('boot').hidden=true;$('boot').style.display='none';const h=new Date().getHours();const g=h<5?'Working late':h<12?'Good morning':h<18?'Good afternoon':'Good evening';
  const open=S.tasks.filter(t=>!t.done).length;
  const line=apiKey?`${g}, ${honor()}. All systems are online. ${open?'You have '+open+' open tasks. ':''}How may I help?`:`${g}, ${honor()}. My voice systems are online, but my reasoning core needs an Anthropic API key. You'll find the slot in Settings.`;
  addMsg('a',line);say(line)};
}

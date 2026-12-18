(function () {
'use strict';
const $=id=>document.getElementById(id);
let lang=FE.read('language',(navigator.language||'cs').startsWith('cs')?'cs':'en');
if(lang!=='cs'&&lang!=='en')lang='cs';
const tr=(cs,en)=>lang==='cs'?cs:en;
let webMode=FE.read('webMode','browser')==='app'?'app':'browser';
const labels=()=>({home:tr('Domů','Home'),library:tr('Moje podcasty','My podcasts'),search:tr('Hledat','Search'),account:tr('Účet','Account')});
const views=[{type:'home'}];
let token=0,playing=null,hls=null,playToken=0,lastSaved=0,hideTimer=0,pendingStart=0,started=false;
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function button(parent,label,click,key){const n=node('button',label);if(key)n.dataset.key=key;n.onclick=click;parent.appendChild(n);return n;}
function show(n,yes){n.hidden=!yes;}
function status(txt){$('status').textContent=txt||'';}
function time(s){if(!Number.isFinite(s))return '–';s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor(s/60)%60,n=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+n:m+':'+n;}
function picture(url,cls){
  if(!FE.secure(url))return null;
  const n=node('img','',cls);n.loading='lazy';n.decoding='async';n.alt='';n.referrerPolicy='no-referrer';
  n.onerror=()=>{n.hidden=true;};n.src=url;return n;
}
function signIn(mode){
  webMode=mode;
  FE.save('webMode',mode);
  web(FE.base+'/prihlaseni');
}
function web(url){
  const href=FE.official(url);if(!href)return;
  if(webMode==='browser')externalWeb(href);
  else window.location.assign(href);
}
function externalWeb(url){
  const href=FE.official(url);if(!href)return;
  try {
    if(window.tizen && tizen.application){
      const control=new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/view',href);
      tizen.application.launchAppControl(control,null,()=>{},()=>status(tr('Prohlížeč se nepodařilo otevřít.','Could not open the TV browser.')));
    }else window.open(href,'_blank','noopener,noreferrer');
  }catch(_){status(tr('Prohlížeč se nepodařilo otevřít.','Could not open the TV browser.'));}
}
function current(){return views[views.length-1];}
function remember(){current().focus=document.activeElement.dataset.key;current().scroll=window.scrollY;}
function go(view,top){remember();if(top)views.splice(0,views.length);views.push(view);render();}
function back(){
  if(playing){closePlayer();return true;}
  if(views.length>1){views.pop();render();return true;}
  if(current().type!=='home'){go({type:'home'},true);return true;}
  return false;
}
function restore(view){
  const wanted=view.focus && Array.from(document.querySelectorAll('[data-key]')).find(e=>e.dataset.key===view.focus && e.offsetWidth);
  const target=wanted||$('actions').querySelector('button')||$('content').querySelector('input,button')||$('nav').querySelector('button');
  if(target)target.focus();window.scrollTo(0,view.scroll||0);
}
function seriesCard(grid,feed){card(grid,feed.id,feed.title,feed.id.startsWith('user-')?tr('Osobní RSS','Private RSS'):tr('Veřejný podcast','Public podcast'),feed.art,()=>go({type:'series',feed,page:0}));}
function card(grid,key,title,subtitle,art,action,pos){
  const b=button(grid,'',action,key);b.className='card';const cover=node('span','','cover');
  const img=picture(art);if(img)cover.appendChild(img);else cover.appendChild(node('span','▶'));
  if(pos && pos.length){const bar=node('span','','bar');bar.style.width=Math.min(100,100*pos.seconds/pos.length)+'%';cover.appendChild(bar);}
  b.appendChild(cover);const text=node('span','','cardText');text.appendChild(node('strong',title||tr('Epizoda','Episode')));text.appendChild(node('small',subtitle));b.appendChild(text);
}
function grid(title,series){if(title)$('content').appendChild(node('h2',title));const g=node('div','',series?'grid series':'grid');$('content').appendChild(g);return g;}
function episodeCard(g,p){
  const pos=FE.position(p),meta=[p.series||'',p.kind==='video'?'Video':p.kind==='post'?tr('Příspěvek','Post'):'Audio',p.duration?time(p.duration):'',pos?tr('od ','from ')+time(pos.seconds):''].filter(Boolean).join(' · ');
  card(g,p.feed+'/'+p.id,p.title,meta,p.art,()=>p.feed==='official'?openOfficial(p):go({type:'detail',post:p}),pos);
}
async function openOfficial(post) {
  const gen=token;status(tr('Načítám příspěvek…','Loading post…'));
  try { const data=await FE.detail(post);if(gen===token)go({type:'detail',post:data}); }
  catch (_) {if(gen===token)go({type:'detail',post});}
}
function nav(view){
  $('nav').textContent='';
  Object.entries(labels()).forEach(([k,label])=>{
    const b=button($('nav'),label,()=>go({type:k},true),'nav-'+k);
    if(view.type===k)b.setAttribute('aria-current','page');
  });
  button($('nav'),lang==='cs'?'English':'Čeština',()=>{remember();lang=lang==='cs'?'en':'cs';FE.save('language',lang);render();},'lang');
}
async function render(){
  const view=current(), version=++token;
  document.documentElement.lang=lang;
  nav(view);$('heading').textContent=labels()[view.type]||'';$('actions').textContent='';$('content').textContent='';$('lead').textContent='';$('lead').hidden=true;status('');
  if(views.length>1)button($('actions'),tr('← Zpět','← Back'),back,'back');
  let waiting=false;
  try{
    if(view.type==='home'){
      $('heading').textContent=tr('Co si dnes pustíš?','What will you play today?');
      const resumed=Object.values(FE.history()).sort((a,b)=>b.at-a.at).filter(item=>item.feed==='featured-video'||item.feed==='official'||FE.all().some(f=>f.id===item.feed)).slice(0,4);
      if(resumed.length){
        const g=grid(tr('Pokračovat','Continue playing'));
        resumed.forEach(item=>{const f=FE.all().find(x=>x.id===item.feed),clip=FE_CLIPS.find(x=>x.id===item.id);
          card(g,'recent-'+item.feed+'/'+item.id,item.title,time(item.seconds)+' / '+time(item.length),f?f.art:clip&&clip.art,async()=>{
            const gen=token;status(tr('Načítám…','Loading…'));
            try{const p=clip || (item.feed==='official'?await FE.detail({feed:'official',id:item.id,accessible:true}):(await FE.load(f)).entries.find(e=>e.id===item.id));if(gen!==token)return;if(!p)throw Error();go({type:'detail',post:p});}
            catch(_){if(gen===token)status(tr('Tato epizoda už v kanálu není dostupná.','This episode is no longer available in the feed.'));}
          },item);});
      }
      const g=grid(tr('Podcasty tvůrců na Forendors','Podcasts by Forendors creators'),true);FE_CATALOG.forEach(f=>seriesCard(g,f));
      const videos=grid(tr('Veřejné video ukázky','Public video previews'));FE_CLIPS.forEach(c=>episodeCard(videos,c));
    }else if(view.type==='library'){
      button($('actions'),tr('Přidat RSS','Add RSS'),()=>go({type:'add'}),'add');
      const list=FE.locals(), g=grid('');
      if(!list.length)$('content').appendChild(node('p',tr('Na profilu předplaceného tvůrce zkopíruj svůj RSS odkaz a přidej ho sem.','Copy your RSS link from a creator’s Forendors profile and add it here.')));
      list.forEach(f=>seriesCard(g,f));
    }else if(view.type==='series'){
      $('heading').textContent=view.feed.title;
      if(view.feed.web)button($('actions'),tr('Profil a předplatné ↗','Profile and subscriptions ↗'),()=>web(view.feed.web),'profile');
      if(view.feed.id.startsWith('user-'))button($('actions'),tr('Odebrat z této TV','Remove from this TV'),()=>go({type:'remove',feed:view.feed}),'delete');
      waiting=true;status(tr('Načítám epizody…','Loading episodes…'));restore(view);
      const data=await FE.load(view.feed);if(version!==token)return;status('');
      $('heading').textContent=data.title;renderPage(data.entries,view,version);
    }else if(view.type==='add'){
      $('heading').textContent=tr('Přidat podcast přes RSS','Add a podcast by RSS');
      $('content').appendChild(node('p',tr('Na webu Forendors otevři profil tvůrce a zkopíruj odkaz pod ikonou RSS feed. Odkaz se uloží na této televizi.','On the creator’s Forendors profile, copy the link under RSS feed. The link will be saved on this TV.')));
      const input=form(tr('Soukromý RSS odkaz (https://…)','Private RSS link (https://…)'),tr('Přidat','Add'),'password',async(raw,b)=>{
        b.disabled=true;status(tr('Ověřuji podcast…','Checking the feed…'));
        try{const f=await FE.add(raw);input.value='';if(version===token)go({type:'series',feed:f,page:0});}
        catch(e){if(version!==token)return;const msg={
          https:tr('Zadej úplnou adresu HTTPS.','Enter the full HTTPS address.'),exists:tr('Tento podcast už v knihovně je.','This podcast is already in your library.'),
          limit:tr('Knihovna může obsahovat až 16 vlastních kanálů.','Your library can hold up to 16 personal feeds.'),empty:tr('V RSS nejsou přehratelné epizody.','The RSS contains no playable episodes.'),
          save:tr('Televize nemohla uložit kanál.','The TV could not save the feed.')};status(msg[e.message]||tr('RSS se nepodařilo načíst. Ověř celý odkaz a platnost odběru.','Could not load the RSS. Check the full link and your subscription.'));}
        finally{b.disabled=false;}
      });input.focus();view.focus='input';
    }else if(view.type==='remove'){
      $('heading').textContent=tr('Odebrat podcast?','Remove podcast?');$('content').appendChild(node('p',view.feed.title));
      button($('actions'),tr('Odebrat kanál a uložené pozice','Remove feed and its saved positions'),()=>{FE.remove(view.feed);go({type:'library'},true);},'confirm');
    }else if(view.type==='publicProfile'){
      $('heading').textContent=view.info.title;
      button($('actions'),tr('Profil a předplatné ↗','Profile and subscriptions ↗'),()=>web(view.info.web),'profile');
      const local=FE.all().find(f=>f.web===view.info.web);
      if(local)button($('actions'),tr('Epizody v RSS','Episodes in RSS'),()=>go({type:'series',feed:local,page:0}),'rss');
      status(tr('Načítám příspěvky…','Loading posts…'));restore(view);
      const posts=await FE.profile(view.info.id);if(version!==token)return;status('');renderPage(posts,view,version);
    }else if(view.type==='search'){
      button($('actions'),tr('Celý katalog Forendors ↗','Full Forendors catalogue ↗'),()=>web(FE.base+'/hledat'),'catalog');
      const input=form(tr('Tvůrce, pořad nebo epizoda','Creator, show or episode'),tr('Hledat','Search'),'search',query=>{current().q=query.trim();current().page=0;current().focus='input';render();});
      input.value=view.q||'';
      const modes=node('div','','controls');$('content').appendChild(modes);
      [['post',tr('Příspěvky Forendors','Forendors posts')],['user',tr('Tvůrci Forendors','Forendors creators')],['rss',tr('Epizody v RSS','RSS episodes')]].forEach(([key,label])=>{
        const b=button(modes,label,()=>{view.mode=key;view.page=0;view.focus=key;render();},key);if((view.mode||'post')===key)b.setAttribute('aria-current','page');
      });
      if(view.q && view.mode!=='rss'){
        waiting=true;status(tr('Hledám na Forendors…','Searching Forendors…'));restore(view);
        const mode=view.mode||'post';const page=view.page||0;
        const result=await FE.officialSearch(view.q,mode,page+1);if(version!==token)return;status('');
        const g=grid('');
        result.items.forEach(item=>{if(mode==='post')episodeCard(g,item);else card(g,item.id,item.title,'@'+item.id,item.art,()=>go({type:'publicProfile',info:item}));});
        if(!result.items.length)$('content').appendChild(node('p',tr('Žádné výsledky.','No results.')));
        const pagination=node('div','','controls');$('content').appendChild(pagination);
        function switchPage(delta){view.page=page+delta;view.focus=undefined;view.scroll=0;render().then(()=>{const first=$('content').querySelector('.card');if(current()===view&&first)first.focus();});}
        if(page>0)button(pagination,tr('← Předchozí','← Previous'),()=>switchPage(-1),'prev');
        if(result.more)button(pagination,tr('Další výsledky →','More results →'),()=>switchPage(1),'next');
      }else if(view.q){
        waiting=true;status(tr('Prohledávám podcasty…','Searching podcasts…'));restore(view);
        const query=view.q.toLocaleLowerCase(),feeds=FE.all(), list=[], failed=[];
        for(let i=0;i<feeds.length;i+=3){
          if(version!==token)return;
          await Promise.all(feeds.slice(i,i+3).map(async f=>{try{const data=await FE.load(f);list.push(...data.entries.filter(p=>(p.title+' '+data.title).toLocaleLowerCase().includes(query)));}catch(_){failed.push(f);}}));
        }
        if(version!==token)return;
        list.push(...FE_CLIPS.filter(p=>p.title.toLocaleLowerCase().includes(query)));
        list.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));renderPage(list,view,version);
        status(failed.length?tr('Některé kanály se nepodařilo načíst.','Some feeds could not be loaded.'):'');
      }else{$('content').appendChild(node('p',tr('Vyber příspěvky, tvůrce nebo epizody v podcastech na této TV.','Choose posts, creators, or episodes from podcasts on this TV.')));view.focus='input';}
    }else if(view.type==='account'){
      $('content').appendChild(node('p',tr('S dálkovým ovladačem zvol Samsung Internet. Šipkami přesuň kurzor na svou volbu cookies a potvrď středním tlačítkem. Pokud šipky přeskakují mezi odkazy, hledej v nabídce prohlížeče režim ukazatele.','With the remote, choose Samsung Internet. Move the pointer to your cookie choice with the arrows and press the centre button. If the arrows jump between links, look for pointer browsing in the browser menu.')));
      $('content').appendChild(node('p',tr('Zvoleným způsobem se budou otevírat i profily a předplacené příspěvky. K přehrávači se vrátíš přes Apps → Forendors TV. Pro poslech přes RSS přidej odkaz svého tvůrce.','Profiles and subscriber posts will open the same way. To return to the player, open Apps → Forendors TV. For RSS playback, add your creator’s feed link.')));
      button($('actions'),tr('Samsung Internet · ovladač ↗','Samsung Internet · remote ↗'),()=>signIn('browser'),'browser-login');
      button($('actions'),tr('Přihlášení v aplikaci · myš nebo klávesnice','In-app sign-in · mouse or keyboard'),()=>signIn('app'),'login');
      button($('actions'),tr('Přidat RSS','Add RSS'),()=>go({type:'add'}),'add');
      button($('actions'),tr('Nápověda Forendors ↗','Forendors help ↗'),()=>web(FE.base+'/faq'),'help');
    }else if(view.type==='detail'){
      const post=view.post, pos=FE.position(post);$('heading').textContent=post.title;
      const body=node('div','','detail'),visual=node('div'),image=picture(post.art,'poster');if(image)visual.appendChild(image);body.appendChild(visual);
      const side=node('div');side.appendChild(node('div',[post.series,post.kind==='video'?'Video':'Audio',post.duration?time(post.duration):''].filter(Boolean).join(' · '),'badge'));
      const desc=node('p',post.description||tr('Popis není k dispozici.','No description available.'),'desc');desc.tabIndex=0;desc.dataset.key='description';side.appendChild(desc);
      const controls=node('div','','controls');const playable=!!post.clip || (post.variants && post.variants.length);if(playable)button(controls,pos?tr('Pokračovat od ','Resume at ')+time(pos.seconds):tr('Přehrát','Play'),()=>startPlayer(post,pos?pos.seconds:0),'play');
      if(pos && playable)button(controls,tr('Od začátku','From the start'),()=>startPlayer(post,0),'restart');
      if(post.web)button(controls,tr('Otevřít na Forendors ↗','Open on Forendors ↗'),()=>web(post.web),'web');
      if(!playable && post.web && webMode==='app')button(controls,tr('Externí prohlížeč ↗','External TV browser ↗'),()=>externalWeb(post.web),'external');
      side.appendChild(controls);body.appendChild(side);$('content').appendChild(body);if(!view.focus)view.focus=playable?'play':'web';
    }
  }catch(_){
    if(version!==token)return;
    status(tr('Obsah se nepodařilo načíst.','Could not load this content.'));
    button($('actions'),tr('Zkusit znovu','Try again'),render,'retry');
  }
  if(version===token && (!waiting || view.focus || $('content').contains(document.activeElement)===false))restore(view);
}
function form(placeholder,label,type,submit){
  const f=node('form','','form'),input=node('input');input.type=type;input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);input.dataset.key='input';input.autocomplete='off';input.spellcheck=false;f.appendChild(input);
  const b=node('button',label);b.type='submit';f.appendChild(b);f.onsubmit=e=>{e.preventDefault();if(!b.disabled&&input.value.trim())submit(input.value,b);};$('content').appendChild(f);return input;
}
function renderPage(list,view,version){
  const size=12, last=Math.max(0,Math.ceil(list.length/size)-1);view.page=Math.min(view.page||0,last);
  const g=grid('');list.slice(view.page*size,(view.page+1)*size).forEach(p=>episodeCard(g,p));
  if(!list.length)$('content').appendChild(node('p',tr('Žádné epizody.','No episodes.')));
  const controls=node('div','','controls');$('content').appendChild(controls);
  function openPage(delta){if(version!==token)return;view.page+=delta;view.focus=undefined;view.scroll=0;render().then(()=>{const first=$('content').querySelector('.card');if(current()===view&&first)first.focus();});}
  if(view.page>0)button(controls,tr('← Předchozí','← Previous'),()=>openPage(-1),'prev');
  if(view.page<last)button(controls,tr('Další epizody →','More episodes →'),()=>openPage(1),'next');
}
function controlsVisible(){
  $('player').classList.remove('hideControls');clearTimeout(hideTimer);
  if(playing && !$('media').paused && !$('media').ended && playing.kind==='video' && $('variants').hidden)
    hideTimer=setTimeout(()=>{$('player').classList.add('hideControls');},6500);
}
function report(ended){
  const media=$('media');if(playing && started)FE.record(playing,media.currentTime,media.duration,ended);
}
function updateClock(){
  const m=$('media'),finite=Number.isFinite(m.duration)&&m.duration>0;
  $('seek').disabled=!finite;$('seek').max=finite?Math.ceil(m.duration):0;
  $('seek').value=finite?Math.floor(m.currentTime||0):0;
  $('clock').textContent=time(m.currentTime||0);$('total').textContent=time(m.duration);
  $('toggle').textContent=m.paused?tr('Přehrát','Play'):tr('Pozastavit','Pause');
}
function seek(delta){
  const m=$('media');if(!Number.isFinite(m.duration)||m.duration<=0)return;
  m.currentTime=Math.max(0,Math.min(m.duration-.1,m.currentTime+delta));updateClock();controlsVisible();
}
let sources=[],sourceIndex=0;
function qualityOptions(){
  if(hls && hls.levels && hls.levels.length>1){
    const choices=[{name:tr('Automaticky','Auto'),select:()=>{hls.currentLevel=-1;}}], seen=new Set();
    hls.levels.forEach((v,i)=>{const label=v.height?v.height+'p':Math.round(v.bitrate/1000)+' kb/s';
      if(!seen.has(label)){seen.add(label);choices.push({name:label,select:()=>{hls.currentLevel=i;}});}
    });return choices.length>2?choices:[];
  }
  if(sources.length>1)return sources.map((v,i)=>({name:v.height?v.height+'p':(v.type||tr('Varianta','Source'))+' '+(i+1),select:()=>{if(i!==sourceIndex)setSource(i,$('media').currentTime);}}));
  return [];
}
function refreshQuality(){
  const items=qualityOptions();$('quality').textContent=tr('Kvalita','Quality');$('quality').hidden=items.length<2;
  if($('quality').hidden)$('variants').hidden=true;
}
let sourceGeneration=0,sourceError=null;
function setSource(index,seconds){
  const m=$('media'), gen=++sourceGeneration, src=sources[index];
  const isHls=/mpegurl/i.test(src.type)||/\.m3u8(?:[?#]|$)/i.test(src.url);
  const nativeHls=isHls && !!(m.canPlayType('application/vnd.apple.mpegurl') || m.canPlayType('application/x-mpegURL'));
  const mseHls=isHls && window.Hls && Hls.isSupported();
  const onSamsung=!!(window.tizen && tizen.application) || /\bTizen\b/i.test(navigator.userAgent);
  const modes=mseHls ? (nativeHls ? (onSamsung?['native','mse']:['mse','native']) : ['mse']) : ['native'];
  sourceIndex=index;pendingStart=seconds||0;started=false;
  let attempt=0;
  function open(){
    const attemptId=++attempt;
    const active=()=>!!playing && gen===sourceGeneration && attemptId===attempt;
    const previous=hls;hls=null;
    if(previous)previous.destroy();
    function fail(){
      if(!active())return;
      if(attempt<modes.length){
        if(started && Number.isFinite(m.currentTime))pendingStart=m.currentTime;
        started=false;open();return;
      }
      sourceError=null;
      $('pstatus').textContent=tr('Přehrávání selhalo. Zkus jinou variantu nebo otevři pořad na oficiálním webu.','Playback failed. Try another source or open the official website.');
      controlsVisible();
    }
    function play(){
      m.play().catch(error=>{
        if(!active() || error.name==='AbortError')return;
        if(error.name==='NotAllowedError'){$('pstatus').textContent=tr('Stiskni Přehrát.','Press Play to continue.');return;}
        fail();
      });
    }
    sourceError=fail;
    if(modes[attemptId-1]==='native'){
      // Keep the master URL intact: Forendors video variants reference a separate audio rendition.
      m.src=src.url;m.load();play();
    }else{
      const engine=hls=new Hls({enableWorker:false,maxBufferLength:22,backBufferLength:12,maxMaxBufferLength:40});
      engine.on(Hls.Events.MANIFEST_PARSED,()=>{if(active()){refreshQuality();play();}});
      engine.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal && active())fail();});
      engine.loadSource(src.url);engine.attachMedia(m);
    }
    refreshQuality();
  }
  open();
}
async function startPlayer(post,seconds){
  if(playing)return;
  playing=post;const gen=++playToken;lastSaved=0;started=false;sources=[];
  $('main').hidden=true;document.querySelector('header').hidden=true;$('player').hidden=false;
  $('player').classList.toggle('audioMode',post.kind!=='video');
  $('now').textContent=post.title;$('pstatus').textContent=tr('Načítám přehrávání…','Loading media…');
  $('leave').textContent=tr('← Zpět','← Back');$('variants').hidden=true;$('quality').hidden=true;updateClock();controlsVisible();$('toggle').focus();
  try{const files=await FE.media(post);if(gen!==playToken)return;if(!files || !files.length)throw Error();sources=files;setSource(0,seconds);}
  catch(_){if(gen===playToken){$('pstatus').textContent=tr('Zdroj se nepodařilo načíst. Vrať se zpět a otevři příspěvek na webu.','Could not load this source. Go back and open the post on the website.');$('leave').focus();}}
}
function closePlayer(){
  report(false);const previous=playing;playing=null;playToken++;sourceGeneration++;sourceError=null;pendingStart=0;started=false;
  const m=$('media');if(hls){hls.destroy();hls=null;}m.pause();m.removeAttribute('src');m.load();
  clearTimeout(hideTimer);$('variants').textContent='';$('variants').hidden=true;$('player').hidden=true;
  $('main').hidden=false;document.querySelector('header').hidden=false;
  if(previous){current().focus='play';render();}
}
const media=$('media');
media.onloadedmetadata=()=>{if(!playing)return;updateClock();};
function begin(){
  if(!playing)return;
  if(pendingStart>0 && Number.isFinite(media.duration) && media.duration>0){
    const desired=Math.min(pendingStart,Math.max(0,media.duration-.25));
    if(Math.abs(media.currentTime-desired)>1){
      try{media.currentTime=desired;}catch(_){return;}
      if(Math.abs(media.currentTime-desired)>1)return;
    }
  }else if(pendingStart>0 && !Number.isFinite(media.duration))return;
  pendingStart=0;started=true;$('pstatus').textContent='';updateClock();
}
media.oncanplay=begin;
media.onplaying=()=>{begin();controlsVisible();};
media.onseeked=()=>{if(!playing)return;if(!started)begin();else report(false);updateClock();};
media.onpause=()=>{report(false);controlsVisible();updateClock();};
media.ontimeupdate=()=>{if(!playing)return;updateClock();if(!started && media.readyState>=2)begin();if(Date.now()-lastSaved>5000){report(false);lastSaved=Date.now();}};
media.onended=()=>{report(true);started=false;controlsVisible();updateClock();};
media.onerror=()=>{if(playing && media.error && sourceError)sourceError();};
$('leave').onclick=closePlayer;
$('toggle').onclick=()=>{if(!playing)return;if(media.paused)media.play().catch(()=>{$('pstatus').textContent=tr('Přehrávání selhalo.','Playback failed.');});else media.pause();controlsVisible();};
$('rew').onclick=()=>seek(-10);$('ff').onclick=()=>seek(10);
$('seek').onchange=()=>{if(Number.isFinite(media.duration)){media.currentTime=Number($('seek').value);controlsVisible();}};
$('quality').onclick=()=>{const v=$('variants');v.textContent='';v.hidden=!v.hidden;controlsVisible();if(!v.hidden)qualityOptions().forEach(choice=>button(v,choice.name,()=>{choice.select();v.hidden=true;$('quality').focus();controlsVisible();}));if(!v.hidden&&v.firstChild)v.firstChild.focus();};
$('player').onmousemove=controlsVisible;$('player').onclick=controlsVisible;
function move(code){
  const scope=playing?$('player'):document.body,from=document.activeElement,box=from.getBoundingClientRect();
  const x=box.left+box.width/2,y=box.top+box.height/2,vertical=code===38||code===40,sign=code===38||code===37?-1:1;
  let best=null,score=Infinity;
  scope.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]').forEach(n=>{
    if(n===from||!n.offsetWidth||n.closest('[hidden]'))return;
    const r=n.getBoundingClientRect(),dx=r.left+r.width/2-x,dy=r.top+r.height/2-y;
    const primary=vertical?dy:dx,secondary=vertical?dx:dy;if(primary*sign<6)return;
    if(!vertical && Math.abs(secondary)>Math.max(box.height,r.height)*.68)return;
    const value=Math.abs(primary)+Math.abs(secondary)*3;
    if(value<score){score=value;best=n;}
  });if(best)best.focus();
}
document.addEventListener('keydown',e=>{
  const code=e.keyCode||e.which,n=document.activeElement;
  if(playing && $('player').classList.contains('hideControls') && [13,37,38,39,40].includes(code)){e.preventDefault();controlsVisible();return;}
  if(code===10009||code===27||code===461){if(playing&&!$('variants').hidden){$('variants').hidden=true;$('quality').focus();controlsVisible();e.preventDefault();}
    else if(back())e.preventDefault();else if(window.tizen){e.preventDefault();tizen.application.getCurrentApplication().exit();} return;}
  if(code===65376 && n.tagName==='INPUT' && n.form){e.preventDefault();n.form.querySelector('button').click();return;}
  if(playing && [415,19,10252,412,417].includes(code)){e.preventDefault();if(code===412||code===417)seek(code===412?-10:10);else if(code===415)media.play().catch(()=>{});else if(code===19)media.pause();else $('toggle').click();return;}
  if(![37,38,39,40].includes(code))return;
  if(playing)controlsVisible();
  if(n===$('seek') && (code===37||code===39)){e.preventDefault();seek((code===37?-1:1)*(e.repeat?60:10));return;}
  if(n.tagName==='INPUT'&&n.type!=='range'&&(code===37||code===39)&&n.value)return;
  if(n.classList.contains('desc')&&(code===38||code===40)){
    const before=n.scrollTop;n.scrollTop+=(code===38?-1:1)*140;if(n.scrollTop!==before){e.preventDefault();return;}
  }
  e.preventDefault();move(code);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){report(false);media.pause();}});
window.addEventListener('pagehide',()=>report(false));
if(window.tizen && tizen.tvinputdevice) for(const k of ['MediaPlay','MediaPause','MediaPlayPause','MediaRewind','MediaFastForward'])try{tizen.tvinputdevice.registerKey(k);}catch(_){}
render();
}());

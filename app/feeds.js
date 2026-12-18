/* Only the two freely playable videos linked in the catalogue use the public video lookup.
   Podcast enclosures always come from the publisher's or the subscriber's own RSS feed. */
window.FE = (function () {
  'use strict';
  const base = 'https://www.forendors.cz', maxBytes = 6 * 1024 * 1024;
  const cache = new Map(), pending = new Map();
  function secure(raw) {
    try { const u = new URL(raw); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; }
    catch (_) { return ''; }
  }
  function official(raw) {
    const url = secure(raw);
    return url && ['forendors.cz','www.forendors.cz'].includes(new URL(url).hostname) ? url : '';
  }
  function read(key, fallback) {
    try { const raw = localStorage.getItem('fe.tv.'+key); return raw === null ? fallback : JSON.parse(raw); }
    catch (_) { return fallback; }
  }
  function save(key,value) { try { localStorage.setItem('fe.tv.'+key,JSON.stringify(value)); return true; } catch (_) { return false; } }
  function locals() { const data=read('subscriptions',[]); return Array.isArray(data) ? data.filter(s=>s && secure(s.url) && s.id) : []; }
  function all() { return FE_CATALOG.concat(locals()); }
  function hash(raw) {
    let a=2166136261,b=5381;
    for (let i=0;i<raw.length;i++) { a=Math.imul(a^raw.charCodeAt(i),16777619); b=Math.imul(b,33)^raw.charCodeAt(i); }
    return (a>>>0).toString(36)+(b>>>0).toString(36);
  }
  function privateDownload(url) {
    return new Promise(function(resolve,reject) {
      const t=window.tizen;
      if (!t || !t.download || !t.filesystem || !t.DownloadRequest) { reject(new Error('unavailable')); return; }
      const root='wgt-private-tmp', name='fe-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'.tmp';
      let id, directory, done=false;
      const clean=()=>{ if(directory) try { directory.deleteFile(root+'/'+name,()=>{},()=>{}); } catch (_) {} };
      function finish(data) {
        clean();
        if (done) return;
        done=true;clearTimeout(timer);
        if (typeof data==='string') resolve(data); else reject(new Error('download'));
      }
      function cancel() { if (id!=null) try { t.download.cancel(id); } catch (_) {} finish(); }
      const timer=setTimeout(cancel,16000);
      t.filesystem.resolve(root,function(dir) {
        if (done) return;
        directory=dir;
        try {
          id=t.download.start(new t.DownloadRequest(url,root,name),{
            onprogress:(i,received,total)=>{if(received>maxBytes || total>maxBytes) cancel();},
            onpaused:cancel, oncanceled:()=>finish(), onfailed:()=>finish(),
            oncompleted:()=>{
              if(done){clean();return;}
              try {
                const f=dir.resolve(name);
                if(f.fileSize>maxBytes){finish();return;}
                f.readAsText(txt=>finish(txt),()=>finish(),'UTF-8');
              } catch (_) {finish();}
            }
          });
        } catch (_) {finish();}
      },()=>finish(),'rw');
    });
  }
  async function getText(url) {
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),12000);
    try {
      let response;
      try { response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal}); }
      catch (error) { if(controller.signal.aborted) throw error; return await privateDownload(url); }
      if (!response.ok || Number(response.headers.get('content-length'))>maxBytes) throw new Error('response');
      if(!response.body || !response.body.getReader) {
        const txt=await response.text(); if(txt.length>maxBytes) throw new Error('size'); return txt;
      }
      const reader=response.body.getReader(), decoder=new TextDecoder();
      let size=0, parts=[];
      for (;;) {
        const next=await reader.read(); if(next.done) break;
        size+=next.value.byteLength;
        if(size>maxBytes){reader.cancel();throw new Error('size');}
        parts.push(decoder.decode(next.value,{stream:true}));
      }
      parts.push(decoder.decode()); return parts.join('');
    } finally {clearTimeout(timer);}
  }
  function child(node,name) { return Array.from(node.children).find(e=>e.localName===name); }
  function value(node,name) { const e=child(node,name); return e ? e.textContent.trim() : ''; }
  function plain(s) {
    return s.replace(/<\/(?:p|div)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").trim().slice(0,8000);
  }
  function art(node) {
    const image=Array.from(node.children).find(e=>e.localName==='image' && e.hasAttribute('href'));
    return secure(image && image.getAttribute('href')) || secure(child(node,'image') && value(child(node,'image'),'url'));
  }
  function duration(s) { return s ? s.split(':').reduce((x,y)=>x*60+Number(y),0) || 0 : 0; }
  function parse(xml, feed) {
    const doc=new DOMParser().parseFromString(xml,'application/xml'), channel=doc.querySelector('channel');
    if(!channel || doc.querySelector('parsererror')) throw new Error('rss');
    const seen=new Set(), entries=[], title=value(channel,'title')||feed.title, cover=art(channel)||feed.art;
    const site=official(value(channel,'link'))||official(feed.web);
    for(const n of channel.getElementsByTagName('item')){
      const files=Array.from(n.getElementsByTagName('*')).filter(e=>e.localName==='enclosure' || (e.prefix==='media' && e.localName==='content'));
      const variants=[];
      files.forEach(el=>{
        const url=secure(el.getAttribute('url')),type=el.getAttribute('type')||'';
        if(!url || variants.some(v=>v.url===url) || (!/^(audio|video)\/|mpegurl/i.test(type) && !/\.(?:mp3|m4a|aac|ogg|mp4|m4v|webm|m3u8)(?:[?#]|$)/i.test(url))) return;
        variants.push({url,type,height:Number(el.getAttribute('height'))||0});
      });
      if(!variants.length) continue;
      const episodeTitle=value(n,'title'), date=value(n,'pubDate');
      const id=hash(value(n,'guid') || (episodeTitle+'|'+date));
      if(seen.has(id))continue;seen.add(id);
      entries.push({id,feed:feed.id,series:title,title:episodeTitle,description:plain(value(n,'description')||value(n,'summary')),art:art(n)||cover,
        duration:duration(value(n,'duration')),date,web:official(value(n,'link'))||site,
        variants,kind:/^video|mpegurl/i.test(variants[0].type)||/\.(mp4|m3u8)(?:[?#]|$)/i.test(variants[0].url)?'video':'audio'});
      if(entries.length>=500) break;
    }
    return {title,art:cover,web:site,entries};
  }
  function load(feed) {
    const previous=cache.get(feed.id);
    if(previous && Date.now()-previous.at<600000)return Promise.resolve(previous.data);
    if(pending.has(feed.id))return pending.get(feed.id);
    const job=getText(feed.url).then(xml=>{
      const data=parse(xml,feed);
      cache.delete(feed.id);cache.set(feed.id,{at:Date.now(),data});
      if(cache.size>4)cache.delete(cache.keys().next().value);
      return data;
    }).finally(()=>pending.delete(feed.id));
    pending.set(feed.id,job);return job;
  }
  async function add(raw) {
    const url=secure(raw.trim());if(!url)throw new Error('https');
    if(all().some(s=>s.url===url))throw new Error('exists');
    const list=locals();if(list.length>=16)throw new Error('limit');
    const feed={id:'user-'+hash(url),url,title:'RSS'};
    const data=await load(feed);if(!data.entries.length)throw new Error('empty');
    feed.title=data.title;feed.art=data.art;feed.web=data.web;
    if(!save('subscriptions',list.concat(feed)))throw new Error('save');
    return feed;
  }
  function history() { const map=read('progress',{}); return map && typeof map==='object' && !Array.isArray(map) ? map : {}; }
  function remove(feed) {
    if(!save('subscriptions',locals().filter(x=>x.id!==feed.id)))throw new Error('save');
    cache.delete(feed.id);
    const map=history();Object.keys(map).forEach(k=>{if(map[k].feed===feed.id)delete map[k];});save('progress',map);
  }
  function position(post) { return history()[post.feed+'/'+post.id]; }
  function record(post,seconds,length,ended) {
    if(!Number.isFinite(seconds)||!Number.isFinite(length)||length<=0)return;
    const map=history(), key=post.feed+'/'+post.id;
    if(ended || seconds>=length-2) delete map[key];
    else if(seconds>=2)map[key]={id:post.id,feed:post.feed,title:post.title,series:post.series||'',seconds:Math.floor(seconds),length,at:Date.now()};
    else return;
    Object.keys(map).sort((a,b)=>map[b].at-map[a].at).slice(80).forEach(k=>delete map[k]);
    save('progress',map);
  }
  function stateOf(html) {
    const m=/<script\b[^>]*\bdata-nuxt-data[^>]*>([\s\S]*?)<\/script>/i.exec(html);
    if(!m)throw Error('page');
    const data=JSON.parse(m[1]);if(!Array.isArray(data))throw Error('page');
    return data;
  }
  function publicItem(n) {
    if(!n || typeof n.hash!=='string' || !/^[a-zA-Z0-9]{6,80}$/.test(n.hash))return null;
    return {id:n.hash,feed:'official',kind:'post',title:n.title||'',series:n.author_info && n.author_info.name||'',
      art:secure(n.cover && (n.cover.mobile || n.cover.desktop)),date:n.published_at,web:base+'/p/'+n.hash,accessible:n.is_accessible===true};
  }
  async function officialSearch(query,filter,page) {
    if(filter!=='post' && filter!=='user')throw Error('filter');
    const url='https://api.forendors.cz/search?search='+encodeURIComponent(query)+'&filter='+filter+'&page='+page;
    const data=JSON.parse(await getText(url));
    if(!Array.isArray(data.data))throw Error('results');
    const items=filter==='post' ? data.data.map(publicItem).filter(Boolean) : data.data.filter(n=>n && /^[\w.-]+$/.test(n.handle)).map(n=>({
      title:n.name||n.handle,id:n.handle,web:base+'/'+encodeURIComponent(n.handle),art:secure(n.avatar)
    }));
    return {items,more:data.has_more_pages===true};
  }
  function authorInfo(data,raw){
    const ref=data[raw.author_info];
    return Array.isArray(ref) && ['Reactive','ShallowReactive'].includes(ref[0]) ? data[ref[1]] : ref;
  }
  function publishedPost(data,hash) {
    const raw=data.find(n=>n && typeof n==='object' && data[n.hash]===hash && 'is_accessible' in n && 'title' in n);
    if(!raw)throw Error('post');
    const author=authorInfo(data,raw)||{}, cover=data[raw.cover]||{};
    const p=publicItem({hash,title:data[raw.title],cover:{mobile:data[cover.mobile],desktop:data[cover.desktop]},
      author_info:{name:data[author.name]},is_accessible:data[raw.is_accessible],published_at:data[raw.published_at]});
    p.description=plain([data[raw.annotation],data[raw.perex]].filter(v=>typeof v==='string').join('\n'));
    if(!p.accessible)return p;
    // The public page supplies the same video component to an anonymous visitor.
    const components=data[raw.components];
    if(Array.isArray(components)){
      const visible=components.map(i=>data[i]).filter(Boolean);
      const medium=visible.find(c=>['audio','video'].includes(data[c.type]) && data[c.has_media_processed]===true && Number.isSafeInteger(data[c.detail_id]));
      if(medium){p.kind=data[medium.type];p.clip=String(data[medium.detail_id]);p.duration=Number(data[medium.length])||0;}
      if(!p.description)p.description=plain(visible.filter(c=>data[c.type]==='text' && typeof data[c.text]==='string').map(c=>data[c.text]).join('\n'));
    }
    return p;
  }
  async function detail(post) {
    if(post.feed!=='official' || !post.accessible)return post;
    return publishedPost(stateOf(await getText(base+'/p/'+encodeURIComponent(post.id))),post.id);
  }
  async function profile(handle){
    if(!/^[\w.-]+$/.test(handle))throw Error('profile');
    const data=stateOf(await getText(base+'/'+encodeURIComponent(handle))),result=[],seen=new Set();
    data.forEach(raw=>{
      if(!raw || !('object'===typeof raw) || !('is_accessible' in raw) || !('title' in raw) || typeof data[raw.hash]!=='string')return;
      const author=authorInfo(data,raw);if(!author || data[author.handle]!==handle)return;
      const h=data[raw.hash];if(seen.has(h))return;seen.add(h);const p=publishedPost(data,h);if(p)result.push(p);
    });return result;
  }
  async function media(post) {
    if(!post.clip)return post.variants;
    if(!FE_CLIPS.some(x=>x.clip===post.clip && x.id===post.id) && !(post.feed==='official' && post.accessible && /^\d+$/.test(post.clip)))throw new Error('unknown');
    const data=JSON.parse(await getText('https://api.forendors.cz/post/video/'+post.clip+'?type=url'));
    const url=secure(data.playback_url);
    if(!url)throw new Error('video');
    return [{url,type:'application/vnd.apple.mpegurl',height:0}];
  }
  return {all,locals,load,add,remove,media,officialSearch,detail,profile,history,position,record,save,read,secure,official,base};
}());

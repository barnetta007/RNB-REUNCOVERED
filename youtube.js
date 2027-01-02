(()=>{"use strict";
const CLIENT_ID="913564807502-65otk3torcpa9uc79j9b52tatt4bmrqm.apps.googleusercontent.com";
const SCOPE="https://www.googleapis.com/auth/youtube.force-ssl";
const API="https://www.googleapis.com/youtube/v3/";
const $=id=>document.getElementById(id);
let token="",expires=0,epoch=0,playlists=[],activeSong=null,dialogVersion=0,busy=false,dialogMode="playlist";
const preferenceKey="rnb-reuncovered-yt-playlist-v1";
function rememberedPlaylist(){try{const p=JSON.parse(localStorage.getItem(preferenceKey)||"null");return p&&typeof p.id==="string"&&Date.now()<p.until?p.id:"";}catch{return "";}}
function rememberPlaylist(id){try{if(id)localStorage.setItem(preferenceKey,JSON.stringify({id,until:Date.now()+30*86400000}));else localStorage.removeItem(preferenceKey);}catch{}}
let expiryTimer=0;
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{11}$/.test(id);
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function setMessage(text){if(player?.connecting)$("ytPreviewStatus").textContent=text;$("ytMessage").textContent=text;}
function dialogMessage(text){$("ytDialogMessage").textContent=text;}
function authorized(){return !!token&&Date.now()<expires;}
function refreshUI(){
 refreshPlayer();
 $("ytConnect").textContent=authorized()?"Google-Konto wechseln":rememberedPlaylist()?"YouTube erneut verbinden":"YouTube verbinden";
 $("ytDisconnect").disabled=!authorized();
 $("ytPlaylist").disabled=!authorized()||!playlists.length||busy;
}
function resetSession(keepPlayer=false){clearTimeout(expiryTimer);epoch++;token="";expires=0;playlists=[];$("ytPlaylist").replaceChildren(new Option("Playlist auswählen",""));refreshUI();if(!keepPlayer)window.dispatchEvent(new Event("rnb-youtube-reset"));}
function explain(e){return e&&e.message?e.message:"Unbekannter Fehler";}
async function api(path,params,body){
 if(!authorized())throw Error("Bitte YouTube erneut verbinden.");
 const session=epoch;const url=new URL(path,API);for(const [k,v] of Object.entries(params))if(v!==undefined&&v!=="")url.searchParams.set(k,String(v));
 const headers={Authorization:"Bearer "+token};if(body)headers["Content-Type"]="application/json";
 const response=await fetch(url,{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined,cache:"no-store"});
 if(session!==epoch)throw Error("Google-Sitzung wurde gewechselt.");
 const data=await response.json().catch(()=>({}));
 if(!response.ok){if(response.status===401){resetSession();setMessage("Anmeldung abgelaufen. Bitte erneut verbinden.");}throw Error(data.error?.message||"YouTube-API: HTTP "+response.status);}
 return data;
}
async function loadPlaylists(){
 const session=epoch;let pageToken="",items=[];
 do{const data=await api("playlists",{part:"snippet,contentDetails",mine:true,maxResults:50,pageToken});items.push(...(data.items||[]));pageToken=data.nextPageToken||"";}while(pageToken);
 if(session!==epoch)return;
 playlists=items;const select=$("ytPlaylist");select.replaceChildren(new Option("Playlist auswählen",""));
 for(const p of items)select.add(new Option(p.snippet?.title||p.id,p.id));
 const preferred=items.find(p=>p.id===rememberedPlaylist())||items.find(p=>/^r\s*\&?\s*n\s*b$/i.test(p.snippet?.title?.trim()||""))|| (items.length===1?items[0]:null);
 if(preferred){select.value=preferred.id;rememberPlaylist(preferred.id);}
 refreshUI();setMessage(preferred?"YouTube verbunden · Ziel: "+preferred.snippet.title:items.length?items.length+" Playlists geladen. Wähle deine RNB-Playlist.":"Keine eigenen Playlists gefunden. Prüfe deinen YouTube-Kanal.");
 if(player)player.connecting=false;
 window.dispatchEvent(new Event("rnb-lists-ready"));
}
function connect(){
 if(busy)return;
 if(!window.google?.accounts?.oauth2){setMessage("Google-Anmeldung wird nicht geladen. Öffne die Website direkt in Safari und versuche es erneut.");return;}
 const switching=authorized();resetSession(!!player?.connecting);const session=epoch;
 try{
 const client=window.google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPE,include_granted_scopes:false,callback:async response=>{
 if(session!==epoch)return;
 if(response.error||!response.access_token){setMessage("Google-Anmeldung fehlgeschlagen: "+(response.error_description||response.error||"Kein Token"));return;}
 if(!window.google.accounts.oauth2.hasGrantedAllScopes(response,SCOPE)){setMessage("YouTube-Schreibberechtigung wurde nicht erteilt.");return;}
 token=response.access_token;expires=Date.now()+Math.max(0,Number(response.expires_in||3600)-30)*1000;expiryTimer=setTimeout(()=>{if(session===epoch){refreshUI();setMessage("YouTube-Sitzung abgelaufen. Ein Klick zum erneuten Verbinden.");}},Math.max(0,expires-Date.now()));refreshUI();setMessage("YouTube verbunden – Playlists werden geladen …");window.dispatchEvent(new Event("rnb-youtube-connected"));
 try{await loadPlaylists();}catch(e){setMessage(explain(e));}
 },error_callback:error=>{if(session===epoch)setMessage("Google-Popup: "+(error.type||"Anmeldung fehlgeschlagen")+". Bitte direkt in Safari öffnen.");}});
 client.requestAccessToken({prompt:switching?"select_account":""});
 }catch(e){setMessage(explain(e));}
}
function disconnect(){if(busy)return;const old=token;rememberPlaylist("");resetSession();if(old&&window.google?.accounts?.oauth2)window.google.accounts.oauth2.revoke(old,()=>{});setMessage("YouTube getrennt.");}
function parseVideo(input){const s=input.trim();if(validId(s))return s;try{const u=new URL(s);let id="";if(u.hostname==="youtu.be")id=u.pathname.split("/")[1];else if(["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com"].includes(u.hostname)){id=u.searchParams.get("v")||(/^\/(shorts|embed|live)\//.test(u.pathname)?u.pathname.split("/")[2]:"");}return validId(id)?id:null;}catch{return null;}}
function selectedPlaylist(){return playlists.find(p=>p.id===$("ytPlaylist").value);}
let player=null;
function refreshPlayer(){
 if(!player)return;
 const list=$("ytPreviewList"),add=$("ytPreviewAdd"),online=authorized();
 list.replaceChildren(...Array.from($("ytPlaylist").options||[],o=>new Option(o.text,o.value)));
 list.value=$("ytPlaylist").value;
 list.hidden=!online||!playlists.length;
 list.disabled=busy;
 const saved=online&&player.saved.has(list.value);
 add.disabled=busy||saved||(online&&!selectedPlaylist());
 add.textContent=!online?"YouTube verbinden":saved?"✓ Enthalten":"＋ Zur Playlist";
}
$("ytPreviewList")?.addEventListener("change",()=>{
 $("ytPlaylist").value=$("ytPreviewList").value;
 $("ytPlaylist").dispatchEvent(new Event("change"));
 $("ytPreviewStatus").textContent="";
 refreshPlayer();
});
$("ytPreviewAdd")?.addEventListener("click",()=>{
 if(!player||busy)return;
 if(!authorized()){player.connecting=true;connect();return;}
 player.connecting=false;
 addVideo(player.id,dialogVersion,$("ytPreviewAdd"),player);
});
let queue=[],position=-1,embedded=null,ready=false,generation=0;
function navigation(){
 if(!$("songNav"))return;
 const visible=position>=0&&queue.length>1;
 $("songNav").hidden=!visible;
 $("songPrev").disabled=position<=0;
 $("songNext").disabled=position<0||position>=queue.length-1;
 $("songPosition").textContent=visible?(position+1)+" / "+queue.length:"";
}
function move(step){
 const target=position+step;
 if(!$("ytPreviewDialog").open||position<0||!queue[target])return;
 position=target;
 const {song,id}=queue[target];
 listen(song,id,true);
}
$("songPrev")?.addEventListener("click",()=>move(-1));
$("songNext")?.addEventListener("click",()=>move(1));
function startList(song,id,entries=[]){
 queue=entries.slice();
 position=queue.findIndex(e=>e.song.id===song.id);
 return listen(song,id,false);
}
function attach(frame){
 const version=generation;
 if(!window.ensureRnbPlayerAPI)return;
 const current=()=>version===generation&&$("ytPreviewDialog").open;
 window.ensureRnbPlayerAPI().then(()=>{
  if(!current())return;
  embedded=new window.YT.Player(frame,{events:{
   onReady:()=>{if(current())ready=true;},
   onAutoplayBlocked:()=>{if(current())$("songHint").textContent="Zum Starten im Video auf Play tippen.";},
   onError:e=>{
    if(!current()||!player)return;
    const failed=e.target?.getVideoData?.()?.video_id;
    if(failed&&failed!==player.id)return;
    const fallback=player.remaining.shift();
    if(fallback){
     const rest=player.remaining,title=$("ytPreviewTitle").textContent;
     stopPreview();
     showPlayer(fallback,title,rest);
     $("songHint").textContent="Ersatzvideo wird geladen …";
     return;
    }
    $("songHint").textContent="Video nicht verfügbar. Wähle einen anderen Upload oder den nächsten Song.";
   },
   onStateChange:e=>{
    if(!current()||e.target.getVideoData()?.video_id!==player?.id)return;
    if(e.data===1)$("songHint").textContent="";
    if(e.data===0&&!document.hidden)move(1);
   }
  }});
 }).catch(()=>{if(current())$("songHint").textContent="Automatischer Wechsel nicht verfügbar. Weiter und Zurück funktionieren manuell.";});
}
function stopPreview(){
 generation++;ready=false;
 try{embedded?.destroy();}catch{}
 embedded=null;
 if($("songHint"))$("songHint").textContent="";

 player=null;
 window.setPreviewSong?.(null);
 if($("ytPreviewTools"))$("ytPreviewTools").hidden=true;
const host=$("ytPreviewHost");if(host)host.replaceChildren();}
let directSong=null, playRequest=0;
const playbackKey=song=>"rnb-play-v1:"+song.id;
function rememberedMatch(song){
 try{
  const match=JSON.parse(localStorage.getItem(playbackKey(song)));
  if(match && match.artist===song.artist && match.title===song.title && window.RnbYouTubeGate?.validRecord(match.record))return match.record.videoId;
 }catch{}
 return "";
}
async function listen(song,verifiedId,moving){
 navigation();
 $("ytPreviewDialog").scrollTop=0;
 const dialog=$("ytPreviewDialog"),title=song.artist+" – "+song.title;
 const id=validId(verifiedId)?verifiedId:rememberedMatch(song);
 if(!id&&!authorized()&&!moving)return open(song,"listen");
 const request=++playRequest;
 directSong=song;
 $("ytPreviewBack").textContent="Anderes Video suchen";
 if(id)return showPlayer(id,title);
 stopPreview();
 $("ytPreviewTitle").textContent=title;
 $("ytPreviewExternal").hidden=true;
 if(!authorized()){
  $("ytPreviewHost").append(node("p","Kein gespeicherter Treffer. Für die Suche bitte YouTube verbinden.","settings-intro"));
  return;
 }
 $("ytPreviewHost").append(node("p","Suche passendes Video …","settings-intro"));
 if(!dialog.open)dialog.showModal();
 try{
  const record=await autoGate(song,[song.youtubeVideoId,...(song.metadata?.videoCandidates||[]).map(v=>v.id)]);
  if(request!==playRequest||!dialog.open)return;
  if(window.RnbYouTubeGate.validRecord(record)){
   try{localStorage.setItem(playbackKey(song),JSON.stringify({artist:song.artist,title:song.title,record}));}catch{}
   return showPlayer(record.videoId,title);
  }
  $("ytPreviewHost").replaceChildren(node("p","Kein eindeutiger Treffer. Wähle das passende Video über die Suche.","settings-intro"));
 }catch(error){
  if(request===playRequest&&dialog.open)$("ytPreviewHost").replaceChildren(node("p",explain(error),"settings-intro"));
 }
}
$("ytPreviewDialog").addEventListener("close",()=>{
 playRequest++;
 queue=[];position=-1;navigation();
 directSong=null;
 $("ytPreviewBack").textContent="‹ Zurück zu den Treffern";
 $("ytPreviewExternal").hidden=false;
});
$("ytPreviewBack").addEventListener("click",()=>{
 const song=directSong;
 $("ytPreviewDialog").close();
 if(song)open({...song,youtubeVideoId:""},"listen");
});
function preview(id,title,version){
 if(!validId(id)||version!==dialogVersion||!$("ytDialog").open)return;
 queue=[];position=-1;navigation();
 showPlayer(id,title);
}
function showPlayer(id,title,remaining){
 const dialog=$("ytPreviewDialog");if(!dialog||!validId(id))return;
 $("ytPreviewExternal").hidden=false;
 $("ytPreviewTitle").textContent=title||"YouTube-Video";$("ytPreviewExternal").href="https://www.youtube.com/watch?v="+id;
 if(!dialog.open)dialog.showModal();
 let reused=false;
 if(ready&&embedded&&directSong){
  try{
   embedded.getIframe().title="YouTube-Player: "+title;
   embedded.loadVideoById(id);
   reused=true;
  }catch{}
 }
 $("songHint").textContent="";
 if(!reused){
 stopPreview();
 const frame=document.createElement("iframe");frame.id="rnbSongFrame"+generation;frame.title="YouTube-Player: "+(title||id);frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";frame.allowFullscreen=true;frame.referrerPolicy="strict-origin-when-cross-origin";frame.src="https://www.youtube.com/embed/"+id+"?playsinline=1&autoplay=1&enablejsapi=1&controls=1&origin="+encodeURIComponent(location.origin);
 $("ytPreviewHost").append(frame);
 if(directSong&&position>=0)attach(frame);
 }
 const song=directSong||activeSong;
 if(song&&$("ytPreviewTools")){
  player={id,song,saved:new Set(),connecting:false,remaining:remaining??(directSong?.backupVideos||[]).filter(v=>validId(v)&&v!==id)};
  window.setPreviewSong?.(song);
  $("ytPreviewStatus").textContent=authorized()&&!playlists.length?$("ytMessage").textContent:"";
  $("ytPreviewTools").hidden=false;
  refreshPlayer();
 }
}
function renderResults(items,version){
 const results=$("ytResults");results.replaceChildren();if(!items.length){dialogMessage("Keine passenden Videos gefunden. Versuche einen anderen Suchbegriff oder einen direkten Videolink.");return;}
 dialogMessage(dialogMode==="listen"?"Wähle den passenden Upload. Du kannst ihn direkt hier anhören.":dialogMode==="copy"?"Wähle den richtigen Upload und kopiere seinen Videolink. Deine Playlist bleibt unverändert.":"Wähle den richtigen Upload aus. Erst mit „Hinzufügen“ wird deine Playlist geändert.");
 for(const item of items){const id=typeof item.id==="string"?item.id:item.id?.videoId;if(!validId(id))continue;const sn=item.snippet||{},row=node("article",undefined,"yt-result");
 const info=node("div");info.append(node("strong",sn.title||id),node("small",[sn.channelTitle,(sn.publishedAt||"").slice(0,10)].filter(Boolean).join(" · ")));
 const watch=node("a","YouTube ↗");watch.href="https://www.youtube.com/watch?v="+id;watch.target="_blank";watch.rel="noopener noreferrer";info.append(watch);
 const actions=node("div",undefined,"yt-result-actions");if($("ytPreviewDialog")){const play=node("button",item.status?.embeddable===false?"Nicht einbettbar":"▶ Anhören","primary");play.type="button";play.disabled=item.status?.embeddable===false;play.onclick=()=>preview(id,sn.title,version);actions.append(play);}
 const copy=node("button","Link kopieren",dialogMode==="copy"?"primary":"");copy.type="button";copy.onclick=()=>copyVideoLink(id,version,copy);actions.append(copy);
 if(dialogMode==="playlist"||(dialogMode==="listen"&&selectedPlaylist())){const add=node("button","＋ Hinzufügen","primary");add.type="button";add.onclick=()=>addVideo(id,version,add);actions.append(add);}
 row.append(info,actions);results.append(row);}
}
async function copyVideoLink(id,version,button){
 if(!validId(id)||version!==dialogVersion||!$("ytDialog").open)return;
 const url="https://www.youtube.com/watch?v="+id;
 try{await navigator.clipboard.writeText(url);if(version!==dialogVersion||!$("ytDialog").open)return;button.textContent="✓ Kopiert";dialogMessage("Videolink kopiert.");}
 catch{if(version!==dialogVersion||!$("ytDialog").open)return;$("ytVideoInput").value=url;$("ytVideoInput").focus();$("ytVideoInput").select();$("ytVideoInput").setSelectionRange(0,url.length);dialogMessage("Automatisches Kopieren nicht verfügbar. Kopiere den markierten Videolink manuell.");}
}
async function search(manual=false){
 if(busy)return;const version=++dialogVersion;const session=epoch;
 $("ytResults").replaceChildren();dialogMessage("Suche läuft …");$("ytSearch").disabled=true;$("ytResolve").disabled=true;
 try{
 let data;
 if(manual){const id=parseVideo($("ytVideoInput").value);if(!id)throw Error("Bitte eine gültige YouTube-Video-ID oder einen Videolink eingeben.");data=await api("videos",{part:"snippet,status",id});}
 else{const q=$("ytQuery").value.trim();if(!q)throw Error("Bitte Suchbegriff eingeben.");data=await api("search",{part:"snippet",type:"video",maxResults:10,q});}
 if(version===dialogVersion&&session===epoch&&$("ytDialog").open)renderResults(data.items||[],version);
 }catch(e){if(version===dialogVersion&&$("ytDialog").open)dialogMessage(explain(e));}
 finally{if(version===dialogVersion){$("ytSearch").disabled=false;$("ytResolve").disabled=false;}}
}
async function addVideo(id,version,button,preview=null){
 const current=()=>preview?player===preview&&$("ytPreviewDialog").open:
  ["playlist","listen"].includes(dialogMode)&&version===dialogVersion&&$("ytDialog").open;
 if(busy||!current()||!validId(id))return;
 const report=text=>{
  if(!current())return;
  if(preview)$("ytPreviewStatus").textContent=text;
  else dialogMessage(text);
 };
 const p=selectedPlaylist();
 if(!p){report("Bitte zuerst eine Playlist auswählen.");return;}
 const title=p.snippet?.title||p.id;
 busy=true;refreshUI();
 for(const key of ["ytConnect","ytSearch","ytResolve"])$(key).disabled=true;
 button.disabled=true;
 report("Prüfe „"+title+"“ …");
 try{
  const check=await api("playlistItems",{part:"id",playlistId:p.id,videoId:id,maxResults:1});
  if(!current())return;
  const exists=!!check.items?.length;
  if(!exists){
   const result=await api("playlistItems",{part:"snippet"},{snippet:{playlistId:p.id,resourceId:{kind:"youtube#video",videoId:id}}});
   if(!result.id)throw Error("YouTube hat den neuen Eintrag nicht bestätigt.");
  }
  preview?.saved.add(p.id);
 window.dispatchEvent(new CustomEvent("rnb-list-changed",{detail:{list:p.id,video:id,song:(preview?.song||activeSong)?.id}}));
  if(current())button.textContent=exists?"✓ Bereits enthalten":"✓ Hinzugefügt";
  const message=exists?"Schon in „"+title+"“.":"Zu „"+title+"“ hinzugefügt.";
  report(message);
  setMessage(message);
 }catch(e){if(current())button.disabled=false;report(explain(e));}
 finally{
  busy=false;
  for(const key of ["ytConnect","ytSearch","ytResolve"])$(key).disabled=false;
  refreshUI();
 }
}
function open(song,mode="playlist"){
 const copyOnly=mode==="copy",listenOnly=mode==="listen";
 if(busy)return;
 if(!authorized()){setMessage(copyOnly||listenOnly?"Bitte YouTube verbinden, um die Video-Suche zu nutzen. Keine Playlist erforderlich.":"Bitte zuerst YouTube verbinden und eine Playlist auswählen.");if(window.openRnbSettings)window.openRnbSettings("youtube");else $("ytPanel").scrollIntoView({behavior:"smooth",block:"center"});return;}
 const p=selectedPlaylist();if(!copyOnly&&!listenOnly&&!p){setMessage("Bitte zuerst deine Ziel-Playlist auswählen.");if(window.openRnbSettings)window.openRnbSettings("youtube");else $("ytPanel").scrollIntoView({behavior:"smooth",block:"center"});return;}
 dialogMode=listenOnly?"listen":copyOnly?"copy":"playlist";activeSong=song;dialogVersion++;$("ytDialogTitle").textContent=song.artist+" – "+song.title;$("ytTarget").textContent=listenOnly?"Direkt in RNB Reuncovered anhören":copyOnly?"Video auswählen · Nur Link kopieren":"Ziel: "+p.snippet.title;const external=$("ytCopyExternal");if(external)external.hidden=!copyOnly;$("ytQuery").value=song.artist+" "+song.title;$("ytVideoInput").value=validId(song.youtubeVideoId)?song.youtubeVideoId:"";$("ytResults").replaceChildren();$("ytSearch").disabled=false;$("ytResolve").disabled=false;dialogMessage("Suche den passenden Upload oder füge einen Videolink ein.");$("ytDialog").showModal();if(copyOnly||listenOnly)search(listenOnly&&validId(song.youtubeVideoId));
}
$("ytConnect").addEventListener("click",connect);$("ytDisconnect").addEventListener("click",disconnect);$("ytSearch").addEventListener("click",()=>search());$("ytResolve").addEventListener("click",()=>search(true));$("ytQuery").addEventListener("keydown",e=>{if(e.key==="Enter")search();});$("ytVideoInput").addEventListener("keydown",e=>{if(e.key==="Enter")search(true);});$("ytClose").addEventListener("click",()=>{if(!busy)$("ytDialog").close();});$("ytDialog").addEventListener("cancel",e=>{if(busy)e.preventDefault();});$("ytDialog").addEventListener("close",()=>{dialogVersion++;activeSong=null;});$("ytPlaylist").addEventListener("change",()=>{const p=selectedPlaylist();rememberPlaylist(p?p.id:"");setMessage(p?"Ziel-Playlist: "+p.snippet.title:"Bitte Ziel-Playlist auswählen.");});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!authorized()&&token){refreshUI();setMessage("YouTube-Sitzung abgelaufen. Ein Klick zum erneuten Verbinden.");}});$("ytPreviewClose")?.addEventListener("click",()=>$("ytPreviewDialog").close());$("ytPreviewDialog")?.addEventListener("close",stopPreview);$("ytDialog").addEventListener("close",()=>{if($("ytPreviewDialog")?.open)$("ytPreviewDialog").close();stopPreview();});window.addEventListener("rnb-youtube-reset",()=>{if($("ytPreviewDialog")?.open)$("ytPreviewDialog").close();stopPreview();});document.addEventListener("visibilitychange",()=>{if(document.hidden&&!player?.connecting&&$("ytPreviewDialog")?.open)$("ytPreviewDialog").close();});window.addEventListener("pagehide",stopPreview);refreshUI();// Read-only gate: the public API checks availability metadata; the user checks the actual recording.
// Read-only gate uses the same conservative rules as the repository import pipeline.
async function autoGate(song,known=[]){if(!window.RnbYouTubeGate)throw Error("Quality Gate nicht geladen.");return window.RnbYouTubeGate.find(song,api,known);}
async function lookupVideos(ids){
 const safe=[...new Set(ids.filter(validId))].slice(0,50);
 if(!safe.length)return [];
 const result=await api("videos",{part:"snippet,status,contentDetails",id:safe.join(",")});
 return result.items||[];
}
async function discoverVideos(artist,{from=2007,to=2012,pageToken}={}){
 const run=epoch;
 const data=await api("search",{part:"snippet",type:"video",videoCategoryId:"10",regionCode:"DE",videoEmbeddable:"true",publishedAfter:from+"-01-01T00:00:00Z",publishedBefore:(to+1)+"-01-01T00:00:00Z",pageToken,maxResults:50,q:'"'+artist+'" R&B'});
 const ids=[...new Set((data.items||[]).map(x=>x.id?.videoId).filter(validId))];
 if(!ids.length||run!==epoch)return [];
 const videos=await api("videos",{part:"snippet,status,contentDetails",id:ids.join(",")});
 if(run!==epoch)return [];
 const items=videos.items||[];
 items.nextPage=data.nextPageToken;
 return items;
}
window.RnbYT={lookupVideos,discoverVideos,autoGate,open,openCopy:song=>open(song,"copy"),openListen:startList,authorized,playlistChoices:()=>authorized()?playlists.map(p=>({id:p.id,title:p.snippet?.title||p.id,count:p.contentDetails?.itemCount})):[],selectedPlaylistId:()=>selectedPlaylist()?.id||"",async readPlaylist(id){
 if(!authorized()||!playlists.some(p=>p.id===id))throw Error("Bitte zuerst deine YouTube-Playlist verbinden.");
 const session=epoch;let pageToken="",items=[];const seen=new Set();let total;
 do{const data=await api("playlistItems",{part:"snippet,contentDetails,status",playlistId:id,maxResults:50,pageToken});if(session!==epoch)throw Error("YouTube-Sitzung wurde gewechselt.");total??=data.pageInfo?.totalResults;items.push(...(data.items||[]));pageToken=data.nextPageToken||"";if(pageToken&&seen.has(pageToken))throw Error("YouTube hat einen wiederholten Seitentoken geliefert.");seen.add(pageToken);}while(pageToken);
 if(Number.isInteger(total)&&total!==items.length)throw Error("Playlist unvollständig. Bitte erneut laden.");
 return items.map(x=>({id:x.contentDetails?.videoId||x.snippet?.resourceId?.videoId||"",title:x.snippet?.title||"Unbekanntes Video",channel:x.snippet?.videoOwnerChannelTitle||"",position:x.snippet?.position,addedAt:x.snippet?.publishedAt,unavailable:/^(private video|deleted video|this video is unavailable)$/i.test(x.snippet?.title||"")}));
 }};
})();
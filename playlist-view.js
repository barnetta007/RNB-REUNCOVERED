/* Official YouTube playlist viewer. Read only; no rating or repository access. */
(function(){
"use strict";
const $=id=>document.getElementById(id),dialog=$("playlistDialog");
if(!dialog)return;
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{11}$/.test(id);
let items=[],selected=-1,requestVersion=0,playerVersion=0,player=null,ready=false,apiPromise=null,observer=null,playerVisible=false;
function status(text){$("playlistStatus").textContent=text;}
function playerStatus(text){$("playlistPlayerStatus").textContent=text;}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function stopPlayer(){
 playerVersion++;ready=false;playerVisible=false;observer?.disconnect();observer=null;
 if(player){try{player.destroy();}catch{}player=null;}
 $("playlistPlayerHost").replaceChildren();$("playlistPlayerArea").hidden=true;
}
function clear(){requestVersion++;stopPlayer();items=[];selected=-1;const scroll=$("playlistScroll");if(scroll)scroll.scrollTop=0;$("playlistRows").replaceChildren();$("playlistCount").textContent="";$("playlistSearch").value="";updateNavigation();}
function updateNavigation(){
 const find=(direction)=>{for(let i=selected+direction;i>=0&&i<items.length;i+=direction)if(validId(items[i].id)&&!items[i].unavailable)return i;return -1;};
 $("playlistPrevious").disabled=selected<0||find(-1)<0;
 $("playlistNext").disabled=selected<0||find(1)<0;
 return find;
}
function render(){
 const scroll=$("playlistScroll"),offset=scroll?.scrollTop||0;const q=$("playlistSearch").value.trim().toLocaleLowerCase(),frag=document.createDocumentFragment();let count=0;
 items.forEach((v,i)=>{
 if(q&&!([v.title,v.channel].join(" ").toLocaleLowerCase().includes(q)))return;
 count++;
 const row=node("article",undefined,"playlist-row"+(i===selected?" current":""));
 const num=node("span",String(i+1),"playlist-number"),info=node("div",undefined,"playlist-info"),title=node("strong",v.title);
 info.append(title);if(v.channel)info.append(node("small",v.channel));
 const actions=node("div",undefined,"playlist-row-actions");
 if(validId(v.id)){
 const link=node("a","YouTube ↗");link.href="https://www.youtube.com/watch?v="+v.id;link.target="_blank";link.rel="noopener noreferrer";actions.append(link);
 }
 const play=node("button",i===selected?"Ausgewählt":"▶","playlist-play");play.type="button";play.disabled=v.unavailable||!validId(v.id);play.setAttribute("aria-label","Im Player öffnen: "+v.title);play.onclick=()=>choose(i,true);actions.prepend(play);
 if(play.disabled)info.append(node("small","Nicht verfügbar"));
 row.append(num,info,actions);frag.append(row);
 });
 $("playlistRows").replaceChildren(frag);$("playlistCount").textContent=(q?count+" / ":"")+items.length+" Videos";
 if(!count)$("playlistRows").append(node("p",q?"Keine Treffer.":"Diese Playlist enthält keine sichtbaren Einträge.","settings-intro"));if(scroll)scroll.scrollTop=offset;
}
function ensureAPI(){
 if(window.YT?.Player)return Promise.resolve();
 if(apiPromise)return apiPromise;
 apiPromise=new Promise((resolve,reject)=>{
 let attempts=0;const tag=document.createElement("script");tag.src="https://www.youtube.com/iframe_api";tag.async=true;
 let timer;const fail=()=>{clearInterval(timer);tag.remove();reject(Error("YouTube-Player konnte nicht geladen werden."));};
 tag.onerror=fail;timer=setInterval(()=>{if(window.YT?.Player){clearInterval(timer);resolve();}else if(++attempts>=80)fail();},250);
 document.head.append(tag);
 }).catch(e=>{apiPromise=null;throw e;});
 return apiPromise;
}
function canPlay(){return dialog.open&&!document.hidden&&playerVisible;}
function pauseIfHidden(){if(!canPlay()&&ready)try{player.pauseVideo();}catch{}}
function next(direction,autoplay=false){const i=updateNavigation()(direction);if(i>=0)choose(i,autoplay);}
async function choose(i,playRequested=false){
 const v=items[i];if(!dialog.open||!v||!validId(v.id)||v.unavailable)return;
 selected=i;render();updateNavigation();$("playlistNow").textContent=v.title;$("playlistWatch").href="https://www.youtube.com/watch?v="+v.id;$("playlistPlayerArea").hidden=false;
 // The player remains in the fixed area above the independently scrolling playlist.
 playerStatus("Video bereitstellen …");
 if(ready&&player){try{if(playRequested&&canPlay()){player.loadVideoById(v.id);playerStatus("Wiedergabe wird gestartet …");}else{player.cueVideoById(v.id);playerStatus("Drücke Play im YouTube-Player.");}}catch{stopPlayer();return choose(i,false);}return;}
 const version=++playerVersion;
 try{
 await ensureAPI();if(version!==playerVersion||!dialog.open)return;
 if(player){try{player.destroy();}catch{}player=null;}
 const host=$("playlistPlayerHost");host.replaceChildren();const target=node("div");host.append(target);
 observer?.disconnect();if("IntersectionObserver" in window){observer=new IntersectionObserver(entries=>{playerVisible=entries.some(e=>e.isIntersecting&&e.intersectionRatio>=0.5);pauseIfHidden();},{threshold:[0,0.5,1]});observer.observe(host);}else playerVisible=true;
 player=new YT.Player(target,{width:"100%",height:"100%",videoId:v.id,playerVars:{playsinline:1,autoplay:0,controls:1,origin:location.origin},events:{
 onReady:()=>{if(version!==playerVersion||!dialog.open)return;ready=true;playerStatus("Drücke Play im YouTube-Player.");},
 onStateChange:e=>{if(version!==playerVersion||!dialog.open)return;if(e.data===1){if(!canPlay()){pauseIfHidden();return;}playerStatus("Wiedergabe über YouTube");}if(e.data===0){const following=updateNavigation()(1);if(following>=0&&canPlay()){const nv=items[following];selected=following;render();updateNavigation();$("playlistNow").textContent=nv.title;$("playlistWatch").href="https://www.youtube.com/watch?v="+nv.id;player.loadVideoById(nv.id);}else playerStatus("Wiedergabe beendet.");}},
 onError:()=>{if(version===playerVersion)playerStatus("Dieses Video kann hier nicht abgespielt werden. Öffne es direkt auf YouTube oder wähle einen anderen Song.");},
 onAutoplayBlocked:()=>{if(version===playerVersion)playerStatus("Automatische Wiedergabe blockiert. Drücke Play im Player.");}
 }});
 }catch(e){if(version===playerVersion)playerStatus(e.message+" Du kannst das Video direkt auf YouTube öffnen.");}
}
async function load(){
 clear();const api=window.RnbYT,id=$("playlistSelect").value;
 if(!api?.authorized()||!id){$("playlistReload").disabled=false;status("Bitte YouTube verbinden und eine Playlist auswählen.");return;}
 const version=++requestVersion;$("playlistReload").disabled=true;status("Playlist wird geladen …");
 try{const data=await api.readPlaylist(id);if(version!==requestVersion||!dialog.open)return;items=data;render();status("Live von YouTube · Reihenfolge wie in deiner Playlist.");}
 catch(e){if(version===requestVersion)status("Playlist konnte nicht geladen werden: "+e.message);}
 finally{if(version===requestVersion)$("playlistReload").disabled=false;}
}
function open(){
 const api=window.RnbYT;
 if(!api?.authorized()){window.openRnbSettings?.("youtube");return;}
 if(!dialog.open)dialog.showModal();
 const list=api.playlistChoices(),select=$("playlistSelect"),previous=select.value;
 select.replaceChildren();for(const p of list){const opt=node("option",p.title);opt.value=p.id;select.append(opt);}
 const preferred=list.find(p=>p.id===previous)||list.find(p=>/^r\s*&?\s*n\s*b$/i.test(p.title.trim()))||list.find(p=>p.id===api.selectedPlaylistId())||list[0];
 if(preferred)select.value=preferred.id;
 $("playlistReload").disabled=!preferred;load();
}
$("openMyPlaylist").addEventListener("click",open);
$("playlistClose").addEventListener("click",()=>dialog.close());
$("playlistReload").addEventListener("click",load);
$("playlistSelect").addEventListener("change",load);
$("playlistSearch").addEventListener("input",()=>{const scroll=$("playlistScroll");if(scroll)scroll.scrollTop=0;render();});
$("playlistPrevious").addEventListener("click",()=>next(-1));
$("playlistNext").addEventListener("click",()=>next(1));
dialog.addEventListener("close",clear);
window.addEventListener("rnb-youtube-reset",()=>{clear();if(dialog.open)dialog.close();});
document.addEventListener("visibilitychange",pauseIfHidden);
window.addEventListener("pagehide",stopPlayer);
})();

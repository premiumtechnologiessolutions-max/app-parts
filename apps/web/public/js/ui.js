import {html} from './html.js';
import {t,errorText,pick,describe,money,carName} from './i18n.js';
import {partArt,carSide} from './drawings.js';
export const $=(s,r=document)=>r.querySelector(s);
let timer;
export function toast(message,bad=false){
 const live=$('.live');live.innerHTML=html`<div class="toast ${bad?'bad':''}">${message}</div>`.s;
 clearTimeout(timer);timer=setTimeout(()=>{live.textContent='';},bad?7000:4000);
}
export function confirmBox(question,yes,no=t.back){
 return new Promise(done=>{
  const d=document.createElement('dialog');
  d.innerHTML=html`<form method="dialog"><p id="ask">${question}</p><div class="actions"><button class="btn stop" value="yes">${yes}</button><button class="btn plain" value="no" autofocus>${no}</button></div></form>`.s;
  d.setAttribute('aria-labelledby','ask');document.body.append(d);
  d.addEventListener('close',()=>{d.remove();done(d.returnValue==='yes');});d.showModal();
 });
}
// Runs an action once per press: the button stays locked until the server answers.
export async function busy(button,label,work){
 if(button.disabled)return;
 const before=button.textContent;button.disabled=true;if(label)button.textContent=label;
 try{return await work();}finally{button.disabled=false;button.textContent=before;}
}
export const fail=e=>toast(errorText(e),true);
export const plate=c=>html`<span class="body"><b>${c.nickname||carName(c)}</b><small>${c.nickname?carName(c)+' ':''}<span class="ltr">${c.year}</span></small></span>`;
export const fitTag=fit=>fit?html`<span class="fit ${fit}">${{verified:t.fits,unknown:t.unknown,incompatible:t.never}[fit]}</span>`:'';
export const partRow=p=>html`<li><a class="partrow" href="/parts/${p.id}">${partArt(p.kind)}<div><h3>${pick(p.name)}</h3><p class="small muted">${describe(p.description)}، ${p.manufacturer}</p>${fitTag(p.fit)}
 <div class="foot">${p.offers?html`<span class="small muted">${t.offersN(p.offers)}</span><span><span class="small muted">${p.offers>1?t.from:''}</span> <span class="price">${money(p.fromMinor)}</span></span>`:html`<span class="small muted">${t.noOffers}</span>`}</div></div></a></li>`;
export const empty=(title,body,action)=>html`<div class="empty"><h2>${title}</h2><p class="muted">${body}</p>${action??''}</div>`;
export const currentStep=o=>o.events.at(-1).step;
export const steps=['placed','confirmed','shipped','delivered'];
export function trip(order,rtl){
 const at=Math.max(0,steps.indexOf(currentStep(order)));
 // Reading direction decides where the drive starts; the car always faces where it is going.
 const x=i=>rtl?350-i*100:50+i*100;
 const dashes=Array.from({length:15},(_,i)=>{const dx=8+i*26,done=rtl?dx>x(at)-10:dx<x(at)-10;return html`<rect class="dash ${done?'done':''}" x="${dx}" y="77" width="15" height="3"/>`;});
 return html`<div class="trip"><svg viewBox="0 0 400 98" aria-hidden="true"><rect class="asphalt" y="64" width="400" height="28"/>${dashes}${steps.map((s,i)=>html`<rect class="post ${i<=at?'done':''}" x="${x(i)-2}" y="90" width="4" height="8"/>`)}
  <svg class="rider" x="${x(at)-46}" y="28" width="92" height="44"><g ${rtl?'':html`transform="translate(92 0) scale(-1 1)"`}>${carSide(order.body??'pickup','')}</g></svg></svg>
  <ol class="stops">${steps.map((s,i)=>html`<li class="${i<at?'done':''}" ${i===at?html`aria-current="step"`:''}>${t.step[s]}</li>`)}</ol></div>`;
}

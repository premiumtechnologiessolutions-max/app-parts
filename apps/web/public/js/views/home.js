import {html} from '../html.js';
import {store} from '../store.js';
import {api} from '../api.js';
import {t,pick} from '../i18n.js';
import {carMap,partArt} from '../drawings.js';
import {plate,currentStep,trip} from '../ui.js';
import {symptoms} from '../symptoms.js';
const face={brakes:'brake_pads',battery:'battery',suspension:'shock_absorber',lights:'headlamp',exhaust:'muffler',service:'oil_filter'};
export async function home({go}){
 const car=store.car;
 const open=(await api.orders()).find(o=>['processing','shipped'].includes(o.state));
 return {title:'App Parts',body:html`
 <section class="bay"><div class="bay-in"><div>
  ${car?html`<a class="plate" href="/garage" aria-label="${t.changeCar}">${plate(car)}</a>`:html`<a class="plate blank" href="/garage/add"><span class="body"><b>${t.addCar}</b><small>${t.addCarHint}</small></span></a>`}
  <h1>${t.ask}</h1><p>${t.askSub}</p></div>
  ${carMap({body:car?.body,href:z=>'/parts?zone='+z})}</div></section>
 <div class="wrap homegrid">
  <div class="stack"><form class="finder" role="search" action="/parts"><input class="input" name="q" type="search" maxlength="80" required aria-label="${t.search}" placeholder="${t.search}" enterkeyhint="search"><button class="btn">${t.searchGo}</button></form>
   ${open?html`<section class="section"><div class="head"><h2>${t.openOrder}</h2><a class="textlink" href="/orders/${open.id}">${t.orderDetails}</a></div>${trip(open,store.lang==='ar')}<p class="small muted">${pick(open.name)}. ${t.stepNote[currentStep(open)]}</p></section>`:''}</div>
  <section><h2>${t.symptomsTitle}</h2><p class="muted small">${t.symptomsSub}</p>
   <ul class="rows say">${symptoms.map(s=>html`<li><a href="/parts?zone=${s.zone}">${partArt(face[s.zone])}<span>${pick(s)}</span></a></li>`)}</ul></section>
 </div>`,mount(root){root.querySelector('.finder').addEventListener('submit',e=>{e.preventDefault();const q=e.target.q.value.trim();if(q)go('/parts?q='+encodeURIComponent(q));});}};
}

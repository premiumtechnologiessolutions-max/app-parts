import {html,raw} from './html.js';
import {t} from './i18n.js';

/*
 * The car map. Four silhouettes share one wheelbase, so every component keeps its place whatever you drive.
 * The nose points left: that is "forward" when you read Arabic. Artwork is flat-cut, no outlines or gradients.
 */
const bodies={
 sedan:{shell:'M26 172 C22 160 23 145 30 139 C46 130 78 125 112 122 C130 104 152 90 178 88 L222 88 C248 90 266 102 284 119 L346 124 C360 126 366 134 367 146 L368 172 Z',
  glass:['M124 121 C138 107 156 97 176 96 L190 96 L190 121 Z','M197 96 L222 96 C240 98 254 107 268 121 L197 121 Z'],handles:[200,262]},
 hatch:{shell:'M30 172 C26 160 27 145 34 139 C48 130 74 125 104 121 C122 102 144 86 172 84 L268 85 C300 87 324 98 338 118 C350 124 354 138 354 172 Z',
  glass:['M117 120 C132 104 150 93 172 92 L188 92 L188 120 Z','M195 92 L266 93 C290 95 308 104 320 120 L195 120 Z'],handles:[198,264]},
 suv:{shell:'M24 172 L24 134 C26 124 34 120 46 118 L108 112 C122 92 138 76 160 74 L326 74 C342 76 352 92 358 114 C366 120 368 130 368 172 Z',
  glass:['M121 111 C132 96 146 84 162 83 L186 83 L186 111 Z','M193 83 L256 83 L256 111 L193 111 Z','M263 83 L322 83 C332 86 339 97 344 111 L263 111 Z'],handles:[196,262]},
 pickup:{shell:'M22 172 L22 136 C24 126 32 121 44 119 L104 114 C118 94 134 78 154 76 L226 76 C236 78 242 92 246 116 L376 116 L378 172 Z',
  glass:['M117 113 C128 98 140 86 156 85 L180 85 L180 113 Z','M187 85 L222 85 C229 88 234 100 236 113 L187 113 Z'],handles:[190,236]}
};
const wheel=(x,part)=>`<g class="wheel"><circle class="tyre ${part==='tyres'?'part':''}" cx="${x}" cy="176" r="29"/><circle class="rim" cx="${x}" cy="176" r="19"/>${
 part==='brakes'
  ?`<g class="part"><circle cx="${x}" cy="176" r="16"/><path class="cut" d="M${x} 176m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0"/>${[0,60,120,180,240,300].map(a=>`<circle class="cut" cx="${(x+11*Math.cos(a*Math.PI/180)).toFixed(1)}" cy="${(176+11*Math.sin(a*Math.PI/180)).toFixed(1)}" r="1.5"/>`).join('')}<path class="caliper" d="M${x+7} 161 L${x+17} 167 L${x+17} 183 L${x+8} 187 Z"/></g>`
  :[0,72,144,216,288].map(a=>`<path class="spoke" d="M${x-3} 176 L${x-2} 159 L${x+2} 159 L${x+3} 176 Z" transform="rotate(${a} ${x} 176)"/>`).join('')+`<circle class="spoke" cx="${x}" cy="176" r="5"/>`}</g>`;
const parts={
 lights:'<path class="part" d="M27 141 C36 136 46 134 54 133 C54 142 44 149 25 150 C25 146 26 143 27 141 Z"/>',
 battery:'<g class="part"><path d="M62 137 h24 v18 h-24 Z"/><path d="M65 133 h5 v4 h-5 Z M78 133 h5 v4 h-5 Z"/><path class="cut" d="M66 145 h6 v1.8 h-6 Z M76 145 h6 v1.8 h-6 Z M78.1 142.9 h1.8 v6 h-1.8 Z"/></g>',
 service:'<g class="part"><path d="M93 131 h16 l3 4 v14 h-19 Z"/><path class="cut" d="M96 137 h1.6 v9 h-1.6 Z M100 137 h1.6 v9 h-1.6 Z M104 137 h1.6 v9 h-1.6 Z M108 137 h1.6 v9 h-1.6 Z"/></g>',
 engine:'<g class="part"><path d="M121 134 h34 v6 h7 v20 h-7 v8 h-30 v-7 h-6 v-20 h2 Z"/><path class="cut" d="M126 139 h4 v9 h-4 Z M134 139 h4 v9 h-4 Z M142 139 h4 v9 h-4 Z"/><circle class="cut" cx="137" cy="158" r="5"/><circle cx="137" cy="158" r="2.2"/></g>',
 exhaust:'<g class="part"><path d="M155 163 h30 c5 0 6 9 12 9 h50 v5 h-52 c-7 0-8-9-13-9 h-27 Z"/><path d="M240 165 h26 q5 0 5 5 v5 q0 5-5 5 h-26 q-5 0-5-5 v-5 q0-5 5-5 Z"/><path class="cut" d="M245 169 h1.8 v7 h-1.8 Z M252 169 h1.8 v7 h-1.8 Z M259 169 h1.8 v7 h-1.8 Z"/></g>',
 suspension:'<g class="part"><path d="M303 118 h10 v5 h-10 Z M306.4 122 h3.2 v34 h-3.2 Z"/>'+[125,131,137,143].map(y=>`<path d="M299 ${y+3} L317 ${y} L317 ${y+3} L299 ${y+6} Z"/>`).join('')+'</g>'
};
const front=88,rear=308;
const labels=[
 // zone, label x, row, anchor point on the part, generous touch area
 ['battery',44,'top',[74,133],[56,126,34,34]],['service',126,'top',[102,131],[90,122,26,34]],['engine',206,'top',[146,134],[118,126,46,46]],['suspension',312,'top',[308,118],[292,112,34,44]],
 ['lights',34,'low',[34,150],[14,126,42,32]],['brakes',112,'low',[88,192],[59,147,58,58]],['exhaust',212,'low',[230,177],[184,158,90,30]],['tyres',318,'low',[308,205],[279,147,58,58]]
];
export function carMap({body='sedan',active,href}){
 const b=bodies[body]??bodies.sedan;
 const zone=([id,x,row,[ax,ay],[hx,hy,hw,hh]])=>{
  const top=row==='top',y=top?34:244,name=t.zone[id];
  const w=Math.max(54,name.length*(/[a-z]/.test(name)?7.2:8.6)+22);
  const line=top?`M${x} 49 V${id==='suspension'?ay:62} L${ax} ${id==='suspension'?ay:Math.max(74,ay-26)} V${ay}`:`M${x} 226 V${ay>200?218:214} L${ax} ${ay>200?212:206} V${ay}`;
  return html`<a class="zone" data-zone="${id}" href="${href(id)}" ${active===id?raw('aria-current="true"'):''} aria-label="${name}">
   <path class="leader" d="${line}"/>${raw(parts[id]??(id==='brakes'?wheel(front,'brakes'):wheel(rear,'tyres')))}
   <rect class="hit" x="${hx}" y="${hy}" width="${hw}" height="${hh}"/><rect class="tag" x="${x-w/2}" y="${y-18}" width="${w}" height="33" rx="4"/><text x="${x}" y="${y+4}">${name}</text></a>`;
 };
 return html`<svg class="carmap" viewBox="0 0 400 266" role="group" aria-label="${t.carMap}" direction="ltr">
  <path class="road" d="M0 205 H400 V207 H0 Z"/>
  ${raw(`<path class="shell" d="${b.shell}"/>${b.glass.map(d=>`<path class="glass" d="${d}"/>`).join('')}<circle class="arch" cx="${front}" cy="176" r="34"/><circle class="arch" cx="${rear}" cy="176" r="34"/><path class="sill" d="M122 172 H274 V178 H122 Z"/>${b.handles.map(x=>`<path class="glass" d="M${x} 130 h13 v3 h-13 Z"/>`).join('')}`)}
  ${labels.map(zone)}</svg>`;
}
export function carSide(body,cls='carside'){
 const b=bodies[body]??bodies.sedan;
 return raw(`<svg class="${cls}" viewBox="14 66 372 142" aria-hidden="true"><path class="shell" d="${b.shell}"/>${b.glass.map(d=>`<path class="glass" d="${d}"/>`).join('')}${[front,rear].map(x=>`<circle class="arch" cx="${x}" cy="176" r="34"/><circle class="tyre" cx="${x}" cy="176" r="29"/><circle class="rim" cx="${x}" cy="176" r="17"/><circle class="tyre" cx="${x}" cy="176" r="5"/>`).join('')}</svg>`);
}

const holes=(cx,cy,r,n,size)=>Array.from({length:n},(_,i)=>{const a=i/n*Math.PI*2-Math.PI/2;return `<circle class="c" cx="${(cx+r*Math.cos(a)).toFixed(1)}" cy="${(cy+r*Math.sin(a)).toFixed(1)}" r="${size}"/>`;}).join('');
// a = main colour, b = secondary, h = the worn or replaced surface, c = cut-out
const art={
 brake_pads:'<path class="a" d="M14 34 C26 18 70 18 82 34 L78 58 C64 48 32 48 18 58 Z"/><path class="h" d="M21 36 C32 25 64 25 75 36 L72 50 C60 43 36 43 24 50 Z"/><path class="c" d="M46.5 27 h3 v18 h-3 Z"/><path class="b" d="M18 66 C32 56 64 56 78 66 L74 82 C62 75 34 75 22 82 Z"/>',
 brake_disc:'<circle class="a" cx="48" cy="48" r="38"/><circle class="b" cx="48" cy="48" r="19"/>'+holes(48,48,28,12,2)+holes(48,48,13,5,2.2)+'<circle class="c" cx="48" cy="48" r="6"/><path class="h" d="M70 17 L88 30 L88 62 L74 70 C80 54 80 36 70 17 Z"/>',
 battery:'<path class="a" d="M10 34 h76 v46 h-76 Z"/><path class="b" d="M10 28 h76 v9 h-76 Z"/><path class="h" d="M20 18 h12 v10 h-12 Z"/><path class="b" d="M64 18 h12 v10 h-12 Z"/><path class="c" d="M20 55 h12 v3 h-12 Z M24.5 50.5 h3 v12 h-3 Z M64 55 h12 v3 h-12 Z"/>',
 oil_filter:'<path class="a" d="M24 24 h48 v50 q0 8-8 8 h-32 q-8 0-8-8 Z"/><path class="b" d="M20 14 h56 v11 h-56 Z"/><path class="h" d="M24 40 h48 v18 h-48 Z"/><path class="c" d="M32 64 h2.5 v13 h-2.5 Z M41 64 h2.5 v13 h-2.5 Z M50 64 h2.5 v13 h-2.5 Z M59 64 h2.5 v13 h-2.5 Z"/>',
 air_filter:'<path class="b" d="M8 24 h80 v50 h-80 Z"/><path class="h" d="M15 31 h66 v36 h-66 Z"/>'+Array.from({length:9},(_,i)=>`<path class="a" d="M${18+i*7} 31 h3 v36 h-3 Z"/>`).join(''),
 spark_plug:'<path class="b" d="M43 6 h10 v10 h-10 Z"/><path class="c0" d="M41 16 h14 l3 24 h-20 Z"/><path class="a" d="M32 40 h32 v13 h-32 Z M38 53 h20 v22 h-20 Z"/><path class="c" d="M38 57 h20 v2 h-20 Z M38 62 h20 v2 h-20 Z M38 67 h20 v2 h-20 Z"/><path class="h" d="M46 75 h4 v7 h-4 Z M54 75 h4 v13 h-13 v-3.500 h9 Z"/>',
 drive_belt:'<path class="a" fill-rule="evenodd" d="M28 12 a22 22 0 0 1 21 16 L73 45 a21 21 0 1 1-26 32 L13 50 a22 22 0 0 1 15-38 Z M28 19 a15 15 0 0 0-10 26 L50 71 a14 14 0 1 0 18-20 L43 33 a15 15 0 0 0-15-14 Z"/><circle class="b" cx="28" cy="34" r="12"/><circle class="b" cx="61" cy="62" r="11"/><circle class="c" cx="28" cy="34" r="4"/><circle class="c" cx="61" cy="62" r="4"/><path class="h" d="M45 25 L50 28 L73 45 L68 51 L43 33 Z"/>',
 headlamp:'<path class="a" d="M8 44 C22 24 58 18 88 24 L84 62 C62 74 30 74 12 64 Z"/><circle class="b" cx="60" cy="46" r="16"/><circle class="h" cx="60" cy="46" r="10"/><path class="c0" d="M16 48 C24 36 32 32 40 30 L38 60 C28 60 20 58 16 56 Z"/>',
 shock_absorber:'<path class="b" d="M40 5 h16 v8 h-16 Z M45 13 h6 v24 h-6 Z"/><path class="a" d="M38 42 h20 v38 h-20 Z M41 82 h14 v10 h-14 Z"/>'+[18,28,38,48,58].map(y=>`<path class="h" d="M28 ${y+6} L68 ${y} L68 ${y+5} L28 ${y+11} Z"/>`).join('')+'<path class="b" d="M26 13 h44 v4 h-44 Z M26 70 h44 v5 h-44 Z"/>',
 tyre:'<circle class="a" cx="48" cy="48" r="40"/>'+Array.from({length:20},(_,i)=>`<path class="c" d="M47 7 h2 v7 h-2 Z" transform="rotate(${i*18} 48 48)"/>`).join('')+'<circle class="c0" cx="48" cy="48" r="24"/>'+[0,72,144,216,288].map(a=>`<path class="b" d="M44 48 L45 26 h6 L52 48 Z" transform="rotate(${a} 48 48)"/>`).join('')+'<circle class="h" cx="48" cy="48" r="7"/>',
 muffler:'<path class="b" d="M4 40 h20 v8 h-20 Z M72 52 h20 v9 h-20 Z"/><path class="a" d="M28 30 h40 q10 0 10 10 v18 q0 10-10 10 h-40 q-10 0-10-10 v-18 q0-10 10-10 Z"/><path class="c" d="M28 36 h2.500 v26 h-2.500 Z M66 36 h2.500 v26 h-2.500 Z"/><path class="h" d="M37 43 h23 v12 h-23 Z"/>'
};
export const partArt=kind=>raw(`<svg class="art" viewBox="0 0 96 96" aria-hidden="true">${art[kind]??art.oil_filter}</svg>`);

const icons={
 home:'<path d="M3 15 C3 12 5 11 8 10.500 C10 7.500 12 6.500 14.500 6.500 H17 C19 6.500 20 8 21 10.500 C22 11 22 12.500 22 15.500 H20.300 A2.800 2.800 0 0 0 14.700 15.500 H9.800 A2.800 2.800 0 0 0 4.200 15.500 H3 Z"/><circle cx="7" cy="16" r="2"/><circle cx="17.500" cy="16" r="2"/>',
 parts:'<path fill-rule="evenodd" d="M12 3 L19.800 7.500 V16.500 L12 21 L4.200 16.500 V7.500 Z M12 8 A4 4 0 1 0 12 16 A4 4 0 1 0 12 8 Z"/>',
 orders:'<path d="M3 6 H14 V16 H11.500 A2.600 2.600 0 0 0 6.300 16 H3 Z M15.500 9 H19 L22 12.500 V16 H20.200 A2.600 2.600 0 0 0 15.500 14.800 Z"/><circle cx="8.900" cy="16.800" r="1.900"/><circle cx="17.700" cy="16.800" r="1.900"/>',
 garage:'<path fill-rule="evenodd" d="M12 3 L22 8.500 V21 H19 V11 H5 V21 H2 V8.500 Z M7 13 H17 V15 H7 Z M7 16.500 H17 V18.500 H7 Z"/>',
 triangle:'<path fill-rule="evenodd" d="M12 2.500 L23 21.500 H1 Z M12 9 L17 17.800 H7 Z"/>'
};
export const icon=name=>raw(`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`);
export const logo=raw('<svg class="logo" viewBox="0 0 158 40" role="img" aria-label="App Parts"><rect class="frame" width="158" height="40" rx="6"/><rect class="face" x="2.500" y="2.500" width="153" height="35" rx="4"/><path class="strip" d="M6.500 2.500 H28 V37.500 H6.500 A4 4 0 0 1 2.500 33.500 V6.500 A4 4 0 0 1 6.500 2.500 Z"/><path class="nut" fill-rule="evenodd" d="M15.200 12 L22.200 16 V24 L15.200 28 L8.200 24 V16 Z M15.200 16.600 A3.400 3.400 0 1 0 15.200 23.400 A3.400 3.400 0 1 0 15.200 16.600 Z"/><circle class="frame" cx="35" cy="20" r="1.8"/><circle class="frame" cx="149" cy="20" r="1.8"/><text x="92" y="28">App Parts</text></svg>');

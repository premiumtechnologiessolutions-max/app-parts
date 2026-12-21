const base=new URL('../packages/assets/',import.meta.url);
const el=id=>document.getElementById(id);
const labels={
 en:{market:'LEBANON COLLECTION',title:'Built around your car.',lead:'Explore vehicles and automotive components.',searchLabel:'Search collection',placeholder:'Make, model or part',notice:'Visual candidates for review. Not OEM images, inventory or fitment evidence.',back:'Return to customer prototype',lebanon:'Lebanon models',vehicles:'Body styles',parts:'Parts',models:'3D assemblies',brand:'Brand assets',all:'All',download:'Download image',glb:'Download GLB',candidate:'Illustrative candidate',model:'Original 3D geometry',match:'Matching assets',error:'The visual collection could not load.'},
 ar:{market:'مجموعة لبنان',title:'صُمّم لسيارتك.',lead:'استكشف السيارات ومكوّناتها.',searchLabel:'ابحث في المجموعة',placeholder:'الشركة، الطراز أو القطعة',notice:'صور توضيحية قيد المراجعة، وليست صور المصنع أو دليلاً على المخزون أو توافق القطع.',back:'العودة إلى النموذج التجريبي',lebanon:'سيارات لبنان',vehicles:'فئات السيارات',parts:'القطع',models:'مجسّمات ثلاثية الأبعاد',brand:'هوية التطبيق',all:'الكل',download:'تنزيل الصورة',glb:'تنزيل المجسّم GLB',candidate:'صورة توضيحية',model:'مجسّم ثلاثي الأبعاد أصلي',match:'عناصر مطابقة',error:'تعذّر تحميل المجموعة البصرية.'}
};
let locale='en',filter='lebanon',assets,collection;
const groups=['lebanon','vehicles','parts','models','brand','all'];
function link(asset,text){const a=document.createElement('a');a.href=new URL(asset.path,base).href;a.download='';a.textContent=text;return a}
function render(){
 const l=labels[locale];document.documentElement.lang=locale;document.documentElement.dir=locale==='ar'?'rtl':'ltr';
 for(const [id,value] of [['market',l.market],['title',l.title],['lead',l.lead],['notice',l.notice],['search-label',l.searchLabel],['back',l.back]])el(id).textContent=value;
 el('search').placeholder=l.placeholder;el('locale').textContent=locale==='ar'?'English':'العربية';el('locale').lang=locale==='ar'?'en':'ar';
 el('filters').replaceChildren(...groups.map(group=>{const b=document.createElement('button');b.type='button';b.textContent=l[group];b.dataset.group=group;b.setAttribute('aria-pressed',String(filter===group));b.addEventListener('click',()=>{filter=group;render();el('filters').querySelector('[aria-pressed=true]').focus()});return b}));
 const query=el('search').value.toLocaleLowerCase().trim();const items=collection.filter(i=>(filter==='all'||i.group===filter)&&(!query||[i.en,i.ar,...(i.keywords??[])].join(' ').toLocaleLowerCase().includes(query)));
 el('status').textContent=items.length+' · '+l.match;
 el('cards').replaceChildren(...items.map(item=>{
  const image=assets.get(item.image);const card=document.createElement('article');card.className='asset-card';card.dataset.group=item.group;
  const img=document.createElement('img');img.src=new URL(image.path,base).href;img.alt=item[locale];img.width=image.width;img.height=image.height;img.loading='lazy';
  const body=document.createElement('section'),h=document.createElement('h2'),p=document.createElement('p'),downloads=document.createElement('div');
  h.textContent=item[locale];p.textContent=item.model?l.model:l.candidate;downloads.className='downloads';downloads.append(link(image,l.download));if(item.model)downloads.append(link(assets.get(item.model),l.glb));body.append(h,p,downloads);card.append(img,body);return card;
 }));
}
try{
 const [m,c]=await Promise.all(['manifest.json','visual-collection.json'].map(async name=>{const r=await fetch(new URL(name,base));if(!r.ok)throw Error(name);return r.json()}));
 assets=new Map(m.assets.map(a=>[a.id,a]));collection=c.items;
 el('locale').addEventListener('click',()=>{locale=locale==='en'?'ar':'en';render()});el('search').addEventListener('input',render);render();
}catch{el('status').textContent=labels[locale].error}

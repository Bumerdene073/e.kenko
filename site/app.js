
const sb = supabase.createClient(
  window.KENKO_SUPABASE.url,
  window.KENKO_SUPABASE.key
);

const money = n => new Intl.NumberFormat('mn-MN').format(Number(n || 0)) + '₮';
function prescriptionLabel(type){
  if(type==='OTC') return 'ЖОРГҮЙ';
  if(type==='RX') return 'ЖОРООР ОЛГОНО';
  return '';
}
let products = [];
// Store display order: waters → jellies → vitamins/supplements → medicines → other goods → beauty last.
const RANK_MEDICINE = ['Эм, бэлдмэл','Тарилга, дуслын шингэн','Эмнэлгийн тэжээл','Өтгөн хаталтын эсрэг туулгах эм'];
const RANK_BEAUTY = ['Гоо сайхан','Гоо сайхан, эрүүл мэндийн нэмэлт'];
const RANK_OTHER = ['Амны хөндийн арчилгаа','Ээж ба хүүхэд','Алчуур','Үс арчилгаа'];
function categoryRank(cat){
  if(cat === 'Эрдэст ус, желли') return 1;
  if(RANK_BEAUTY.includes(cat)) return 6;
  if(RANK_MEDICINE.includes(cat)) return 4;
  if(RANK_OTHER.includes(cat)) return 5;
  return 3; // vitamins & supplements
}
function productRank(p){
  const r = categoryRank(p.category || '');
  if(r === 1) return /jelly|желли/i.test(p.name || '') ? 2 : 1;
  return r;
}
function byStoreOrder(a,b){
  return productRank(a) - productRank(b) || String(b.created_at||'').localeCompare(String(a.created_at||''));
}
let storeCategories = [];
let cart = Kenko.readCart();

async function loadStoreSettings(){
  const { data, error } = await sb
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if(error){
    console.warn('Settings:', error.message);
    return;
  }

  if(data.logo_url){
    document.querySelectorAll('[data-logo-img]').forEach(img => {
      img.src = data.logo_url;
      img.style.display = 'block';
    });
    document.querySelectorAll('[data-logo-text]').forEach(el => el.style.display = 'none');
  }

  const announcement=document.querySelector('[data-announcement]');
  if(announcement && data.announcement_text) announcement.textContent=data.announcement_text;

  const heroTitle=document.querySelector('[data-hero-title]');
  const heroSubtitle=document.querySelector('[data-hero-subtitle]');
  const heroButton=document.querySelector('[data-hero-button]');
  const hero=document.querySelector('.hero-card');

  if(heroTitle && data.hero_title) heroTitle.textContent=data.hero_title;
  if(heroSubtitle && data.hero_subtitle) heroSubtitle.textContent=data.hero_subtitle;

  if(heroButton){
    if(data.hero_button_text) heroButton.textContent=data.hero_button_text;
    if(data.hero_button_link) heroButton.href=Kenko.url(data.hero_button_link);
  }

  if(hero && data.hero_image_url){
    hero.style.backgroundImage=`linear-gradient(rgba(255,255,255,.08),rgba(255,255,255,.08)), url("${data.hero_image_url}")`;
    hero.style.backgroundSize='cover';
    hero.style.backgroundPosition='center';
  }

  const promoSection=document.querySelector('#promoBanner');
  const promoCard=document.querySelector('.promo-banner-card');
  const promoTitle=document.querySelector('[data-promo-title]');
  const promoSubtitle=document.querySelector('[data-promo-subtitle]');
  const promoButton=document.querySelector('[data-promo-button]');

  const hasPromo=data.promo_banner_title || data.promo_banner_subtitle || data.promo_banner_image_url;
  if(promoSection && hasPromo){
    promoSection.style.display='block';
    if(promoTitle) promoTitle.textContent=data.promo_banner_title||'';
    if(promoSubtitle) promoSubtitle.textContent=data.promo_banner_subtitle||'';
    if(promoCard && data.promo_banner_image_url){
      // Show the whole banner image (no cropping): a real <img> keeps its own aspect ratio.
      const img=document.createElement('img');
      img.className='promo-img';img.alt=data.promo_banner_title||'KENKŌ';img.decoding='async';
      img.src=Kenko.url(data.promo_banner_image_url,'');
      promoCard.classList.add('has-img');
      promoCard.prepend(img);
    }
    if(promoCard && !(data.promo_banner_title||data.promo_banner_subtitle||data.promo_banner_button_text)) promoCard.classList.add('no-text');
    if(promoButton && data.promo_banner_button_text){
      promoButton.textContent=data.promo_banner_button_text;
      promoButton.href=Kenko.url(data.promo_banner_button_link);
      promoButton.style.display='inline-flex';
    }
  }

  const footerText=document.querySelector('[data-footer-text]');
  if(footerText && data.footer_text) footerText.textContent=data.footer_text;
}

async function loadMenu(){
  const { data, error } = await sb
    .from('menu_items')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', {ascending:true})
    .order('id', {ascending:true});

  if(error){
    console.warn('Menu:', error.message);
    return;
  }

  const nav=document.querySelector('#mainNav');
  if(!nav) return;
  nav.innerHTML=(data||[]).map(item=>
    `<a href="${Kenko.escape(categoryMenuLink(item.link))}">${Kenko.escape(item.label)}</a>`
  ).join('');
}

function categoryMenuLink(value){
  const link=String(value || '#shop').trim();
  const category=storeCategories.find(c=>[c.slug,'/'+c.slug,encodeURIComponent(c.slug),'/'+encodeURIComponent(c.slug)].includes(link));
  return category ? `index.html?category=${encodeURIComponent(category.name)}#shop` : Kenko.url(link);
}

async function loadCategories(){
  const { data, error } = await sb
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', {ascending:true})
    .order('name', {ascending:true});

  if(error){
    console.warn('Categories:', error.message);
    return;
  }
  storeCategories=(data||[]).slice().sort((a,b)=>categoryRank(a.name)-categoryRank(b.name)||(a.sort_order??0)-(b.sort_order??0)||a.name.localeCompare(b.name));

  const select = document.querySelector('#category');
  if(select){
    select.innerHTML = '<option value="">Бүх ангилал</option>' +
      (data || []).map(c => `<option value="${Kenko.escape(c.name)}">${Kenko.escape(c.name)}</option>`).join('');
  }

  renderCategoryChips();
}

function renderCategoryChips(){
  // Categories are shown as a dropdown (like the sort menu): only categories with products, with counts.
  const select = document.querySelector('#category');
  if(!select) return;
  const current = select.value || '';
  const counts = new Map();
  products.forEach(p => { if(p.category) counts.set(p.category, (counts.get(p.category) || 0) + 1); });
  const named = storeCategories.map(c => c.name).filter(name => !products.length || counts.has(name) || name === current);
  const label = (name, n) => products.length ? `${name} (${n})` : name;
  select.replaceChildren(
    new Option(label('Бүх ангилал', products.length), ''),
    ...named.map(name => new Option(label(name, counts.get(name) || 0), name))
  );
  select.value = named.includes(current) ? current : '';
  Kenko.categoryMenu({categories: storeCategories, counts, total: products.length, current: select.value,
    onPick: name => { setCategoryFilter(name); document.querySelector('#shop')?.scrollIntoView({behavior:'smooth'}); }});
}

function setCategoryFilter(name){
  const select = document.querySelector('#category');
  if(select){
    select.value = name;
    applyFilters();
    renderCategoryChips();
  }
}

async function loadProducts(){
  const { data, error } = await sb
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('created_at', {ascending:false});

  if(error){
    console.error(error);
    const root = document.querySelector('#productGrid');
    if(root) root.innerHTML = '<p>Бүтээгдэхүүн ачааллахад алдаа гарлаа.</p>';
    return;
  }

  products = (data || []).sort(byStoreOrder);
  renderProducts(products);
  renderCategoryChips();
  renderCart();
}

function renderProducts(list){
  const root = document.querySelector('#productGrid');
  if(!root) return;

  if(!list.length){
    const count = document.querySelector('#productCount');
    if(count) count.textContent = '';
    root.innerHTML = products.length
      ? '<p class="empty-note">Тохирох бүтээгдэхүүн олдсонгүй.</p>'
      : '<p class="empty-note">Одоогоор бүтээгдэхүүн оруулаагүй байна.</p>';
    return;
  }

  const count = document.querySelector('#productCount');
  if(count) count.textContent = list.length + ' бүтээгдэхүүн';

  root.innerHTML = list.map((p, i) => `
    <article class="card">
      ${p.badge ? `<span class="badge">${Kenko.escape(p.badge)}</span>`:''}
      <a class="product-image" href="product.html?id=${encodeURIComponent(p.id)}">
        <img src="${Kenko.escape(Kenko.url(p.image_url, 'assets/product-1.svg'))}" alt="${Kenko.escape(p.name)}" width="400" height="500" ${Kenko.imgAttrs(i)} onload="this.classList.add('loaded')" onerror="this.classList.add('loaded')">
        ${prescriptionLabel(p.prescription_type) ? `<span class="prescription-badge ${p.prescription_type==='RX'?'rx':'otc'}">${prescriptionLabel(p.prescription_type)}</span>` : ''}
      </a>
      <div class="meta">
        <div class="brand">${Kenko.escape(p.brand || '')}</div>
        <div class="product-name">
          <a href="product.html?id=${encodeURIComponent(p.id)}">${Kenko.escape(p.name)}</a>
        </div>
        <div class="price">
          ${p.sale_price != null ? `<span class="sale">${money(p.sale_price)}</span><span class="old">${money(p.price)}</span>` : money(p.price)}
        </div>
        <button class="add" onclick="addToCart('${p.id}')">Сагсанд нэмэх</button>
      </div>
    </article>
  `).join('');
}

function saveCart(){
  localStorage.setItem('kenko_cart', JSON.stringify(cart));
  renderCart();
}
function addToCart(id){
  const p=products.find(x=>String(x.id)===String(id));
  if(!p)return;
  const found=cart.find(x=>String(x.id)===String(id));
  if(found)found.qty++;else cart.push({id:p.id,qty:1});
  saveCart();
  showToast(p.name);
}
let toastTimer;
function showToast(name){
  let t=document.querySelector('#toast');
  if(!t){
    t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');
    document.body.append(t);
  }
  t.innerHTML=`<span class="toast-check" aria-hidden="true">✓</span><span class="toast-text"><b>Сагсанд нэмэгдлээ</b><small>${Kenko.escape(name)}</small></span><button type="button" class="toast-btn">Сагс харах</button>`;
  t.querySelector('.toast-btn').onclick=()=>{t.classList.remove('show');openCart();};
  requestAnimationFrame(()=>t.classList.add('show'));
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3200);
}
const MIN_ORDER=100000;
function renderMinOrder(total){
  const box=document.querySelector('#cartMin');
  if(!box)return;
  if(!cart.length){box.hidden=true;return;}
  box.hidden=false;
  const left=Math.max(0,MIN_ORDER-total);
  const pct=Math.min(100,Math.round(total/MIN_ORDER*100));
  box.innerHTML=left>0
    ? `<span>Захиалгын доод дүн хүртэл <b>${money(left)}</b> дутуу</span><div class="min-bar"><i style="width:${pct}%"></i></div>`
    : `<span class="ok">✓ Захиалга илгээх боломжтой</span><div class="min-bar done"><i style="width:100%"></i></div>`;
}
function renderCartBar(count,total){
  const bar=document.querySelector('#cartBar');
  if(!bar)return;
  bar.hidden=!count;
  bar.querySelector('[data-bar-count]').textContent=count+' бараа';
  bar.querySelector('[data-bar-total]').textContent=money(total);
}
function changeCartQty(id,delta){
  const item=cart.find(x=>String(x.id)===String(id));
  if(!item)return;
  item.qty+=delta;
  if(item.qty<=0)cart=cart.filter(x=>String(x.id)!==String(id));
  saveCart();
}
function removeFromCart(id){
  cart=cart.filter(x=>String(x.id)!==String(id));
  saveCart();
}
function renderCart(){
  const count=cart.reduce((a,b)=>a+b.qty,0);
  document.querySelectorAll('[data-cart-count]').forEach(el=>el.textContent=count);
  const root=document.querySelector('#cartItems');
  if(!root)return;
  const total=cart.reduce((sum,i)=>{const p=products.find(x=>String(x.id)===String(i.id));return sum+(p?Number(p.sale_price??p.price??0)*i.qty:0);},0);
  const totalEl=document.querySelector('#cartTotal');
  if(totalEl) totalEl.textContent=money(total);
  renderMinOrder(total);
  renderCartBar(count,total);
  if(!cart.length){root.innerHTML='<p class="empty-note">Таны сагс хоосон байна.</p>';return;}
  root.innerHTML=cart.map(i=>{
    const p=products.find(x=>String(x.id)===String(i.id));
    if(!p)return '';
    const price=Number(p.sale_price??p.price??0);
    return `<div class="cart-item">
      <img src="${Kenko.escape(Kenko.url(p.image_url, 'assets/product-1.svg'))}" alt="" loading="lazy" decoding="async">
      <div class="cart-item-main">
        <b>${Kenko.escape(p.name)}</b>
        <div class="cart-unit-price">${money(price)}</div>
        <div class="cart-qty-controls">
          <button type="button" onclick="changeCartQty('${p.id}',-1)">−</button>
          <span>${i.qty}</span>
          <button type="button" onclick="changeCartQty('${p.id}',1)">+</button>
        </div>
        <button type="button" class="cart-remove" onclick="removeFromCart('${p.id}')">Устгах</button>
      </div>
      <div class="cart-line-total">${money(price*i.qty)}</div>
    </div>`;
  }).join('');
}

function openCart(){ document.querySelector('#cartDrawer')?.classList.add('open'); document.body.classList.add('cart-open'); }
function closeCart(){ document.querySelector('#cartDrawer')?.classList.remove('open'); document.body.classList.remove('cart-open'); }
document.addEventListener('keydown', e => { if(e.key === 'Escape') closeCart(); });

function applyFilters(){
  const q = (document.querySelector('#search')?.value || '').toLowerCase();
  const cat = document.querySelector('#category')?.value || '';
  const sort = document.querySelector('#sort')?.value || 'featured';

  let list = products.filter(p =>
    (!cat || p.category === cat) &&
    (!q || ((p.name || '') + ' ' + (p.brand || '')).toLowerCase().includes(q))
  );

  if(sort === 'featured') list.sort(byStoreOrder);
  if(sort === 'new') list.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  if(sort === 'price-asc') list.sort((a,b)=>(a.sale_price??a.price??0)-(b.sale_price??b.price??0));
  if(sort === 'price-desc') list.sort((a,b)=>(b.sale_price??b.price??0)-(a.sale_price??a.price??0));
  if(sort === 'name') list.sort((a,b)=>(a.name||'').localeCompare(b.name||''));

  renderProducts(list);
}

document.addEventListener('DOMContentLoaded', async ()=>{
  await Promise.all([loadStoreSettings(), loadCategories(), loadProducts()]);
  await loadMenu();
  const requestedCategory=new URLSearchParams(location.search).get('category');
  let routeSlug='';
  try{routeSlug=decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g,'');}catch{}
  const category=storeCategories.find(c=>c.name===requestedCategory || c.slug===routeSlug);
  if(category){
    const select=document.querySelector('#category');
    if(select) select.value=category.name;
    applyFilters();
    renderCategoryChips();
  }
  const year=document.querySelector('#year');
  if(year) year.textContent=new Date().getFullYear();
  document.querySelector('#category')?.addEventListener('change', renderCategoryChips);
  ['search','category','sort'].forEach(id => {
    document.querySelector('#'+id)?.addEventListener('input', applyFilters);
  });
});

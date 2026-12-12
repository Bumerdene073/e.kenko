const fs=require('fs'),path=require('path'),http=require('http'),vm=require('vm'),assert=require('assert');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../site');
for(const name of fs.readdirSync(root)){
 if(name.endsWith('.js'))new vm.Script(fs.readFileSync(path.join(root,name),'utf8'),{filename:name});
 if(name.endsWith('.html'))for(const m of fs.readFileSync(path.join(root,name),'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1],{filename:name});
}
console.log('PASS JavaScript syntax: all external and inline scripts');
const fixture={
 products:[{id:1,slug:'test',name:'Туршилтын витамин',brand:'Hada Labo',category:'Витамин',price:60000,sale_price:50000,prescription_type:'OTC',is_active:true,stock:20,created_at:'2026-10-13',image_url:'assets/product-1.svg'},
 {id:2,slug:'rx',name:'Жортой бүтээгдэхүүн',brand:'Mixed Brand',category:'Витамин',price:5000,prescription_type:'RX',is_active:true,stock:10},
 {id:3,slug:'hidden',name:'Нууц',brand:'Brand',category:'Нууц ангилал',price:4000,is_active:false}],
 categories:[{id:1,name:'Витамин',slug:'vitamin',sort_order:1,is_active:true},{id:2,name:'Нууц ангилал',slug:'hidden',sort_order:2,is_active:false}],
 menu_items:[{id:1,label:'Бүтээгдэхүүн',link:'#shop',sort_order:1,is_active:true}],
 store_settings:[{id:1,bank_name:'Туршилтын банк',account_name:'KENKO',account_number:'123',qpay_qr_url:'assets/product-1.svg'}],
 orders:[{id:42,customer_name:'Тест',phone:'99999999',total_amount:16000,order_status:'new',payment_status:'pending',created_at:'2026-10-13',order_items:[{product_name:'Витамин',quantity:2,line_total:16000}]}]
};
function init({fixture,admin,session,cart}){
 window.testDB=JSON.parse(JSON.stringify(fixture));window.testWrites=[];window.testRPC=[];
 if(cart!==undefined)localStorage.setItem('kenko_cart',typeof cart==='string'?cart:JSON.stringify(cart));
 window.supabase={createClient(){return {
 auth:{getSession:async()=>({data:{session:session?{user:{id:'test'}}:null}}),signInWithPassword:async()=>({error:null}),signOut:async()=>({error:null})},
 rpc:async(name,args)=>{window.testRPC.push({name,args});if(name==='kenko_is_admin')return{data:admin,error:null};await new Promise(r=>setTimeout(r,100));return window.testFail?{error:{message:'TEST RPC FAILURE'}}:{data:43,error:null};},
 from(table){let filters=[],mode='select',payload,single=false;const q={
 select(){return q},order(){return q},limit(){return q},eq(k,v){filters.push(row=>String(row[k])===String(v));return q},in(k,vs){filters.push(row=>vs.map(String).includes(String(row[k])));return q},single(){single=true;return q},
 insert(p){mode='insert';payload=p;return q},update(p){mode='update';payload=p;return q},delete(){mode='delete';return q},
 then(resolve,reject){return Promise.resolve().then(()=>{
 let rows=(window.testDB[table]||[]).filter(row=>filters.every(f=>f(row)));
 if(mode!=='select'){window.testWrites.push({table,mode,payload});if(mode==='update')rows.forEach(r=>Object.assign(r,payload));if(mode==='insert'){const row={...payload,id:99};window.testDB[table].push(row);rows=[row];}if(mode==='delete')window.testDB[table]=window.testDB[table].filter(r=>!rows.includes(r));}
 return{data:single?rows[0]:rows,error:null};
 }).then(resolve,reject)}
 };return q;},storage:{from(){return {upload:async()=>({error:null}),getPublicUrl:()=>({data:{publicUrl:'assets/product-1.svg'}})}}}
 };}};
}
const server=http.createServer((req,res)=>{
 const file=path.join(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\//,'')||'index.html');
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html');res.end(data)});
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
 const browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
 async function page(file,opts={}){
 const context=await browser.newContext({viewport:opts.mobile?{width:390,height:844}:{width:1440,height:1000}});
 await context.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({contentType:'text/javascript',body:''}));
 await context.addInitScript(init,{fixture,admin:!!opts.admin,session:!!opts.session,cart:opts.cart});
 const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url+'/'+file);return p;
 }
 const home=await page('index.html');await home.waitForSelector('.card');
 assert.equal(await home.locator('.brand').first().textContent(),'Hada Labo');assert.equal(await home.locator('.brand').first().evaluate(e=>getComputedStyle(e).textTransform),'none');
 assert(!(await home.locator('body').textContent()).includes('Cloud database-аас автоматаар'));
 assert.equal(await home.locator('.prescription-badge').allTextContents().then(x=>x.join('|')),'ЖОРГҮЙ|ЖОРООР ОЛГОНО');
 await home.locator('.add').first().click();await home.locator('.cart-qty-controls button').last().click();assert.equal(await home.locator('.cart-qty-controls span').textContent(),'2');
 await home.locator('.cart-qty-controls button').first().click();assert.equal(await home.locator('.cart-qty-controls span').textContent(),'1');await home.locator('.cart-remove').click();assert((await home.locator('#cartItems').textContent()).includes('хоосон'));
 await home.locator('#search').fill('жортой');assert.equal(await home.locator('.card').count(),1);
 console.log('PASS homepage cleanup, brand case, OTC/RX badges, search, cart +/−/remove');
 const detail=await page('product.html?id=2',{mobile:true});await detail.waitForFunction(()=>document.getElementById('pName').textContent);
 assert.equal(await detail.locator('#pBrand').evaluate(e=>getComputedStyle(e).textTransform),'none');assert.equal(await detail.locator('#pPrescriptionBadge').textContent(),'ЖОРООР ОЛГОНО');
 const mobile=await page('index.html',{mobile:true});await mobile.waitForSelector('.card');assert(await mobile.locator('#mainNav').isVisible());
 assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await mobile.screenshot({path:path.join(__dirname,'mobile-home.png'),fullPage:true});
 console.log('PASS mobile navigation, 390px layout, detail brand case and RX badge');
 const checkout=await page('checkout.html',{cart:[{id:1,qty:2}],mobile:true});await checkout.waitForFunction(()=>document.getElementById('checkoutTotal').textContent.includes('100'));
 await checkout.locator('#customerName').fill('Тест');await checkout.locator('#phone').fill('99999999');
 await checkout.locator('#checkoutForm').evaluate(f=>{f.requestSubmit();f.requestSubmit()});await checkout.waitForSelector('#successBox',{state:'visible'});
 const calls=await checkout.evaluate(()=>testRPC.filter(x=>x.name==='kenko_create_order'));assert.equal(calls.length,1);assert.deepEqual(calls[0].args.p_items,[{product_id:'1',quantity:2}]);assert(!('total_amount' in calls[0].args));assert.equal(await checkout.evaluate(()=>localStorage.getItem('kenko_cart')),null);
 const failed=await page('checkout.html',{cart:[{id:1,qty:2}]});await failed.waitForFunction(()=>document.getElementById('checkoutTotal').textContent.includes('100'));
 await failed.evaluate(()=>window.testFail=true);await failed.locator('#customerName').fill('Тест');await failed.locator('#phone').fill('99999999');await failed.locator('[type=submit]').click();await failed.waitForFunction(()=>document.getElementById('checkoutMsg').textContent==='TEST RPC FAILURE');assert(await failed.evaluate(()=>localStorage.getItem('kenko_cart')!==null));assert(!await failed.locator('[type=submit]').isDisabled());
 const stale=await page('checkout.html',{cart:[{id:888,qty:1}]});await stale.waitForSelector('.cart-remove');assert((await stale.locator('#checkoutItems').textContent()).includes('худалдаалагдахгүй'));
 const low=await page('checkout.html',{cart:[{id:1,qty:1}]});await low.waitForSelector('#checkoutItems b');assert(!await low.locator('[type=submit]').isEnabled());assert((await low.locator('#minimumOrderMessage').textContent()).includes('50,000'));await low.locator('#checkoutForm').evaluate(f=>f.dispatchEvent(new Event('submit',{cancelable:true})));assert.equal(await low.evaluate(()=>testRPC.filter(r=>r.name==='kenko_create_order').length),0);await low.locator('.cart-qty-controls button').last().click();assert(await low.locator('[type=submit]').isEnabled());assert((await low.locator('#checkoutTotal').textContent()).includes('100,000'));await low.locator('.cart-qty-controls button').first().click();assert(!await low.locator('[type=submit]').isEnabled());
 console.log('PASS minimum order: below 100,000 blocked, exactly 100,000 enabled, decrement blocks again');
 const broken=await page('index.html',{cart:'{bad json'});await broken.waitForSelector('.card');assert.equal(await broken.locator('[data-cart-count]').textContent(),'0');
 console.log('PASS checkout RPC payload, double-submit guard, success clears cart, error preserves cart, unavailable item, invalid stored cart');
 const admin=await page('admin.html',{admin:true,session:true});await admin.waitForSelector('#adminView',{state:'visible'});await admin.waitForFunction(()=>window._products?.length===3);
 await admin.evaluate(()=>editProduct(3));assert.equal(await admin.locator('#category').inputValue(),'Нууц ангилал');await admin.evaluate(()=>editProduct(1));assert.equal(await admin.locator('#prescriptionType').inputValue(),'OTC');
 await admin.locator('#prescriptionType').selectOption('RX');await admin.locator('#brand').fill('Mixed Case Brand');await admin.locator('#productForm').evaluate(f=>f.requestSubmit());await admin.waitForFunction(()=>testWrites.some(w=>w.table==='products'));const write=await admin.evaluate(()=>testWrites.find(w=>w.table==='products'));assert.equal(write.payload.prescription_type,'RX');assert.equal(write.payload.brand,'Mixed Case Brand');
 await admin.locator('#categoryName').fill('Тест ангилал');await admin.locator('#categorySlug').fill('test-category');await admin.locator('#categoryForm').evaluate(f=>f.requestSubmit());await admin.waitForFunction(()=>testWrites.some(w=>w.table==='categories'&&w.mode==='insert'));
 await admin.evaluate(()=>editCategory(99));await admin.locator('#categoryName').fill('Шинэ нэр');await admin.locator('#categoryForm').evaluate(f=>f.requestSubmit());await admin.waitForFunction(()=>testWrites.some(w=>w.table==='categories'&&w.mode==='update'));await admin.evaluate(()=>deleteCategory(99));await admin.waitForFunction(()=>testWrites.some(w=>w.table==='categories'&&w.mode==='delete'));
 await admin.locator('#menuLabel').fill('Шинэ цэс');await admin.locator('#menuLink').fill('#shop');await admin.locator('#menuForm').evaluate(f=>f.requestSubmit());await admin.waitForFunction(()=>testWrites.some(w=>w.table==='menu_items'&&w.mode==='insert'));await admin.evaluate(()=>editMenuItem(99));await admin.locator('#menuLabel').fill('Зассан цэс');await admin.locator('#menuForm').evaluate(f=>f.requestSubmit());await admin.waitForFunction(()=>testWrites.some(w=>w.table==='menu_items'&&w.mode==='update'));await admin.evaluate(()=>deleteMenuItem(99));await admin.waitForFunction(()=>testWrites.some(w=>w.table==='menu_items'&&w.mode==='delete'));
 console.log('PASS mocked category/menu add, edit, delete');
 const qpay=await page('checkout.html',{cart:[{id:1,qty:1}]});await qpay.waitForSelector('#paymentInfo h4');await qpay.locator('input[value=qpay]').check();assert(await qpay.locator('.qpay-img').isVisible());
 console.log('PASS bank instructions and static QPay QR display (no actual payment)');
 const denied=await page('admin.html',{session:true});await denied.waitForFunction(()=>document.getElementById('loginMsg').textContent.includes('Админ эрх'));assert(!await denied.locator('#adminView').isVisible());
 const orders=await page('orders.html',{admin:true,session:true});await orders.waitForSelector('.order-card');await orders.locator('.order-actions select').first().selectOption('paid');await orders.waitForFunction(()=>testWrites.some(w=>w.table==='orders'&&w.mode==='update'));await orders.locator('.danger-btn').click();await orders.waitForFunction(()=>testWrites.some(w=>w.table==='orders'&&w.mode==='delete'));assert.equal(await orders.locator('.order-card').count(),0);
 console.log('PASS mocked admin role gate, hidden category preservation, badge/brand save, order status and delete');
 assert.deepEqual(errors,[]);console.log('PASS zero browser JavaScript errors; all database responses were fixtures, NOT live Supabase');
 await browser.close();server.close();
})().catch(e=>{console.error(e);server.close();process.exit(1)});


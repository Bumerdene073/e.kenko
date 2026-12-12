const fs=require('fs'),vm=require('vm'),assert=require('assert');
const elements={};
const context={window:{KENKO_SUPABASE:{url:'test',key:'test'}},supabase:{createClient(){return{}}},
 Kenko:{readCart:()=>[],url:x=>x,escape:x=>String(x)},localStorage:{},Intl,URLSearchParams,
 document:{addEventListener(){},querySelector:s=>elements[s],querySelectorAll:()=>[]}};
vm.createContext(context);vm.runInContext(fs.readFileSync(require('path').resolve(__dirname,'../site/app.js'),'utf8'),context);
vm.runInContext("storeCategories=[{name:'Гоо сайхан',slug:'гоо-сайхан'}]",context);
const expected='index.html?category='+encodeURIComponent('Гоо сайхан')+'#shop';
for(const slug of ['гоо-сайхан','/гоо-сайхан',encodeURIComponent('гоо-сайхан')]){
 assert.equal(context.categoryMenuLink(slug),expected);
}
assert.equal(context.categoryMenuLink('#shop'),'#shop');assert.equal(context.categoryMenuLink('https://example.com'),'https://example.com');
elements['#productGrid']={innerHTML:''};vm.runInContext("products=[{id:1,name:'Test'}];renderProducts([])",context);
assert(elements['#productGrid'].innerHTML.includes('Тохирох бүтээгдэхүүн олдсонгүй'));
console.log('PASS category slug links, encoded links, unchanged custom links and empty filtered results');

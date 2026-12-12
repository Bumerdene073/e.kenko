import assert from 'node:assert/strict';
import worker from '../whatsapp-worker/worker.mjs';
const env={WEBHOOK_SECRET:'test-hook-secret',WA_ACCESS_TOKEN:'test-token',WA_PHONE_NUMBER_ID:'123',WA_API_VERSION:'v99.0',WA_TEMPLATE_NAME:'kenko_new_order',WA_TEMPLATE_LANGUAGE:'en_US'};
const event={type:'INSERT',schema:'public',table:'orders',record:{id:43,total_amount:100000,order_status:'new',customer_name:'PRIVATE',phone:'PRIVATE',address:'PRIVATE'}};
const request=(body=event,secret='test-hook-secret')=>new Request('https://worker.test/order-created',{method:'POST',headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
const original=globalThis.fetch;let calls=[];
try{
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return Response.json({messages:[{id:'test-message-id'}]})};
 assert.equal((await worker.fetch(request(event,'wrong'),env)).status,401);assert.equal(calls.length,0);
 assert.equal((await worker.fetch(request(null),env)).status,400);assert.equal(calls.length,0);
 assert.equal((await worker.fetch(request({...event,type:'UPDATE'}),env)).status,200);assert.equal(calls.length,0);
 assert.equal((await worker.fetch(request({...event,record:{...event.record,total_amount:99999}}),env)).status,400);assert.equal(calls.length,0);
 const response=await worker.fetch(request(),env);assert.equal(response.status,202);assert.equal(calls.length,1);
 const payload=JSON.parse(calls[0].options.body);assert.equal(payload.to,'97691220101');assert.equal(payload.type,'template');assert(!calls[0].options.body.includes('PRIVATE'));assert.equal(payload.template.components[0].parameters[0].text,'43');
 assert(!JSON.stringify(await response.json()).includes('test-token'));
 assert.equal((await worker.fetch(request(),{})).status,503);
 globalThis.fetch=async()=>Response.json({error:{code:190}},{status:401});assert.equal((await worker.fetch(request(),env)).status,502);
 globalThis.fetch=async()=>{throw new Error('network')};assert.equal((await worker.fetch(request(),env)).status,502);
 console.log('PASS WhatsApp webhook auth, INSERT-only trigger, minimum amount, fixed recipient, privacy, API acceptance and provider/network failure; no real messages sent');
}finally{globalThis.fetch=original}

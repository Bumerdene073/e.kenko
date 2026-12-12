// Supabase INSERT webhook -> Meta WhatsApp Cloud API.
// Deploy separately from kenko-store. Secrets belong only in Worker settings.
const RECIPIENT = '97691220101';
const reply = (status, body) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/order-created') return reply(404,{error:'Not found'});
    if (request.method !== 'POST') return reply(405,{error:'POST required'});
    if (!env.WEBHOOK_SECRET || !env.WA_ACCESS_TOKEN || !env.WA_PHONE_NUMBER_ID ||
        !env.WA_API_VERSION || !env.WA_TEMPLATE_NAME || !env.WA_TEMPLATE_LANGUAGE) {
      return reply(503,{error:'Notification settings incomplete'});
    }
    if (request.headers.get('Authorization') !== `Bearer ${env.WEBHOOK_SECRET}`) {
      return reply(401,{error:'Unauthorized'});
    }
    if (!/^v\d+\.\d+$/.test(env.WA_API_VERSION) || !/^\d+$/.test(env.WA_PHONE_NUMBER_ID)) {
      return reply(503,{error:'Notification settings invalid'});
    }
    if (!request.headers.get('Content-Type')?.includes('application/json')) return reply(415,{error:'JSON required'});
    const raw = await request.text();
    if (raw.length > 32768) return reply(413,{error:'Payload too large'});
    let event;
    try { event = JSON.parse(raw); } catch { return reply(400,{error:'Invalid JSON'}); }
    if (!event || typeof event !== 'object' || Array.isArray(event)) return reply(400,{error:'Invalid event'});
    // Updates/confirmation events never send a second new-order alert.
    if (event.type !== 'INSERT' || event.schema !== 'public' || event.table !== 'orders') {
      return reply(200,{ignored:true});
    }
    const order = event.record;
    if (!order || !/^\d+$/.test(String(order.id)) || !Number.isFinite(Number(order.total_amount)) ||
        Number(order.total_amount)<100000 || order.order_status !== 'new') {
      return reply(400,{error:'Invalid order event'});
    }
    const amount = new Intl.NumberFormat('mn-MN').format(Number(order.total_amount))+'₮';
    // No names, phone numbers, addresses, medicine names, or payment details.
    const payload = {
      messaging_product:'whatsapp', to:RECIPIENT, type:'template',
      template:{name:env.WA_TEMPLATE_NAME, language:{code:env.WA_TEMPLATE_LANGUAGE},
        components:[{type:'body',parameters:[
          {type:'text',text:String(order.id)}, {type:'text',text:amount}
        ]}]}
    };
    try {
      const response = await fetch(`https://graph.facebook.com/${env.WA_API_VERSION}/${env.WA_PHONE_NUMBER_ID}/messages`,{
        method:'POST',headers:{Authorization:`Bearer ${env.WA_ACCESS_TOKEN}`,'Content-Type':'application/json'},
        body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)
      });
      const result = await response.json();
      if (!response.ok || !result.messages?.[0]?.id) {
        console.error('WhatsApp API rejected order alert', {orderId:String(order.id),status:response.status,code:result.error?.code});
        return reply(502,{error:'WhatsApp provider did not accept the alert'});
      }
      // API acceptance is NOT proof of handset delivery. Verify the recipient.
      console.log('WhatsApp order alert accepted',{orderId:String(order.id),messageId:result.messages[0].id});
      return reply(202,{accepted:true,message_id:result.messages[0].id});
    } catch {
      console.error('WhatsApp order alert request failed',{orderId:String(order.id)});
      return reply(502,{error:'WhatsApp request failed'});
    }
  }
};

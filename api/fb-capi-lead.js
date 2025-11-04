// Vercel serverless function
export default async function handler(req, res) {
  try {
    // 1) Accept both GHL "standard data" and your Custom data (flat)
    const b = req.body || {};
    const contact = b.contact || {};                 // GHL standard block
    const cv = contact.custom_values || {};          // custom fields inside standard block

    // Helper to read value from multiple possible places
    const pick = (...keys) => {
      for (const k of keys) {
        const v =
          k.split('.').reduce((o, p) => (o && o[p] !== undefined ? o[p] : undefined), b) ??
          k.split('.').reduce((o, p) => (o && o[p] !== undefined ? o[p] : undefined), contact) ??
          k.split('.').reduce((o, p) => (o && o[p] !== undefined ? o[p] : undefined), cv);
        if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
      }
      return undefined;
    };

    const event_name = pick('event_name') || 'Lead';
    const event_id   = pick('event_id')   || `lead-${Date.now()}`;
    const event_time = Math.floor(Date.now()/1000);

    // Contact basics
    const email = pick('email', 'contact.email');
    const phone = pick('phone', 'contact.phone');

    // Click IDs / cookies stored in your GHL form hidden fields
    const fbp   = pick('fbp', 'custom_values.fbp', 'contact.custom_values.fbp');
    const fbc   = pick('fbc', 'custom_values.fbc', 'contact.custom_values.fbc');

    // Context
    const event_source_url = pick('event_source_url','landing_page_url','custom_values.landing_page_url');
    const client_ip        = pick('client_ip','ip_address','contact.ip_address');
    const client_user_agent= pick('client_user_agent','user_agent','contact.user_agent');

    // Optional Test Events code (paste into GHL Custom data during testing)
    const test_event_code  = pick('test_event_code');

    // 2) Hashing
    const crypto = await import('crypto');
    const sha256 = s => s ? crypto.createHash('sha256').update(s.trim().toLowerCase()).digest('hex') : undefined;

    const user_data = {
      client_ip_address: client_ip || undefined,
      client_user_agent: client_user_agent || undefined,
      fbp: fbp || undefined,
      fbc: fbc || undefined,
      em: email ? [sha256(email)] : undefined,
      ph: phone ? [sha256(phone)] : undefined,
    };

    const payload = {
      data: [{
        event_name,
        event_time,
        event_source_url,
        action_source: 'website',
        event_id,
        user_data
      }],
      ...(test_event_code ? { test_event_code } : {})
    };

    const PIXEL_ID = '469218314407312';
    const ACCESS_TOKEN = process.env.FB_CAPI_TOKEN; // <-- set this in Vercel env

    const resp = await fetch(`https://graph.facebook.com/v19.0/${PIXEL_ID}/events?access_token=${ACCESS_TOKEN}`, {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(payload)
    });
    const data = await resp.json();

    if (!resp.ok) return res.status(400).json({ ok:false, error:data });
    return res.status(200).json({ ok:true, fb:data });
  } catch (e) {
    return res.status(500).json({ ok:false, error:e.message });
  }
}

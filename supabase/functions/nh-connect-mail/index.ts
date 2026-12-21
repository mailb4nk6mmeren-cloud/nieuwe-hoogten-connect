// Nieuwe Hoogten Connect: only send after an authenticated kiosk saved a fresh lead.
// Secrets are provided by Supabase Edge Function Secrets. Never put them in GitHub.
const origin = "https://mailb4nk6mmeren-cloud.github.io";
const contactURL = "https://www.nieuwehoogten.nl/deervaring";
const sender = {name:"Ben | Nieuwe Hoogten",email:"contact@nieuwehoogten.nl"};
const cors = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply = (status, data) => new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const escape = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function buildMail(lead) {
  const name=String(lead.first_name);
  const program=lead.wants_program && !lead.program_revoked_at;
  const newsletter=lead.wants_newsletter && !lead.newsletter_revoked_at;
  const callback=lead.wants_callback && !lead.callback_revoked_at;
  const intro=program?"Zoals afgesproken stuur ik je meer informatie over ons begeleide wildkampeeravontuur in de Schotse Hooglanden.":"Bedankt dat je je hebt aangemeld voor de nieuwsbrief van Nieuwe Hoogten.";
  const newsletterText=newsletter?" Je ontvangt maximaal twee keer per jaar nieuwe reizen, wandeltips en verhalen uit Schotland.":"";
  const callbackText=callback?" We hebben ook afgesproken dat ik je vrijblijvend bel.":"";
  const optout="Wil je je keuze wijzigen of geen berichten meer ontvangen? Antwoord gerust op deze e-mail.";
  const textContent="Hoi "+name+",\n\nLeuk je ontmoet te hebben op de Vakantiebeurs! "+intro+newsletterText+callbackText+(program?"\n\nBekijk het reisprogramma en de reiservaring: "+contactURL:"")+"\n\nHeb je vragen? Stuur me gerust een bericht.\n\nGroet,\nBen\nNieuwe Hoogten\n\n"+optout;
  const htmlContent='<html lang="nl"><body style="margin:0;background:#f4f1e8;font-family:Arial,sans-serif;color:#173b32"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:620px;background:white" cellspacing="0" cellpadding="0"><tr><td style="background:#173b32;color:#fff;padding:24px 30px;letter-spacing:2px;font-size:15px;font-weight:bold">NIEUWE HOOGTEN</td></tr><tr><td style="padding:30px"><div style="font-size:12px;letter-spacing:2px;color:#8a702d;font-weight:bold">VAKANTIEBEURS</div><h1 style="font: bold 32px Georgia,serif;margin:12px 0 24px;color:#173b32">Leuk je ontmoet te hebben!</h1><p style="font-size:16px;line-height:1.55">Hoi '+escape(name)+',</p><p style="font-size:16px;line-height:1.55">'+escape(intro+newsletterText+callbackText)+'</p>'+(program?'<p style="margin:26px 0"><a style="display:inline-block;background:#173b32;color:#fff;padding:14px 20px;text-decoration:none;border-radius:4px" href="'+contactURL+'">Ontdek het reisprogramma</a></p>':'')+'<p style="font-size:16px;line-height:1.55">Heb je vragen? Stuur me gerust een bericht.</p><p style="font-size:16px;line-height:1.55">Groet,<br>Ben<br>Nieuwe Hoogten</p></td></tr><tr><td style="padding:20px 30px;background:#e8e8dc;font-size:12px;line-height:1.5;color:#3b4e43">'+escape(optout)+'<br><a href="https://www.nieuwehoogten.nl/" style="color:#173b32">nieuwehoogten.nl</a></td></tr></table></td></tr></table></body></html>';
  return {sender,replyTo:sender,to:[{email:lead.email,name}],subject:"Leuk je ontmoet te hebben op de Vakantiebeurs!",textContent,htmlContent};
}
async function handle(req) {
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(req.method!=="POST")return reply(405,{status:"method_not_allowed"});
  try {
    const base=Deno.env.get("SUPABASE_URL");
    const role=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const key=Deno.env.get("NH_BREVO_API_KEY");
    const token=req.headers.get("authorization");
    if(!base||!role||!token?.startsWith("Bearer "))return reply(401,{status:"unauthorized"});
    const userResponse=await fetch(base+"/auth/v1/user",{headers:{apikey:role,Authorization:token}});
    if(!userResponse.ok)return reply(401,{status:"unauthorized"});
    const user=await userResponse.json();
    if(!user.id)return reply(401,{status:"unauthorized"});
    const headers={apikey:role,Authorization:"Bearer "+role,"Content-Type":"application/json"};
    const memberURL=base+"/rest/v1/nh_connect_members?select=role&user_id=eq."+encodeURIComponent(user.id);
    const memberResponse=await fetch(memberURL,{headers});
    if(!memberResponse.ok)return reply(503,{status:"unavailable"});
    const member=await memberResponse.json();
    if(!member.some(m=>m.role==="kiosk"||m.role==="admin"))return reply(403,{status:"forbidden"});
    // Separate activation switch prevents any delivery during preparation.
    if(!key||Deno.env.get("NH_MAIL_ENABLED")!=="true")return reply(503,{status:"not_configured"});
    const body=await req.json().catch(()=>({}));
    if(typeof body.contact_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.contact_id))return reply(400,{status:"invalid"});
    const filters=new URLSearchParams({
      id:"eq."+body.contact_id,created_by:"eq."+user.id,
      email_status:"eq.pending",created_at:"gte."+new Date(Date.now()-15*60*1000).toISOString(),
      email:"not.is.null",or:"(and(wants_program.eq.true,program_revoked_at.is.null),and(wants_newsletter.eq.true,newsletter_revoked_at.is.null))",
      select:"id,first_name,email,wants_program,wants_newsletter,wants_callback,program_revoked_at,newsletter_revoked_at,callback_revoked_at"
    });
    // Atomic claim: reserve the one attempt conservatively as failed until Brevo
    // accepts it. Concurrent/repeated calls cannot send a second message.
    const claimed=await fetch(base+"/rest/v1/nh_connect_contacts?"+filters,{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({email_status:"failed"})});
    if(!claimed.ok)return reply(503,{status:"unavailable"});
    const [lead]=await claimed.json();
    if(!lead)return reply(200,{status:"not_pending"});
    const sent=await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":key,"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify(buildMail(lead)),signal:AbortSignal.timeout(12000)});
    if(!sent.ok)return reply(502,{status:"failed"});
    const result=await sent.json().catch(()=>({}));
    if(!result.messageId)return reply(502,{status:"unconfirmed"});
    const update=await fetch(base+"/rest/v1/nh_connect_contacts?id=eq."+encodeURIComponent(lead.id)+"&email_status=eq.failed",{method:"PATCH",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify({email_status:"sent",email_sent_at:new Date().toISOString()})});
    if(!update.ok)return reply(503,{status:"unconfirmed"});
    return reply(200,{status:"sent"});
  }catch{return reply(503,{status:"unavailable"});}
}
Deno.serve(handle);

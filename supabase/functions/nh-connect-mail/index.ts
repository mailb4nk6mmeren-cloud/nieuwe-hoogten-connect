// Nieuwe Hoogten Connect: only send after an authenticated kiosk saved a fresh lead.
// Secrets are provided by Supabase Edge Function Secrets. Never put them in GitHub.
const origin = "https://mailb4nk6mmeren-cloud.github.io";
const contactURL = "https://www.nieuwehoogten.nl/de-reiservaring";
const sender = {name:"Ben Kemmeren | Nieuwe Hoogten",email:"contact@nieuwehoogten.nl"};
const cors = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply = (status, data) => new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const escape = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function buildMail(lead) {
  const name=String(lead.first_name).trim() || "daar";
  const program=lead.wants_program && !lead.program_revoked_at;
  const newsletter=lead.wants_newsletter && !lead.newsletter_revoked_at;
  const callback=lead.wants_callback && !lead.callback_revoked_at;
  const subject="Leuk dat we elkaar spraken! | Nieuwe Hoogten";
  const intro="Bedankt voor je bezoek aan mijn stand op de Vakantiebeurs. Leuk dat je interesse hebt in Nieuwe Hoogten!";
  const programText="Even weg van de dagelijkse drukte, zes dagen op pad in de Schotse Hooglanden. Samen wandelen, wildkamperen en genieten van de ruige natuur. Op mijn website ontdek je hoe het avontuur eruit kan zien.";
  const callbackText="Zoals afgesproken neem ik na de beurs vrijblijvend telefonisch contact met je op.";
  const newsletterText="Je ontvangt maximaal twee keer per jaar nieuws over nieuwe reizen, wandeltips en verhalen uit de bergen.";
  const questions="Heb je vragen over de reis, je voorbereiding of wil je weten of dit avontuur bij je past? Je kunt gewoon op deze mail reageren.";
  const optout="Je ontvangt deze mail naar aanleiding van je contactkeuzes op de Vakantiebeurs. Wil je een keuze wijzigen of je afmelden? Antwoord op deze mail.";
  const textContent=["Hoi "+name+",",intro,...(program?[programText,"Bekijk het reisprogramma: "+contactURL]:[]),...(callback?[callbackText]:[]),...(newsletter?[newsletterText]:[]),questions,"Met vriendelijke groet,\nBen Kemmeren\nOprichter en reisbegeleider | Nieuwe Hoogten\ncontact@nieuwehoogten.nl",optout,"https://www.nieuwehoogten.nl/"].join("\n\n");
  const p=(s)=>'<p style="font-size:16px;line-height:1.55;margin:0 0 16px;color:#243b34">'+escape(s)+'</p>';
  const smallHead=(s)=>'<p style="font-size:15px;line-height:1.4;margin:0 0 5px;font-weight:bold;color:#173b32">'+escape(s)+'</p>';
  const button='<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 10px"><tr><td bgcolor="#173b32" style="border-radius:5px"><a href="'+contactURL+'" style="display:inline-block;padding:13px 18px;font: bold 15px Arial,sans-serif;line-height:1.4;color:#ffffff;text-decoration:none">Bekijk het reisprogramma &rarr;</a></td></tr></table>';
  const fallback='<p style="margin:0 0 22px;font-size:13px;line-height:1.5;color:#46594f">Werkt de knop niet? <a href="'+contactURL+'" style="color:#173b32;text-decoration:underline">Open de reispagina</a>.</p>';
  const htmlContent='<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(subject)+'</title></head><body style="margin:0;padding:0;background:#f4f1e8;font-family:Arial,sans-serif;color:#243b34;-webkit-text-size-adjust:100%;"><div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">Bedankt voor je bezoek op de Vakantiebeurs.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f4f1e8"><tr><td align="center" style="padding:16px 8px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:560px;border-radius:6px"><tr><td bgcolor="#173b32" style="padding:17px 20px;color:#ffffff;font-size:14px;letter-spacing:1.6px;font-weight:bold">NIEUWE HOOGTEN</td></tr><tr><td style="padding:24px 20px 20px"><p style="margin:0 0 8px;font-size:11px;letter-spacing:1.7px;font-weight:bold;color:#80672d">VAKANTIEBEURS</p><h1 style="font-family:Georgia,serif;font-size:25px;line-height:1.2;margin:0 0 20px;color:#173b32">Leuk dat we elkaar spraken!</h1>'+p("Hoi "+name+",")+p(intro)+(program?p(programText)+button+fallback:'')+(callback?smallHead("Persoonlijk gesprek")+p(callbackText):'')+(newsletter?smallHead("Nieuws uit de Hooglanden")+p(newsletterText):'')+p(questions)+'<p style="font-size:16px;line-height:1.5;margin:20px 0 0;color:#243b34">Met vriendelijke groet,<br><strong>Ben Kemmeren</strong><br><span style="font-size:14px">Oprichter en reisbegeleider | Nieuwe Hoogten</span><br><a href="mailto:contact@nieuwehoogten.nl" style="font-size:14px;color:#173b32">contact@nieuwehoogten.nl</a></p></td></tr><tr><td bgcolor="#eaece3" style="padding:15px 20px;font-size:12px;line-height:1.5;color:#3b4e43">'+escape(optout)+'<br><a href="https://www.nieuwehoogten.nl/" style="color:#173b32;text-decoration:underline">nieuwehoogten.nl</a></td></tr></table></td></tr></table></body></html>';
  return {sender,replyTo:sender,to:[{email:lead.email,name}],subject,textContent,htmlContent};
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

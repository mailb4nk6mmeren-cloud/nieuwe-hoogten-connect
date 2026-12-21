import {createClient} from '@supabase/supabase-js';
import {prepareLead,normalize,exportCSV,uniqueSubscribers,statusOptions} from './core.js';
const $=id=>document.getElementById(id);
const config=window.NH_CONFIG||{};
const ready=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.supabaseUrl||'')&&typeof config.supabasePublishableKey==='string'&&config.supabasePublishableKey.length>20&&!config.supabasePublishableKey.startsWith('sb_secret_');
const supabase=ready?createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{storage:sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
const labels={program:'Reisinformatie',callback:'Belverzoek',newsletter:'Nieuwsbrief'};
let mode='login',activeTab='contacts',contacts=[],resetTimer=0,requestId=null,submitting=false,loginBusy=false;
const errorText='Er ging iets mis. Controleer je internetverbinding en probeer opnieuw.';
function show(modeNext){mode=modeNext;for(const id of ['login','visitor','admin'])$(id).hidden=id!==mode;document.body.classList.toggle('admin-mode',mode==='admin');$('kioskFooter').hidden=mode!=='visitor';window.scrollTo(0,0);}
function message(id,text){$(id).textContent=text;}
function setBusy(button,busy,label){button.disabled=busy;button.textContent=busy?'Even geduld…':label;}
function selected(){return ['program','callback','newsletter'].filter(id=>$(id).checked);}
function updateFields(){
 const s=selected(),needsEmail=s.includes('program')||s.includes('newsletter'),needsPhone=s.includes('callback'),needsPeriod=s.includes('program')||needsPhone;
 $('email').required=needsEmail;$('phone').required=needsPhone;$('detailFields').hidden=!(needsPeriod||needsPhone);$('periodBox').hidden=!needsPeriod;$('period').disabled=!needsPeriod;$('timeBox').hidden=!needsPhone;$('moment').disabled=!needsPhone;message('formError','');
}
function resetForm(){clearTimeout(resetTimer);$('leadForm').reset();updateFields();$('formWrap').hidden=false;$('confirmation').hidden=true;$('confirmationText').textContent='';requestId=null;}
function showSuccess(){
 $('leadForm').reset();updateFields();$('formWrap').hidden=true;$('confirmation').hidden=false;
 $('confirmationText').textContent='Bedankt voor je interesse in Nieuwe Hoogten. Je aanvraag is opgeslagen.';requestId=null;
 resetTimer=setTimeout(()=>{if(mode==='visitor')resetForm()},15000);$('newVisitor').focus();
}
async function resolveAccount(){
 if(!supabase)return;
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user){show('login');return;}
 const membership=await supabase.from('nh_connect_members').select('role').eq('user_id',user.id).maybeSingle();
 if(membership.error||!membership.data||!['admin','kiosk'].includes(membership.data.role)){
  await supabase.auth.signOut({scope:'local'});show('login');message('loginError','Dit account heeft geen toegang tot Nieuwe Hoogten Connect. Neem contact op met de beheerder.');return;
 }
 message('loginError','');
 if(membership.data.role==='admin'){show('admin');await loadContacts()}else{resetForm();show('visitor')}
}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!supabase||loginBusy)return;loginBusy=true;setBusy($('loginButton'),true,'Inloggen');message('loginError','');
 try{const r=await supabase.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value});$('loginPassword').value='';if(r.error)throw new Error('Inloggen is niet gelukt. Controleer de gegevens en probeer opnieuw.');await resolveAccount();}
 catch(e){message('loginError',e instanceof Error?e.message:errorText);}
 finally{loginBusy=false;setBusy($('loginButton'),false,'Inloggen')}
});
async function signOut(){
 if(!supabase)return;
 if(mode==='visitor'&&!confirm('Registratiemodus verlaten? Je moet daarna opnieuw inloggen.'))return;
 const result=await supabase.auth.signOut({scope:'local'});
 if(result.error){alert('Uitloggen is niet gelukt. Controleer de internetverbinding.');return;}
 contacts=[];resetForm();$('loginForm').reset();show('login');
}
$('signOutAdmin').onclick=signOut;$('signOutKiosk').onclick=signOut;
['program','callback','newsletter'].forEach(id=>$(id).addEventListener('change',updateFields));
// Server controls whether sending is active. Registration remains saved if e-mail fails.
function requestAutomaticMail(data){
 if(config.emailConfigured===true&&data.email){
  void supabase.functions.invoke('nh-connect-mail',{body:{contact_id:data.id}}).catch(()=>{});
 }
}
$('leadForm').addEventListener('submit',async e=>{
 e.preventDefault();if(mode!=='visitor'||!supabase||submitting)return;
 message('formError','');
 try{
  requestId=requestId||crypto.randomUUID();
  const data=prepareLead({name:$('name').value,email:$('email').value,phone:$('phone').value,choices:selected(),period:$('period').value,moment:$('moment').value},requestId);
  submitting=true;setBusy($('leadForm').querySelector('[type=submit]'),true,'Versturen');
  // No SELECT or returning representation: the kiosk may insert, but cannot read any leads.
  const result=await supabase.from('nh_connect_contacts').insert(data);
  if(result.error){
   if(result.error.code==='23505' && result.error.message?.includes('nh_connect_contacts_pkey')){requestAutomaticMail(data);showSuccess();return;}
   message('formError','Opslaan is niet bevestigd. Controleer je verbinding en probeer opnieuw. Laat het formulier open.');
   return;
  }
  requestAutomaticMail(data);showSuccess();
 }catch(e){message('formError',e instanceof Error?e.message:errorText)}
 finally{submitting=false;setBusy($('leadForm').querySelector('[type=submit]'),false,'Versturen')}
});
$('newVisitor').onclick=resetForm;$('privacyBtn').onclick=()=>$('privacyDialog').showModal();$('closePrivacy').onclick=()=>$('privacyDialog').close();
function el(tag,cls,content){const x=document.createElement(tag);if(cls)x.className=cls;if(content!==undefined)x.textContent=content;return x;}
function tag(label,variant=''){return el('span','tag '+variant,label);}
function todayLocal(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
async function loadContacts(){
 if(mode!=='admin'||!supabase)return;message('adminError','');$('reloadContacts').disabled=true;
 try{
  const result=await supabase.from('nh_connect_contacts').select('*').order('created_at',{ascending:false}).limit(1000);
  if(result.error)throw new Error('Contacten konden niet worden geladen. Probeer opnieuw.');
  contacts=(result.data||[]).map(normalize);renderAdmin();
  if(contacts.length===1000)message('adminError','De nieuwste 1000 contacten worden getoond. Voor een volledige export is paginering nodig.');
 }catch(e){message('adminError',e.message||errorText)}
 finally{$('reloadContacts').disabled=false}
}
$('reloadContacts').onclick=loadContacts;
async function patchContact(contact,patch){const r=await supabase.from('nh_connect_contacts').update(patch).eq('id',contact.id).select('id').maybeSingle();if(r.error||!r.data)throw new Error('De wijziging is niet opgeslagen. Probeer opnieuw.');await loadContacts();}
function renderAdmin(){
 const m=[['Contacten',contacts.length],['Belverzoeken',contacts.filter(c=>c.choices.includes('callback')&&c.status!=='Afgerond'&&c.status!=='Geboekt').length],['Nieuwsbrief',uniqueSubscribers(contacts).length],['Geboekt',contacts.filter(c=>c.status==='Geboekt').length]];
 $('stats').replaceChildren(...m.map(([label,count])=>{let n=el('div','stat');n.append(el('p','',label),el('strong','',String(count)));return n;}));renderContacts();renderSubscribers();
 const pending=contacts.filter(c=>c.mail==='pending').length,failed=contacts.filter(c=>c.mail==='failed').length;
 $('mailWarning').textContent=config.emailConfigured===true?pending+' e-mailaanvragen in afwachting, '+failed+' niet bevestigd. Controleer deze contacten en volg zo nodig persoonlijk op.':pending+' e-mailaanvragen in afwachting. Automatische verzending is nog niet aangesloten.';$('mailWarning').hidden=false;
}
function renderContacts(){
 const q=$('search').value.trim().toLowerCase(),f=$('filter').value;
 const list=contacts.filter(c=>(!q||[c.name,c.email,c.phone,c.period].join(' ').toLowerCase().includes(q))&&(f==='all'||(f==='booked'?c.status==='Geboekt':f==='due'?!!c.followup:c.choices.includes(f))));
 $('contactList').replaceChildren();
 if(!list.length){$('contactList').append(el('p','empty','Geen contacten die aan je selectie voldoen.'));return;}
 list.forEach(c=>{
  const row=el('div','contact-row'),info=el('div','contact-info'),tags=el('div','tags');
  info.append(el('div','contact-name',c.name),el('div','contact-meta',[c.email||c.phone,c.period].filter(Boolean).join(' · ')||'Geen reisperiode opgegeven'));
  c.choices.forEach(k=>tags.append(tag(labels[k],k==='callback'?'gold':'')));
  if(c.followup)tags.append(tag('Opvolgen: '+c.followup,c.followup<=todayLocal()?'gold':'neutral'));
  if(c.mail==='pending')tags.append(tag('E-mail wacht','gold'));else if(c.mail==='failed')tags.append(tag('E-mail niet bevestigd','gold'));else if(c.mail==='sent')tags.append(tag('E-mail verzonden','neutral'));
  info.append(tags);
  const controls=el('div','contact-actions'),status=el('select','status-select');status.setAttribute('aria-label','Contactstatus voor '+c.name);
  statusOptions.forEach(s=>{const o=el('option','',s);o.value=s;o.selected=s===c.status;status.append(o)});
  status.onchange=async()=>{status.disabled=true;try{await patchContact(c,{status:status.value})}catch(e){message('adminError',e.message);status.value=c.status;status.disabled=false}};
  const open=el('button','secondary','Details');open.onclick=()=>openContact(c);controls.append(status,open);row.append(info,controls);$('contactList').append(row);
 });
}
function renderSubscribers(){
 const list=uniqueSubscribers(contacts);$('subscriberCount').textContent=list.length+' abonnees';$('subscriberList').replaceChildren();
 if(!list.length){$('subscriberList').append(el('p','empty','Nog geen nieuwsbriefinschrijvingen.'));return;}
 list.forEach(c=>{
  const row=el('div','subscriber-row'),info=el('div');info.append(el('strong','',c.name),el('div','contact-meta',c.email||'Geen e-mailadres'));const b=el('button','secondary','Uitschrijven');
  b.onclick=async()=>{if(!confirm('Nieuwsbrieftoestemming intrekken voor '+c.name+'?'))return;b.disabled=true;try{
   const r=await supabase.from('nh_connect_contacts').update({newsletter_revoked_at:new Date().toISOString()}).eq('email_key',c.email.toLowerCase()).eq('wants_newsletter',true).is('newsletter_revoked_at',null).select('id');
   if(r.error||!r.data?.length)throw new Error('Afmelding kon niet worden opgeslagen. Probeer opnieuw.');await loadContacts();
  }catch(e){message('adminError',e.message);b.disabled=false}};
  row.append(info,b);$('subscriberList').append(row)
 });
}
function openContact(c){
 const d=$('contactDialog');d.replaceChildren();const title=el('h3','',c.name),fields=el('div','dialog-grid'),details=el('div','detail-text');
 ['E-mail: '+(c.email||'—'),'Telefoon: '+(c.phone||'—'),'Reisperiode: '+(c.period||'—'),'Belmoment: '+(c.moment||'—'),'Toegestane contactkeuzes: '+(c.choices.map(k=>labels[k]).join(', ')||'Geen'),'Toestemming vastgelegd: '+new Date(c.created).toLocaleString('nl-NL'),'Versie: '+(c.consentVersion||'—'),'E-mailstatus: '+({pending:'Wacht op verzending',sent:'Verzonden',not_requested:'Niet aangevraagd',failed:'Mislukt'}[c.mail]||'—')].forEach(t=>details.append(el('div','',t)));
 const actions=el('div','detail-actions');
 if(c.phone&&c.choices.includes('callback')){const a=el('a','action-link','Bellen');a.href='tel:'+c.phone.replace(/[^0-9+]/g,'');actions.append(a)}
 if(c.email&&c.choices.includes('program')){const a=el('a','action-link','Mail opstellen');a.href='mailto:'+encodeURIComponent(c.email)+'?subject='+encodeURIComponent('Leuk je ontmoet te hebben op de Vakantiebeurs!');actions.append(a)}
 const nf=el('label','field');nf.append(el('span','','Gespreksnotitie'));const notes=el('textarea');notes.rows=4;notes.value=c.note;notes.placeholder='Wat spraken jullie af? Noteer geen gevoelige persoonlijke informatie.';notes.maxLength=1000;nf.append(notes);
 const df=el('label','field');df.append(el('span','','Opvolgdatum'));const date=el('input');date.type='date';date.value=c.followup;df.append(date);fields.append(details,actions,nf,df);
 const err=el('p','error');err.setAttribute('role','status');
 const footer=el('div','dialog-actions');const del=el('button','danger','Verwijderen');
 del.onclick=async()=>{if(!confirm('Contact en bijbehorende gegevens definitief verwijderen?'))return;del.disabled=true;const r=await supabase.from('nh_connect_contacts').delete().eq('id',c.id).select('id').maybeSingle();if(r.error||!r.data){err.textContent='Verwijderen is niet gelukt.';del.disabled=false;return;}d.close();await loadContacts()};
 const close=el('button','secondary','Sluiten');close.onclick=()=>d.close();
 const save=el('button','primary','Opslaan');save.onclick=async()=>{save.disabled=true;try{await patchContact(c,{note:notes.value,followup_on:date.value||null});d.close()}catch(e){err.textContent=e.message;save.disabled=false}};
 if(c.choices.includes('callback')){const stop=el('button','secondary','Beltoestemming intrekken');stop.onclick=async()=>{if(!confirm('Geen telefonische opvolging meer toestaan?'))return;try{await patchContact(c,{callback_revoked_at:new Date().toISOString()});d.close()}catch(e){err.textContent=e.message}};fields.append(stop)}
 if(c.choices.includes('program')){const stop=el('button','secondary','Reisinformatie annuleren');stop.onclick=async()=>{if(!confirm('Aanvraag voor reisinformatie intrekken?'))return;try{await patchContact(c,{program_revoked_at:new Date().toISOString()});d.close()}catch(e){err.textContent=e.message}};fields.append(stop)}
 footer.append(del,close,save);d.append(title,fields,err,footer);d.showModal();
}
$('search').addEventListener('input',renderContacts);$('filter').addEventListener('change',renderContacts);
const tabs={contacts:['Contacten','Volg je gesprekken persoonlijk op.'],newsletter:['Nieuwsbrief','Maximaal twee keer per jaar contact houden.'],mail:['Automatische e-mail','Bekijk het bericht dat je bezoeker ontvangt.']};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
 activeTab=b.dataset.tab;document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('nav-active',x===b));Object.keys(tabs).forEach(t=>$(t+'Panel').hidden=t!==activeTab);
 $('adminTitle').textContent=tabs[activeTab][0];$('adminSubtitle').textContent=tabs[activeTab][1];$('export').hidden=activeTab==='mail';$('export').textContent=activeTab==='newsletter'?'Exporteer abonnees':'Exporteer contacten';renderAdmin();
});
$('export').onclick=()=>{
 if(mode!=='admin')return;if(!confirm('Deze export bevat persoonsgegevens. Bewaar het bestand op een beveiligde locatie. Doorgaan?'))return;
 const csv=exportCSV(contacts,activeTab==='newsletter'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=activeTab==='newsletter'?'nieuwe-hoogten-nieuwsbrief.csv':'nieuwe-hoogten-contacten.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
updateFields();
if(!ready){$('setupNotice').hidden=false;$('loginButton').disabled=true;$('loginEmail').disabled=true;$('loginPassword').disabled=true}
else{
 supabase.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){contacts=[];resetForm();show('login')}});
 resolveAccount().catch(()=>{show('login');message('loginError',errorText)});
}
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});

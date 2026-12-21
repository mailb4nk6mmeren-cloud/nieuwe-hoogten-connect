export const consentVersion='2027-beurs-v1';
export const consentText=Object.freeze({
  program:'Ontvang het reisprogramma — Route en praktische informatie, rechtstreeks in je inbox.',
  callback:'Vrijblijvend gebeld worden — Samen bespreken we of de reis bij jou past.',
  newsletter:'Nieuwsbrief van Nieuwe Hoogten — Maximaal twee keer per jaar: nieuwe reizen, wandeltips en verhalen uit Schotland.'
});
export const periods=['April 2027','Later in 2027','2028 of later','Ik oriënteer me nog'];
export const moments=['Overdag','Avond','Weekend'];
export const statusOptions=['Nieuw','Nog bellen','In gesprek','Info gestuurd','Geboekt','Afgerond'];
export function prepareLead(input,id){
 const selected=new Set(input.choices||[]);
 if(!['program','callback','newsletter'].some(x=>selected.has(x)))throw new Error('Kies minstens één manier waarop je contact wilt houden.');
 const name=String(input.name||'').trim();
 if(!name||name.length>60)throw new Error('Vul je voornaam in (maximaal 60 tekens).');
 const email=selected.has('program')||selected.has('newsletter')?String(input.email||'').trim():null;
 const phone=selected.has('callback')?String(input.phone||'').trim():null;
 if(email!==null&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>120))throw new Error('Vul een geldig e-mailadres in.');
 if(phone!==null&&(!/^\+?[0-9 ()-]{6,30}$/.test(phone)||phone.replace(/\D/g,'').length<6||phone.replace(/\D/g,'').length>16))throw new Error('Vul een geldig telefoonnummer in.');
 return {id,first_name:name,email,phone,wants_program:selected.has('program'),wants_callback:selected.has('callback'),wants_newsletter:selected.has('newsletter'),period:(selected.has('program')||selected.has('callback'))&&periods.includes(input.period)?input.period:null,callback_time:selected.has('callback')&&moments.includes(input.moment)?input.moment:null};
}
export function normalize(row){
 const choices=[];if(row.wants_program&&!row.program_revoked_at)choices.push('program');if(row.wants_callback&&!row.callback_revoked_at)choices.push('callback');if(row.wants_newsletter&&!row.newsletter_revoked_at)choices.push('newsletter');
 return {id:row.id,name:row.first_name,email:row.email||'',phone:row.phone||'',period:row.period||'',moment:row.callback_time||'',choices,status:row.status==='Nieuw'&&row.wants_callback&&!row.callback_revoked_at?'Nog bellen':row.status,note:row.note||'',created:row.created_at,followup:row.followup_on||'',mail:row.email_status,newsletterRevoked:row.newsletter_revoked_at,callbackRevoked:row.callback_revoked_at,consent:row.consent_text,consentVersion:row.consent_version,consentCreated:row.created_at};
}
export const csvSafe=s=>{let str=String(s??'');if(/^[=+@\-\t\r]/.test(str))str="'"+str;return '"'+str.replace(/"/g,'""')+'"';};
export function uniqueSubscribers(contacts){
 const unique=new Map();
 for(const c of contacts.filter(c=>c.choices.includes('newsletter')&&c.email)){
  const key=c.email.toLowerCase();const prior=unique.get(key);
  if(!prior||new Date(c.created)>new Date(prior.created))unique.set(key,c);
 }
 return [...unique.values()];
}
export const exportCSV=(contacts,subscribersOnly=false)=>{
 const rows=subscribersOnly?uniqueSubscribers(contacts):contacts;
 const headers=subscribersOnly?['Naam','E-mail','Toestemming sinds','Toestemmingsversie']:['Naam','E-mail','Telefoon','Reisperiode','Keuzes','Status','Opvolgdatum','Notitie','Registratiedatum','E-mailstatus','Toestemmingsversie'];
 return [headers,...rows.map(c=>subscribersOnly?[c.name,c.email,c.created,c.consentVersion]:[c.name,c.email,c.phone,c.period,c.choices.join(', '),c.status,c.followup,c.note,c.created,c.mail,c.consentVersion])].map(r=>r.map(csvSafe).join(';')).join('\r\n');
};

'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const crypto=require('node:crypto');
const {openStore}=require('./store');

const DATA_PATH = path.join(__dirname, 'data', 'schemes.json');
const SITE_PATH = path.join(__dirname, '..', 'outputs', 'blindspot.html');
const schemes = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
const MAX_BODY = 16 * 1024;

function json(res, status, body) {
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
  res.end(JSON.stringify(body));
}
function safeScheme(s) {
  const {sourceNotes, ...publicRecord} = s;
  return publicRecord;
}
function categoryFor(s) {
  const c = s.category.toLowerCase();
  if (c.includes('education')) return 'education';
  if (c.includes('women') || c.includes('child')) return 'family';
  return 'support';
}
function eligibility(scheme, profile) {
  const conditions = scheme.eligibility.map(rule => {
    const actual = profile[rule.field];
    if (actual === undefined || actual === null || actual === '') return {...rule, status:'UNKNOWN', supplied:null};
    const validType = rule.operator === 'lte' ? Number.isFinite(actual) : typeof actual === 'boolean';
    if (!validType) return {...rule, status:'UNKNOWN', supplied:null, issue:'Invalid value type'};
    const matched = rule.operator === 'lte' ? actual <= rule.value : actual === rule.value;
    return {...rule, status:matched ? 'MATCHED' : 'NOT_MATCHED', supplied:actual};
  });
  const noMatch = conditions.some(c => c.status === 'NOT_MATCHED');
  const unknown = conditions.some(c => c.status === 'UNKNOWN');
  const status = noMatch ? 'Criteria not currently matched' : unknown ? 'More information required' : 'Potentially eligible';
  return {schemeId:scheme.id, schemeName:scheme.name, status, decision:'PRELIMINARY_SCREEN_ONLY', conditions, nextStep:'Confirm every condition, current dates, and required documents with the responsible official department.', source:{name:scheme.sourceName,url:scheme.officialUrl,checked:scheme.sourceChecked}};
}
function assistantReply(message) {
  const text = message.trim().toLowerCase();
  let answer = 'I can help you find scheme records, understand which criteria to check, and prepare questions for an official department. Tell me the support area or scheme you have in mind. I do not make official eligibility decisions.';
  if (/document|paper|prepare|proof/.test(text)) answer = 'Document requirements depend on the scheme. Open its record here to review the summary, then confirm the current checklist with the official department. Do not share identity numbers, bank details, or private documents in this chat.';
  else if (/eligib|qualif|criteria|income/.test(text)) answer = 'Use the eligibility checker as a preliminary screen only. Any missing profile detail is marked UNKNOWN; that is not treated as a failure. Final eligibility is decided by the responsible government department.';
  else if (/official|verify|source|scam/.test(text)) answer = 'Use the official source link shown on each scheme record. Check the latest dates, eligibility, application channel, and document list there. Be cautious with unofficial sites that ask for fees or sensitive details.';
  else if (/education|student|scholar/.test(text)) answer = 'I found the Sweekruti Pre & Post Matric Scholarship record for eligible transgender students in Odisha. Its entry lists residence, recognized-student, family-income, and other-aid criteria. Open the record and confirm current details at the linked official source.';
  else if (/pregnan|mater|child|pmmvy|family/.test(text)) answer = 'I found the Pradhan Mantri Matru Vandana Yojana (PMMVY) record. The preliminary rules include pregnancy/lactation, exclusions, and a qualifying-category condition. Confirm current guidance and application details at the official source.';
  else if (/hello|^hi\b|^hey\b/.test(text)) answer = 'Hello! I can help you explore the scheme records and understand what to verify next. What kind of support are you looking for?';
  return {answer, mode:'RULE_BASED_GUIDANCE', sources:schemes.filter(s => /education|student|scholar/.test(text) ? categoryFor(s)==='education' : /pregnan|mater|child|pmmvy|family/.test(text) ? categoryFor(s)==='family' : /official|verify|source/.test(text) ? true : false).map(s => ({name:s.name,url:s.officialUrl,checked:s.sourceChecked})), notice:'Guidance only. Not an official decision. This service stores no chat history.'};
}
function containsHighRiskData(message) {
  return /\b\d{12}\b/.test(message) || /\b(?:\d[ -]?){10}\b/.test(message) || /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(message) || /\b(?:account|a\/c|bank)\s*(?:number|no\.?|#)?\s*[:=-]?\s*\d{8,18}\b/i.test(message);
}
async function geminiReply(message,records=schemes) {
  const key=process.env.GEMINI_API_KEY;
  if (!key) return null;
  const context=records.map(s=>`${s.name} (${s.state}; ${s.category}). ${s.summary} Eligibility summary: ${s.eligibility.map(e=>e.label).join('; ')} Source: ${s.officialUrl}`).join('\n');
  const systemInstruction=`You are BLINDSPOT, a careful public-benefit information assistant. Use only the scheme records below for scheme facts. Never invent a current benefit, deadline, eligibility rule, application portal, or official partnership. Explain uncertainty and direct people to the official source. Never make or imply a government eligibility or award decision. Ask for general, non-sensitive details only; do not request or repeat identity numbers, bank data, medical records, or credentials. Keep replies concise, helpful, and plain-language.\n\nCURATED OFFICIAL-SOURCE RECORDS:\n${context}`;
  const controller=AbortSignal.timeout(18000);
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{method:'POST',signal:controller,headers:{'content-type':'application/json','x-goog-api-key':key,'api-revision':'2026-05-20'},body:JSON.stringify({model:process.env.GEMINI_MODEL||'gemini-3.8-flash',system_instruction:systemInstruction,input:message,generation_config:{max_output_tokens:350}})});
  if (!response.ok) throw new Error('AI provider unavailable');
  const data=await response.json();
  const answer=typeof data.output_text==='string' ? data.output_text.trim() : '';
  if (!answer) throw new Error('AI provider returned no text');
  return answer;
}
async function readBody(req,limit=MAX_BODY) {
  let raw='';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > limit) throw Object.assign(new Error('Request body is too large'), {status:413});
  }
  try { return raw ? JSON.parse(raw) : {}; }
  catch { throw Object.assign(new Error('Request body must be valid JSON'), {status:400}); }
}

function createServer(options={}) {
  const db=openStore(options.dbPath || process.env.BLINDSPOT_DB_PATH || path.join(__dirname,'..','work','blindspot.sqlite'));
  const sessions=new Map();
  const now=()=>new Date().toISOString();
  const id=()=>crypto.randomUUID();
  const safeUser=u=>({id:u.id,email:u.email,role:u.role,organizationId:u.org_id,createdAt:u.created_at});
  const bearer=req=>{const m=(req.headers.authorization||'').match(/^Bearer ([A-Za-z0-9_-]+)$/);return m?sessions.get(m[1]):null;};
  const audit=(actor,action,type,entity)=>db.prepare('INSERT INTO audit_logs VALUES(?,?,?,?,?,?)').run(id(),actor,action,type,entity,now());
  const userById=uid=>db.prepare('SELECT * FROM users WHERE id=?').get(uid);
  const allSchemes=()=>{const overrides=db.prepare('SELECT id,data_json FROM scheme_records').all();const map=new Map(overrides.map(x=>[x.id,JSON.parse(x.data_json)]));return schemes.map(s=>map.get(s.id)||{...s,status:'published'}).concat(overrides.filter(x=>!schemes.some(s=>s.id===x.id)).map(x=>JSON.parse(x.data_json))).filter(s=>s.status!=='archived');};
  const schemeById=sid=>allSchemes().find(s=>s.id===sid);
  const failAuth=(res,user,roles)=>{if(!user){json(res,401,{error:'Authentication required'});return true;}const role=typeof user==='string'?userById(user)?.role:user.role;if(roles&&!roles.includes(role)){json(res,403,{error:'Role is not permitted'});return true;}return false;};
  if(process.env.BLINDSPOT_ADMIN_EMAIL&&process.env.BLINDSPOT_ADMIN_PASSWORD&&process.env.BLINDSPOT_ADMIN_PASSWORD.length>=14){
    const email=process.env.BLINDSPOT_ADMIN_EMAIL.trim().toLowerCase();
    if(!db.prepare('SELECT id FROM users WHERE email=?').get(email)){const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(process.env.BLINDSPOT_ADMIN_PASSWORD,salt,64).toString('hex'),uid=id();db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(uid,email,`${salt}:${hash}`,'admin','demo',now());}
  }
  const server=http.createServer(async (req,res) => {
    const url = new URL(req.url, 'http://localhost');
    const origin = req.headers.origin;
    if (origin) {
      const allowed = new Set(['http://localhost:3000','http://127.0.0.1:3000','http://localhost:8000','http://127.0.0.1:8000']);
      if (!allowed.has(origin)) return json(res,403,{error:'Origin not allowed'});
      res.setHeader('access-control-allow-origin',origin);
      res.setHeader('vary','Origin');
      res.setHeader('access-control-allow-methods','GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('access-control-allow-headers','content-type, authorization');
      res.setHeader('access-control-expose-headers','content-disposition');
    }
    if (req.method==='OPTIONS') { res.writeHead(204); return res.end(); }
    try {
      if (req.method==='GET' && url.pathname==='/api/health') return json(res,200,{status:'ok',service:'blindspot-api',schemes:allSchemes().length,dataChecked:'2026-12-29'});
      if (req.method==='GET' && url.pathname==='/api/schemes') {
        const q=(url.searchParams.get('q')||'').toLowerCase().trim();
        const category=(url.searchParams.get('category')||'').toLowerCase().trim();
        const state=(url.searchParams.get('state')||'').toLowerCase().trim();
        const result=allSchemes().filter(s => (!q || [s.name,s.department,s.summary,s.category,s.state].join(' ').toLowerCase().includes(q)) && (!category || categoryFor(s)===category || s.category.toLowerCase().includes(category)) && (!state || s.state.toLowerCase()===state || s.level.toLowerCase()==='central'));
        return json(res,200,{items:result.map(safeScheme),total:result.length,filters:{q,category,state},catalogue:'CURATED_OFFICIAL_SOURCE_SNAPSHOT'});
      }
      const schemeMatch=url.pathname.match(/^\/api\/schemes\/([a-z0-9-]+)$/);
      if (req.method==='GET' && schemeMatch) {
        const s=schemeById(schemeMatch[1]);
        return s ? json(res,200,safeScheme(s)) : json(res,404,{error:'Scheme not found'});
      }
      if (req.method==='POST' && url.pathname==='/api/eligibility/check') {
        const body=await readBody(req); const scheme=schemeById(body.schemeId);
        if (!scheme) return json(res,404,{error:'Scheme not found'});
        if (!body.profile || typeof body.profile!=='object' || Array.isArray(body.profile)) return json(res,400,{error:'profile must be a JSON object'});
        return json(res,200,eligibility(scheme,body.profile));
      }
      if (req.method==='POST' && url.pathname==='/api/assistant/chat') {
        const body=await readBody(req);
        if (typeof body.message!=='string' || !body.message.trim()) return json(res,400,{error:'message is required'});
        if (body.message.length>1200) return json(res,413,{error:'message must be 1200 characters or fewer'});
        if (containsHighRiskData(body.message)) return json(res,400,{error:'Please remove personal contact, identity, or bank details and ask again using general information.'});
        let reply,mode='RULE_BASED_GUIDANCE';
        try { reply=await geminiReply(body.message,allSchemes()); if (reply) mode='GEMINI_GROUNDED_GUIDANCE'; }
        catch { reply=null; }
        const fallback=assistantReply(body.message);
        return json(res,200,{...fallback,answer:reply||fallback.answer,mode});
      }
      if(req.method==='POST'&&url.pathname==='/api/auth/register'){
        const body=await readBody(req);const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';const password=body.password;
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<10||password.length>200)return json(res,400,{error:'Use a valid email and a password of 10–200 characters'});
        if(db.prepare('SELECT id FROM users WHERE email=?').get(email))return json(res,409,{error:'An account with this email already exists'});
        const uid=id(),salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,64).toString('hex'),created=now();
        db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(uid,email,`${salt}:${hash}`,'citizen','demo',created);db.prepare('INSERT INTO profiles VALUES(?,?,?)').run(uid,'{}',created);audit(uid,'register','user',uid);
        const token=crypto.randomBytes(32).toString('base64url');sessions.set(token,uid);return json(res,201,{token,user:safeUser(userById(uid))});
      }
      if(req.method==='POST'&&url.pathname==='/api/auth/login'){
        const body=await readBody(req),email=typeof body.email==='string'?body.email.trim().toLowerCase():'';const user=db.prepare('SELECT * FROM users WHERE email=?').get(email);const pass=typeof body.password==='string'?body.password:'';let valid=false;
        if(user){const [salt,expected]=user.password_hash.split(':');const actual=crypto.scryptSync(pass,salt,64);valid=crypto.timingSafeEqual(actual,Buffer.from(expected,'hex'));}
        if(!valid)return json(res,401,{error:'Email or password is incorrect'});const token=crypto.randomBytes(32).toString('base64url');sessions.set(token,user.id);return json(res,200,{token,user:safeUser(user)});
      }
      if(req.method==='POST'&&url.pathname==='/api/auth/logout'){
        const m=(req.headers.authorization||'').match(/^Bearer ([A-Za-z0-9_-]+)$/);if(m)sessions.delete(m[1]);return json(res,200,{status:'logged_out'});
      }
      if(req.method==='GET'&&url.pathname==='/api/auth/me'){
        const uid=bearer(req);if(failAuth(res,uid))return;return json(res,200,{user:safeUser(userById(uid))});
      }
      if(url.pathname==='/api/citizens/me'&&(req.method==='GET'||req.method==='PUT')){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;
        if(req.method==='GET'){const row=db.prepare('SELECT data_json,updated_at FROM profiles WHERE user_id=?').get(uid);return json(res,200,{profile:JSON.parse(row.data_json),updatedAt:row.updated_at});}
        const body=await readBody(req);const profile=body.profile;if(!profile||typeof profile!=='object'||Array.isArray(profile)||JSON.stringify(profile).length>12000)return json(res,400,{error:'profile must be a JSON object under 12 KB'});
        const updated=now();db.prepare('UPDATE profiles SET data_json=?,updated_at=? WHERE user_id=?').run(JSON.stringify(profile),updated,uid);audit(uid,'update','profile',uid);return json(res,200,{profile,updatedAt:updated});
      }
      if(req.method==='POST'&&(url.pathname==='/api/investigations'||url.pathname==='/api/gaps/analyze')){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const body=await readBody(req);const scheme=schemeById(body.schemeId);if(!scheme)return json(res,404,{error:'Scheme not found'});
        const row=db.prepare('SELECT data_json FROM profiles WHERE user_id=?').get(uid);const profile=JSON.parse(row.data_json);const analysis=eligibility(scheme,profile);const iid=id(),created=now();db.prepare('INSERT INTO investigations VALUES(?,?,?,?,?,?,?,?)').run(iid,uid,scheme.id,'pending_verification',JSON.stringify(analysis),null,created,created);audit(uid,'create','investigation',iid);return json(res,201,{id:iid,schemeId:scheme.id,status:'pending_verification',analysis,createdAt:created});
      }
      if(req.method==='GET'&&url.pathname==='/api/citizens/me/investigations'){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const rows=db.prepare('SELECT * FROM investigations WHERE citizen_id=? ORDER BY created_at DESC').all(uid);return json(res,200,{items:rows.map(r=>({id:r.id,schemeId:r.scheme_id,status:r.status,analysis:JSON.parse(r.analysis_json),createdAt:r.created_at,updatedAt:r.updated_at}))});
      }
      if(req.method==='GET'&&url.pathname==='/api/gaps'){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const rows=db.prepare('SELECT * FROM investigations WHERE citizen_id=? ORDER BY created_at DESC').all(uid);return json(res,200,{items:rows.map(r=>({id:r.id,schemeId:r.scheme_id,status:r.status,analysis:JSON.parse(r.analysis_json),createdAt:r.created_at}))});
      }
      const invMatch=url.pathname.match(/^\/api\/investigations\/([0-9a-f-]+)$/);
      if(req.method==='GET'&&invMatch){const uid=bearer(req);if(failAuth(res,uid))return;const row=db.prepare('SELECT * FROM investigations WHERE id=?').get(invMatch[1]);if(!row)return json(res,404,{error:'Investigation not found'});const user=userById(uid);if(row.citizen_id!==uid&&user.role==='citizen')return json(res,404,{error:'Investigation not found'});return json(res,200,{id:row.id,citizenId:user.role==='citizen'?undefined:row.citizen_id,schemeId:row.scheme_id,status:row.status,analysis:JSON.parse(row.analysis_json),createdAt:row.created_at,updatedAt:row.updated_at});}
      const gapMatch=url.pathname.match(/^\/api\/gaps\/([0-9a-f-]+)$/);
      if(req.method==='GET'&&gapMatch){const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const row=db.prepare('SELECT * FROM investigations WHERE id=? AND citizen_id=?').get(gapMatch[1],uid);if(!row)return json(res,404,{error:'Finding not found'});return json(res,200,{id:row.id,schemeId:row.scheme_id,status:row.status,analysis:JSON.parse(row.analysis_json),createdAt:row.created_at,updatedAt:row.updated_at});}
      if(req.method==='POST'&&url.pathname==='/api/root-causes/analyze'){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const body=await readBody(req);const allowed=['lack_of_awareness','missing_documents','confusing_eligibility','difficult_application','digital_literacy_barrier','language_barrier','incomplete_application','application_rejection','geographic_access_barrier','other_documented_barrier'];if(typeof body.investigationId!=='string'||!Array.isArray(body.barriers)||!body.barriers.length||body.barriers.some(x=>!allowed.includes(x)))return json(res,400,{error:'Provide an investigationId and one or more supported barrier categories'});const inv=db.prepare('SELECT id FROM investigations WHERE id=? AND citizen_id=?').get(body.investigationId,uid);if(!inv)return json(res,404,{error:'Investigation not found'});const evidence=typeof body.evidence==='string'?body.evidence.trim().slice(0,1200):'';const source=typeof body.source==='string'&&['citizen_report','application_status','document_checklist','case_note'].includes(body.source)?body.source:'citizen_report';const created=now(),findings=body.barriers.map(category=>{const rid=id();db.prepare('INSERT INTO root_causes VALUES(?,?,?,?,?,?,?)').run(rid,inv.id,category,evidence,source,uid,created);return{id:rid,category,evidence,source,confidence:evidence?'Reported evidence available':'Needs more information',createdAt:created};});audit(uid,'analyze','root_cause',inv.id);return json(res,201,{investigationId:inv.id,findings,notice:'Categories summarize supplied evidence only. They are not inferred facts or final conclusions.'});
      }
      const rootMatch=url.pathname.match(/^\/api\/root-causes\/([0-9a-f-]+)$/);
      if(req.method==='GET'&&rootMatch){const uid=bearer(req);if(failAuth(res,uid))return;const user=userById(uid);const row=db.prepare('SELECT r.* FROM root_causes r JOIN investigations i ON i.id=r.investigation_id WHERE r.id=? AND (i.citizen_id=? OR ? IN (\'admin\',\'officer\',\'analyst\'))').get(rootMatch[1],uid,user.role);if(!row)return json(res,404,{error:'Finding not found'});return json(res,200,{id:row.id,investigationId:row.investigation_id,category:row.category,evidence:row.evidence,source:row.source,createdAt:row.created_at});}
      if(req.method==='GET'&&url.pathname==='/api/notifications'){
        const uid=bearer(req);if(failAuth(res,uid))return;const items=db.prepare('SELECT id,title,body,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100').all(uid);return json(res,200,{items});
      }
      const notificationMatch=url.pathname.match(/^\/api\/notifications\/([0-9a-f-]+)\/read$/);
      if(req.method==='POST'&&notificationMatch){const uid=bearer(req);if(failAuth(res,uid))return;const result=db.prepare('UPDATE notifications SET read_at=? WHERE id=? AND user_id=?').run(now(),notificationMatch[1],uid);return result.changes?json(res,200,{status:'read'}):json(res,404,{error:'Notification not found'});}
      if(req.method==='GET'&&url.pathname==='/api/applications'){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;return json(res,200,{items:db.prepare('SELECT * FROM applications WHERE citizen_id=? ORDER BY created_at DESC').all(uid).map(a=>({id:a.id,schemeId:a.scheme_id,reference:a.reference,status:a.status,notes:a.notes,createdAt:a.created_at,updatedAt:a.updated_at}))});
      }
      if(req.method==='POST'&&url.pathname==='/api/applications'){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const body=await readBody(req);if(!schemeById(body.schemeId))return json(res,404,{error:'Scheme not found'});const aid=id(),created=now();const reference=typeof body.reference==='string'?body.reference.trim().slice(0,100):'';db.prepare('INSERT INTO applications VALUES(?,?,?,?,?,?,?,?)').run(aid,uid,body.schemeId,reference,'planning','',created,created);audit(uid,'create','application',aid);return json(res,201,{id:aid,schemeId:body.schemeId,reference,status:'planning',createdAt:created});
      }
      const appMatch=url.pathname.match(/^\/api\/applications\/([0-9a-f-]+)$/);
      if(req.method==='PATCH'&&appMatch){const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const body=await readBody(req);const allowed=['planning','submitted','in_review','more_information','approved','rejected','closed'];if(!allowed.includes(body.status))return json(res,400,{error:'Unsupported application status'});const row=db.prepare('SELECT * FROM applications WHERE id=? AND citizen_id=?').get(appMatch[1],uid);if(!row)return json(res,404,{error:'Application not found'});const updated=now(),notes=typeof body.notes==='string'?body.notes.trim().slice(0,2000):row.notes;db.prepare('UPDATE applications SET status=?,notes=?,updated_at=? WHERE id=?').run(body.status,notes,updated,row.id);audit(uid,'update','application',row.id);return json(res,200,{id:row.id,status:body.status,notes,updatedAt:updated});}
      if(req.method==='GET'&&url.pathname==='/api/admin/cases'){
        const uid=bearer(req);if(failAuth(res,uid,['admin','officer','analyst']))return;const rows=db.prepare('SELECT i.*,u.email citizen_email FROM investigations i JOIN users u ON u.id=i.citizen_id ORDER BY i.created_at DESC LIMIT 500').all();return json(res,200,{items:rows.map(r=>({id:r.id,citizenId:r.citizen_id,citizenEmail:r.citizen_email,schemeId:r.scheme_id,status:r.status,assignedTo:r.assigned_to,analysis:JSON.parse(r.analysis_json),createdAt:r.created_at}))});
      }
      const assignMatch=url.pathname.match(/^\/api\/admin\/cases\/([0-9a-f-]+)\/assign$/);
      if(req.method==='POST'&&assignMatch){const uid=bearer(req);if(failAuth(res,uid,['admin','officer']))return;const body=await readBody(req);const staff=userById(body.staffId);const c=db.prepare('SELECT id FROM investigations WHERE id=?').get(assignMatch[1]);if(!c)return json(res,404,{error:'Case not found'});if(!staff||!['admin','officer'].includes(staff.role))return json(res,400,{error:'staffId must belong to an administrator or officer'});db.prepare('UPDATE investigations SET assigned_to=?,updated_at=? WHERE id=?').run(staff.id,now(),c.id);audit(uid,'assign','case',c.id);return json(res,200,{id:c.id,assignedTo:staff.id});}
      const verifyMatch=url.pathname.match(/^\/api\/admin\/cases\/([0-9a-f-]+)\/verify$/);
      if(req.method==='POST'&&verifyMatch){const uid=bearer(req);if(failAuth(res,uid,['admin','officer']))return;const body=await readBody(req);const allowed=['confirmed_eligible','not_eligible','more_information_required','application_already_submitted','unable_to_verify'];if(!allowed.includes(body.outcome))return json(res,400,{error:'Unsupported verification outcome'});const row=db.prepare('SELECT * FROM investigations WHERE id=?').get(verifyMatch[1]);if(!row)return json(res,404,{error:'Case not found'});db.prepare('UPDATE investigations SET status=?,updated_at=? WHERE id=?').run(body.outcome,now(),row.id);db.prepare('INSERT INTO notifications VALUES(?,?,?,?,?,?)').run(id(),row.citizen_id,'Investigation reviewed',`A staff member recorded: ${body.outcome.replaceAll('_',' ')}. Review your portal for next steps.`,null,now());audit(uid,'verify:'+body.outcome,'case',row.id);return json(res,200,{id:row.id,status:body.outcome,decisionRecordedByHuman:true});}
      const noteMatch=url.pathname.match(/^\/api\/admin\/cases\/([0-9a-f-]+)\/notes$/);
      if(req.method==='POST'&&noteMatch){const uid=bearer(req);if(failAuth(res,uid,['admin','officer']))return;const body=await readBody(req);if(typeof body.note!=='string'||!body.note.trim()||body.note.length>3000)return json(res,400,{error:'Note must contain 1–3000 characters'});if(!db.prepare('SELECT id FROM investigations WHERE id=?').get(noteMatch[1]))return json(res,404,{error:'Case not found'});const nid=id(),created=now();db.prepare('INSERT INTO case_notes VALUES(?,?,?,?,?)').run(nid,noteMatch[1],uid,body.note.trim(),created);audit(uid,'add_note','case',noteMatch[1]);return json(res,201,{id:nid,createdAt:created});}
      if(req.method==='GET'&&url.pathname==='/api/admin/schemes'){
        const uid=bearer(req);if(failAuth(res,uid,['admin','officer']))return;return json(res,200,{items:allSchemes().map(safeScheme)});
      }
      const adminSchemeMatch=url.pathname.match(/^\/api\/admin\/schemes\/([a-z0-9-]+)$/);
      if(req.method==='POST'&&url.pathname==='/api/admin/schemes'){
        const uid=bearer(req);if(failAuth(res,uid,['admin']))return;const body=await readBody(req);const validUrl=typeof body.officialUrl==='string'&&(()=>{try{return /(^|\.)gov\.in$|(^|\.)nic\.in$/i.test(new URL(body.officialUrl).hostname)&&new URL(body.officialUrl).protocol==='https:';}catch{return false;}})();
        if(typeof body.id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.id)||schemeById(body.id)||typeof body.name!=='string'||!body.name.trim()||typeof body.department!=='string'||typeof body.category!=='string'||typeof body.summary!=='string'||!Array.isArray(body.eligibility)||!validUrl)return json(res,400,{error:'Provide a unique scheme id, name, department, category, summary, eligibility array, and HTTPS gov.in/nic.in source URL'});
        const record={id:body.id,name:body.name.trim().slice(0,180),department:body.department.trim().slice(0,180),level:body.level==='State'?'State':'Central',state:typeof body.state==='string'?body.state.trim().slice(0,80):'All India',category:body.category.trim().slice(0,100),summary:body.summary.trim().slice(0,1500),benefit:typeof body.benefit==='string'?body.benefit.trim().slice(0,1000):'See official source.',eligibility:body.eligibility.slice(0,40),application:typeof body.application==='string'?body.application.trim().slice(0,1500):'Check the official source.',officialUrl:body.officialUrl,sourceName:typeof body.sourceName==='string'?body.sourceName.trim().slice(0,160):'Official government source',sourceChecked:now().slice(0,10),status:'published'};
        if(record.eligibility.some(c=>!c||typeof c.field!=='string'||typeof c.label!=='string'||!['equals','lte'].includes(c.operator)))return json(res,400,{error:'Eligibility conditions must have field, label, and supported operator'});db.prepare('INSERT INTO scheme_records VALUES(?,?,?,?)').run(record.id,JSON.stringify(record),uid,now());audit(uid,'create','scheme',record.id);return json(res,201,safeScheme(record));
      }
      if(req.method==='PATCH'&&adminSchemeMatch){const uid=bearer(req);if(failAuth(res,uid,['admin']))return;const existing=schemeById(adminSchemeMatch[1]);if(!existing)return json(res,404,{error:'Scheme not found'});const body=await readBody(req);const updated={...existing,...body,id:existing.id,updatedAt:now()};if(body.officialUrl){try{const u=new URL(body.officialUrl);if(u.protocol!=='https:'||!/(^|\.)gov\.in$|(^|\.)nic\.in$/i.test(u.hostname))return json(res,400,{error:'Official source must be HTTPS on a gov.in or nic.in domain'});}catch{return json(res,400,{error:'Invalid official URL'});}}if(body.eligibility&&(!Array.isArray(body.eligibility)||body.eligibility.some(c=>!c||typeof c.field!=='string'||typeof c.label!=='string'||!['equals','lte'].includes(c.operator))))return json(res,400,{error:'Invalid eligibility rules'});db.prepare('INSERT INTO scheme_records VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json,updated_at=excluded.updated_at').run(updated.id,JSON.stringify(updated),uid,now());audit(uid,'update','scheme',updated.id);return json(res,200,safeScheme(updated));}
      if(req.method==='DELETE'&&adminSchemeMatch){const uid=bearer(req);if(failAuth(res,uid,['admin']))return;const existing=schemeById(adminSchemeMatch[1]);if(!existing)return json(res,404,{error:'Scheme not found'});const archived={...existing,status:'archived',updatedAt:now()};db.prepare('INSERT INTO scheme_records VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json,updated_at=excluded.updated_at').run(archived.id,JSON.stringify(archived),uid,now());audit(uid,'archive','scheme',archived.id);return json(res,200,{id:archived.id,status:'archived'});}
      if(req.method==='POST'&&url.pathname==='/api/admin/staff'){
        const uid=bearer(req);if(failAuth(res,uid,['admin']))return;const body=await readBody(req),email=typeof body.email==='string'?body.email.trim().toLowerCase():'';const role=body.role;if(!['officer','analyst'].includes(role)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof body.password!=='string'||body.password.length<14)return json(res,400,{error:'Staff must have a valid email, officer/analyst role, and password of at least 14 characters'});if(db.prepare('SELECT id FROM users WHERE email=?').get(email))return json(res,409,{error:'Account already exists'});const staffId=id(),salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(body.password,salt,64).toString('hex'),created=now();db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run(staffId,email,`${salt}:${hash}`,role,userById(uid).org_id,created);audit(uid,'create','staff',staffId);return json(res,201,{user:safeUser(userById(staffId))});
      }
      if(req.method==='GET'&&url.pathname==='/api/admin/staff'){
        const uid=bearer(req);if(failAuth(res,uid,['admin']))return;const org=userById(uid).org_id;const items=db.prepare("SELECT id,email,role,created_at FROM users WHERE org_id=? AND role IN ('officer','analyst') ORDER BY created_at").all(org);return json(res,200,{items});
      }
      const caseDetailMatch=url.pathname.match(/^\/api\/admin\/cases\/([0-9a-f-]+)$/);
      if(req.method==='GET'&&caseDetailMatch){const uid=bearer(req);if(failAuth(res,uid,['admin','officer','analyst']))return;const c=db.prepare('SELECT i.*,u.email citizen_email FROM investigations i JOIN users u ON u.id=i.citizen_id WHERE i.id=?').get(caseDetailMatch[1]);if(!c)return json(res,404,{error:'Case not found'});const notes=db.prepare('SELECT n.id,n.note,n.created_at,u.email author FROM case_notes n JOIN users u ON u.id=n.author_id WHERE n.investigation_id=? ORDER BY n.created_at').all(c.id);return json(res,200,{id:c.id,citizenId:c.citizen_id,citizenEmail:c.citizen_email,schemeId:c.scheme_id,status:c.status,assignedTo:c.assigned_to,analysis:JSON.parse(c.analysis_json),notes,createdAt:c.created_at,updatedAt:c.updated_at});}
      if(url.pathname==='/api/documents'&&(req.method==='GET'||req.method==='POST')){
        const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;
        if(req.method==='GET'){const items=db.prepare('SELECT id,name,mime,size,created_at FROM documents WHERE citizen_id=? ORDER BY created_at DESC').all(uid);return json(res,200,{items});}
        const body=await readBody(req,7*1024*1024);if(typeof body.name!=='string'||typeof body.mime!=='string'||typeof body.dataBase64!=='string')return json(res,400,{error:'name, mime, and dataBase64 are required'});const allowed={'application/pdf':'.pdf','image/png':'.png','image/jpeg':'.jpg'};if(!allowed[body.mime])return json(res,415,{error:'Only PDF, PNG, and JPEG files are supported'});const buffer=Buffer.from(body.dataBase64,'base64');if(!buffer.length||buffer.length>5*1024*1024)return json(res,413,{error:'File must be 1 byte to 5 MB'});const valid=body.mime==='application/pdf'?buffer.subarray(0,5).toString()==='%PDF-':body.mime==='image/png'?buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff;if(!valid)return json(res,400,{error:'File signature does not match the selected type'});const docId=id(),cleanName=path.basename(body.name).replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,120)||'document',dir=path.join(__dirname,'..','work','private-documents',uid),file=path.join(dir,docId+allowed[body.mime]);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file,buffer,{flag:'wx',mode:0o600});const created=now();db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?,?)').run(docId,uid,cleanName,body.mime,buffer.length,file,created);audit(uid,'upload','document',docId);return json(res,201,{id:docId,name:cleanName,mime:body.mime,size:buffer.length,createdAt:created});
      }
      const docMatch=url.pathname.match(/^\/api\/documents\/([0-9a-f-]+)$/);
      if(docMatch){const uid=bearer(req);if(failAuth(res,uid,['citizen']))return;const doc=db.prepare('SELECT * FROM documents WHERE id=? AND citizen_id=?').get(docMatch[1],uid);if(!doc)return json(res,404,{error:'Document not found'});if(req.method==='DELETE'){fs.rmSync(doc.storage_path,{force:true});db.prepare('DELETE FROM documents WHERE id=?').run(doc.id);audit(uid,'delete','document',doc.id);return json(res,200,{status:'deleted'});}if(req.method==='GET'){res.writeHead(200,{'content-type':doc.mime,'content-length':doc.size,'content-disposition':`attachment; filename="${doc.name.replace(/["\\\r\n]/g,'_')}"`,'cache-control':'private, no-store','x-content-type-options':'nosniff'});return fs.createReadStream(doc.storage_path).pipe(res);}return json(res,405,{error:'Method not allowed'});}
      if(req.method==='GET'&&url.pathname==='/api/admin/analytics'){
        const uid=bearer(req);if(failAuth(res,uid,['admin','officer','analyst']))return;const counts=db.prepare('SELECT status,COUNT(*) total FROM investigations GROUP BY status').all();const apps=db.prepare('SELECT status,COUNT(*) total FROM applications GROUP BY status').all();return json(res,200,{investigations:counts,applications:apps,totalInvestigations:db.prepare('SELECT COUNT(*) n FROM investigations').get().n,totalApplications:db.prepare('SELECT COUNT(*) n FROM applications').get().n});
      }
      if(req.method==='GET'&&url.pathname==='/api/admin/reports.csv'){
        const uid=bearer(req);if(failAuth(res,uid,['admin','analyst']))return;const rows=db.prepare('SELECT id,citizen_id,scheme_id,status,created_at,updated_at FROM investigations ORDER BY created_at DESC').all();const csv=['id,citizen_id,scheme_id,status,created_at,updated_at',...rows.map(r=>Object.values(r).map(v=>'"'+String(v).replaceAll('"','""')+'"').join(','))].join('\r\n');res.writeHead(200,{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="blindspot-investigations.csv"','cache-control':'no-store'});return res.end(csv);
      }
      if (req.method==='GET' && url.pathname==='/') {
        res.writeHead(200,{'content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'});
        return fs.createReadStream(SITE_PATH).pipe(res);
      }
      if(req.method==='GET'&&url.pathname==='/portal'){
        res.writeHead(200,{'content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'});return fs.createReadStream(path.join(__dirname,'..','outputs','portal.html')).pipe(res);
      }
      return json(res,404,{error:'Route not found'});
    } catch (error) {
      return json(res,error.status||500,{error:error.status ? error.message : 'Internal server error'});
    }
  });
  server.on('close',()=>{try{db.close();}catch{}});
  return server;
}

if (require.main===module) {
  const port=Number(process.env.PORT||4173); const server=createServer();
  server.listen(port,'127.0.0.1',()=>console.log(`BLINDSPOT API and frontend listening on http://127.0.0.1:${port}`));
}
module.exports={createServer,eligibility,assistantReply,containsHighRiskData};

const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml',pdf:'application/pdf',wasm:'application/wasm',webp:'image/webp'};
const reply = (body, status = 200) => Response.json(body,{status,headers:{'cache-control':'no-store'}});
const validWeek = n => Number.isInteger(n) && n > 0 && n <= 15;
const categories = [
  [/\.(pdf|docx)$/i], [/\.(png|svg|drawio|pdf)$/i,/\.(docx|pdf)$/i], [/\.(docx|pdf)$/i], [/\.(pdf|docx)$/i], [/\.(pdf|docx)$/i],
  [/\.(lst|log)$/i,/\.(pdf|docx)$/i], [/create.*\.sql$/i,/drop.*\.sql$/i], [/insert.*\.sql$/i,/(update|delete).*\.sql$/i],
  [/\.sql$/i,/\.(lst|log)$/i], [/\.sql$/i,/\.(lst|log)$/i], [/\.sql$/i,/\.(lst|log)$/i], [/\.sql$/i,/\.(lst|log|png)$/i],
  [/exception.*\.sql$/i,/(type|record|collection).*\.sql$/i], [/procedure.*\.sql$/i,/function.*\.sql$/i,/package.*\.sql$/i],
  [/trigger.*\.sql$/i,/dictionary.*\.sql$/i,/\.(pdf|docx)$/i]
];
const fileNames = ['Requirements','ER diagram and entity document','Schema document','Query document','Normalization report','Spool and setup report','Create and drop scripts','Insert and update/delete scripts','Queries and spool','Report queries and spool','Blocks and spool','Cursor scripts and evidence','Exceptions and types','Procedures, functions and packages','Triggers, dictionary and final report'];

function githubLink(value) {
  if(typeof value !== 'string' || value.length > 500) return null;
  const match = value.trim().match(/^https:\/\/github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([\w./%-]+))?\/?$/i);
  if(!match || ['.','..'].includes(match[2])) return null;
  return { owner:match[1], repo:match[2], ref:match[3]?.replace(/\/$/, ''), url:value.trim() };
}

async function verify(link, week) {
  const root = 'https://api.github.com/repos/'+encodeURIComponent(link.owner)+'/'+encodeURIComponent(link.repo);
  const get = async url => {
    const response = await fetch(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'RDBMS-Skills'},redirect:'error',signal:AbortSignal.timeout(8500)});
    if(!response.ok) throw new Error('GitHub returned '+response.status);
    return response.json();
  };
  try {
    const repo = await get(root);
    const tree = await get(root+'/git/trees/'+encodeURIComponent(link.ref?.split('/')[0] || repo.default_branch)+'?recursive=1');
    if(tree.truncated) return {score:null,report:'Repository is too large to check automatically. Instructor review needed.'};
    const prefix = link.ref ? decodeURIComponent(link.ref.split('/').slice(1).join('/')) : '';
    let paths = tree.tree.filter(file => file.type === 'blob' && file.size > 0).map(file => file.path);
    if(prefix) paths = paths.filter(path => path.startsWith(prefix+'/')).map(path => path.slice(prefix.length+1));
    else {
      const weekly = paths.filter(path => new RegExp('(?:^|/)week[-_ ]?0?'+week+'(?:[-_ /]|$)','i').test(path));
      if(weekly.length) paths = weekly;
      else if(paths.some(path => /(?:^|\/)week[-_ ]?\d+(?:[-_ /]|$)/i.test(path))) paths = [];
    }
    const rules=categories[week-1];
    const matched=[];
    for(let i=0;i<rules.length;i++) {
      const file = paths.find(path => !matched.includes(path) && rules[i].test(path.split('/').at(-1)));
      if(file) matched.push(file);
    }
    const score=1+Math.floor(4*matched.length/rules.length);
    return {score,report:'Repository available. Matched '+matched.length+'/'+rules.length+' file checks for '+fileNames[week-1]+'. '+(matched.length ? 'Files: '+matched.slice(0,8).join(', ')+'. ' : '')+'File checks are provisional; content quality requires instructor review.'};
  } catch {
    return {score:null,report:'GitHub verification pending. Check repository visibility, branch, and link, then retry. Private repositories require instructor access.'};
  }
}

async function handle(request, env) {
  const url=new URL(request.url);
  const path=url.pathname === '/' ? '/index.html' : url.pathname;
  const adminEmail=env.ADMIN_EMAIL;
  const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const id=request.headers.get('oai-authenticated-user-id');
  if(!email || !id) return reply({error:'Sign in to access RDBMS Skills.'},401);
  const admin=email===adminEmail;
  const db=env.DB;
  if(!admin && !await db.prepare('SELECT email FROM students WHERE email=?').bind(email).first()) {
    return reply({error:'This email is awaiting classroom access.'},403);
  }
  const rows=async (sql,...args) => (await db.prepare(sql).bind(...args).all()).results;
  const open=async n => ((await db.prepare('SELECT is_open FROM weeks WHERE week=?').bind(n).first())?.is_open ?? Number(n===1)) === 1;
  if(path === '/api/classroom' && request.method === 'GET') {
    const savedWeeks=await rows('SELECT week,is_open FROM weeks ORDER BY week');
    return reply({admin,email,weeks:Array.from({length:15},(_,i)=>({week:i+1,is_open:Number(i===0)})).map(item=>savedWeeks.find(row=>row.week===item.week)??item),
      submissions:admin ? await rows('SELECT email,week,url,score,report,submitted,review_status FROM submissions ORDER BY submitted DESC') :
        await rows('SELECT week,url,score,report,submitted,review_status FROM submissions WHERE student_id=? ORDER BY week',id),
      roster:admin ? await rows('SELECT email,student_name,registration_no FROM students ORDER BY student_name,email') : []});
  }
  if(path.startsWith('/api/') && request.method === 'POST') {
    if(request.headers.get('origin') !== url.origin) return reply({error:'Open the course directly and retry.'},403);
    if(!request.headers.get('content-type')?.startsWith('application/json')) return reply({error:'JSON request required.'},415);
    let body;
    try {body=await request.json()} catch {return reply({error:'Invalid request.'},400)}
    if(!body || typeof body !== 'object') return reply({error:'Invalid request.'},400);
    const n=body.week;
    if(path === '/api/roster' && admin) {
      const student=typeof body.email==='string' ? body.email.trim().toLowerCase() : '';
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student) || student.length>254 || student===adminEmail) return reply({error:'Enter a student email.'},400);
      const name=typeof body.name==='string' ? body.name.trim().slice(0,100) : '';
      const registration=typeof body.registration==='string' ? body.registration.trim().slice(0,40) : '';
      await db.prepare("INSERT INTO students(email,student_name,registration_no) VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET student_name=COALESCE(NULLIF(excluded.student_name,''),students.student_name),registration_no=COALESCE(NULLIF(excluded.registration_no,''),students.registration_no)").bind(student,name,registration).run();
      return reply({ok:true});
    }
    if(!validWeek(n)) return reply({error:'Select a valid week.'},400);
    if(path === '/api/week' && admin && typeof body.open === 'boolean') {
      if(body.open && n>1 && !await open(n-1)) return reply({error:'Open the preceding week first.'},409);
      if(!body.open && n<15 && await open(n+1)) return reply({error:'Close the latest open week first.'},409);
      await db.prepare('INSERT INTO weeks VALUES (?,?) ON CONFLICT(week) DO UPDATE SET is_open=excluded.is_open').bind(n,Number(body.open)).run();
      return reply({ok:true});
    }
    if(path === '/api/score' && admin && typeof body.email==='string') {
      const statuses=['Submitted','Needs review','Completed','Not completed'];
      if(!statuses.includes(body.status) || (body.score!==null && (!Number.isFinite(body.score) || body.score<0 || body.score>5 || !Number.isInteger(body.score*2)))) return reply({error:'Select a valid status and marks.'},400);
      const result=await db.prepare('UPDATE submissions SET score=?,review_status=? WHERE email=? AND week=?').bind(body.score,body.status,body.email,n).run();
      return result.meta.changes ? reply({ok:true}) : reply({error:'Submission not found.'},404);
    }
    if(path === '/api/submit' && !admin) {
      if(!await open(n)) return reply({error:'This week is closed.'},403);
      const link=githubLink(body.url);
      if(!link) return reply({error:'Enter a GitHub repository or week folder link.'},400);
      const {score,report}=await verify(link,n);
      const submitted=new Date().toISOString();
      const result = await db.prepare('INSERT INTO submissions(student_id,email,week,url,score,report,submitted) SELECT ?,?,?,?,?,?,? WHERE COALESCE((SELECT is_open FROM weeks WHERE week=?),?)=1 ON CONFLICT(student_id,week) DO UPDATE SET url=excluded.url,score=excluded.score,report=excluded.report,submitted=excluded.submitted,review_status=NULL').bind(id,email,n,link.url,score,report,submitted,n,Number(n===1)).run();
      return result.meta.changes ? reply({ok:true,score,report}) : reply({error:'This week is closed.'},403);
    }
    return reply({error:'Access denied.'},403);
  }
  if(request.method !== 'GET' && request.method !== 'HEAD') return reply({error:'Unsupported request.'},405);
  if(!Object.hasOwn(assets,path)) return reply({error:'Not found.'},404);
  const extension=path.split('.').at(-1);
  let body=assets[path];
  if(!admin && extension==='pdf' && !await open(Number(path.match(/week-(\d+)/)?.[1]))) return reply({error:'This week is closed.'},403);
  if(!admin && path==='/course.js') {
    const end=body.indexOf(';\n');
    const data=JSON.parse(body.slice('const course = '.length,end));
    const allowed=new Set((await rows('SELECT week FROM weeks WHERE is_open=1')).map(row=>row.week));
    if(await open(1)) allowed.add(1);
    const filtered=data.map((lesson,i)=>allowed.has(i+1)?lesson:{title:lesson.title,lead:'This week has not been opened by your instructor.',sections:[],checklist:[],question:'',answer:''});
    body='const course = '+JSON.stringify(filtered)+body.slice(end);
  }
  return new Response(request.method==='HEAD'?null:['pdf','wasm','webp'].includes(extension)?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):body,
    {headers:{'content-type':types[extension],'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
}
export default {async fetch(request,env) {
  try {return await handle(request,env)} catch(error) {
    console.error(error);
    return reply({error:'Classroom temporarily unavailable.'},503);
  }
}};

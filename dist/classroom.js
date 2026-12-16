let classroom = null;
const taskTypes = [
  ['doc'],['doc','er'],['doc','er'],['doc'],['doc'],['doc','sql'],
  ['sql'],['sql'],['sql'],['sql'],['sql'],['sql'],['sql'],['sql'],['sql','doc']
];
async function classroomApi(path, payload) {
  const response=await fetch('/api/'+path,payload===undefined ? {} : {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  });
  const data=await response.json();
  if(!response.ok) throw new Error(data.error || 'Request could not be completed.');
  return data;
}
const isWeekOpen = week => classroom?.weeks.some(row=>row.week===week && row.is_open===1);
const instructionLink = week => '<a href="/tasks/week-'+String(week).padStart(2,'0')+'-task.pdf" download>Instructions PDF</a>';
function saveFile(name,data,type) {
  const object=URL.createObjectURL(new Blob([data],{type}));
  const link=document.createElement('a');
  link.download=name;link.href=object;link.click();
  setTimeout(()=>URL.revokeObjectURL(object),1500);
}
function readDraft(week,label,fallback) {
  try {return JSON.parse(localStorage.getItem(draftKey(week,label))) ?? fallback} catch {return fallback}
}
function draftKey(week,label) {return 'rdbms-class:'+classroom.email+':'+week+':'+label}
function writeDraft(week,label,value) {
  try {localStorage.setItem(draftKey(week,label),JSON.stringify(value))} catch {}
}
function classWeekPanel(week) {
  const types=taskTypes[week-1];
  const submission=classroom?.submissions.find(row=>row.week===week);
  const doc = types.includes('doc') ? '<h3>Document editor</h3><label for="task-doc">Draft your submission</label><textarea id="task-doc" rows="12" spellcheck="true"></textarea><label for="doc-filename">Document filename</label><input id="doc-filename" maxlength="80"><button type="button" id="save-doc">Download DOCX</button>' : '';
  const er = types.includes('er') ? '<h3>ER diagram editor</h3><p>Drag entities to arrange the diagram. Rectangles represent entities, ovals represent attributes, and diamonds represent relationships. Prefix a key attribute with * to underline it.</p><form id="add-entity"><input required name="name" maxlength="40" aria-label="Entity name" placeholder="Entity name"><input name="attributes" maxlength="400" placeholder="Attributes, separated by commas" aria-label="Attributes"><button>Add entity</button></form><form id="add-edge"><select name="from" aria-label="From entity" required></select><input required name="label" maxlength="45" aria-label="Relationship label and cardinality" placeholder="places · 1 to many"><select name="to" aria-label="To entity" required></select><button>Connect</button></form><div id="er-board"></div><details open><summary>Edit entities and relationships</summary><div id="er-manage" class="er-manage"></div></details><button type="button" id="save-er">Download Draw.io file</button> <button type="button" id="save-svg">Download SVG</button>' : '';
  const sql = types.includes('sql') ? '<h3>SQL editor</h3><p>Run standard SQL in an isolated SQLite practice database. For Oracle-specific SQL and PL/SQL, export your script and run it in Oracle.</p><label for="task-sql">SQL script</label><textarea id="task-sql" rows="12" spellcheck="false"></textarea><button type="button" id="run-sql">Run in SQLite</button> <label for="sql-filename">Script filename</label><input id="sql-filename" maxlength="80"><button type="button" id="save-sql">Download SQL</button><pre id="sql-result" aria-live="polite"></pre>' : '';
  return '<section class="panel work-panel" id="workbench"><h2>Task workspace</h2><p>Drafts are saved in this browser. Download your files and add them to your GitHub repository.</p>'+doc+er+sql+'</section>';
}
function renderSubmission(week) {
  const entry=classroom.admin ? null : classroom.submissions.find(row=>row.week===week);
  const status=entry ? [entry.review_status || 'Submitted',entry.score===null?'Awaiting verification':entry.score+' / 5',entry.report].join(' · ') : '';
  return '<section class="panel work-panel submission-panel" id="submission"><h2>Submit your GitHub link</h2>'+
    '<p>Upload this week’s files to GitHub and paste the repository or weekly folder link here.</p>'+
    '<form id="submit-week"><label for="github-url">GitHub submission link</label><input required type="url" id="github-url" value="'+escapeHtml(entry?.url||'')+'" placeholder="https://github.com/username/repository"><button'+(classroom.admin?' disabled':'')+'>Submit and verify</button></form>'+
    '<p id="submit-status" role="status">'+escapeHtml(classroom.admin?'Admin preview. Students can submit here when this week is open.':status || 'No submission yet.')+'</p></section>';
}
function exportName(value,fallback,extension) {
  const name=value.trim().replace(new RegExp('\\.'+extension+'$','i'),'').replace(/[^\w.-]/g,'_');
  return (name || fallback)+'.'+extension;
}
function setDraftInput(week,label) {
  const field=document.querySelector('#task-'+label);
  if(!field) return null;
  field.value=readDraft(week,label,'');
  field.oninput=()=>writeDraft(week,label,field.value);
  return field;
}
async function exportDoc(filename,content) {
  if(!window.JSZip) throw new Error('The document exporter did not load.');
  const zip=new JSZip();
  zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const lines=content.split(/\r?\n/).map(line=>'<w:p><w:r><w:t xml:space="preserve">'+escapeHtml(line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,''))+'</w:t></w:r></w:p>').join('');
  zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines+'</w:body></w:document>');
  saveFile(filename,await zip.generateAsync({type:'uint8array'}),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
function initWorkbench(week) {
  const doc=setDraftInput(week,'doc');
  const sql=setDraftInput(week,'sql');
  if(doc) {
    const names={1:'SRS',2:'entities',3:'schema',4:'queries',5:'normalization',6:'report',15:'final_report'};
    const field=document.querySelector('#doc-filename');
    field.value=names[week]+'.docx';
    document.querySelector('#save-doc').onclick=async()=>{try {await exportDoc(exportName(field.value,names[week],'docx'),doc.value)} catch(error) {alert(error.message)}};
  }
  if(sql) {
    const names={6:'environment',7:'create_tables',8:'insert_data',9:'select_queries',10:'join_set_subquery',11:'plsql_blocks',12:'cursors',13:'exceptions',14:'procedures',15:'triggers'};
    const field=document.querySelector('#sql-filename');
    field.value=names[week]+'.sql';
    document.querySelector('#save-sql').onclick=()=>saveFile(exportName(field.value,names[week],'sql'),sql.value,'text/plain');
    document.querySelector('#run-sql').onclick=()=>{
      const output=document.querySelector('#sql-result');
      const button=document.querySelector('#run-sql');
      const worker=new Worker('/sql-practice.js');
      button.disabled=true;
      output.textContent='Running…';
      const finish=text=>{clearTimeout(timer);worker.terminate();button.disabled=false;output.textContent=text;};
      const timer=setTimeout(()=>finish('Stopped after 5 seconds.'),5000);
      worker.onmessage=({data})=>finish(data);
      worker.onerror=()=>finish('SQLite could not start. Try again.');
      worker.postMessage(sql.value);
    };
  }
  if(document.querySelector('#er-board')) initErEditor(week);
  const submit=document.querySelector('#submit-week');
  if(submit && !classroom.admin) submit.onsubmit=async event=>{
    event.preventDefault();
    const status=document.querySelector('#submit-status');
    const button=submit.querySelector('button');
    button.disabled=true;
    status.textContent='Checking GitHub…';
    try {
      const result=await classroomApi('submit',{week,url:document.querySelector('#github-url').value});
      classroom=await classroomApi('classroom');
      status.textContent=(result.score===null?'Awaiting verification':result.score+' / 5')+' · '+result.report;
    } catch(error) {status.textContent=error.message}
    finally {button.disabled=false}
  };
}
let trackerWeek=1;
function renderAdmin() {
  const root=document.querySelector('#main');
  const e=escapeHtml;
  const week=trackerWeek;
  const students=new Map(classroom.roster.map(student=>[student.email,student]));
  const submissions=classroom.submissions.filter(row=>row.week===week);
  const submissionsByEmail=new Map(submissions.map(row=>[row.email,row]));
  for (const row of submissions) {
    if(!students.has(row.email)) students.set(row.email,{email:row.email});
  }
  const statuses=['Submitted','Needs review','Completed','Not completed'];
  const marks=Array.from({length:11},(_,i)=>i/2);
  const report=[...students.values()].map((student,i)=>{
    const row=submissionsByEmail.get(student.email);
    const status=row?.review_status || (row?.score===null?'Needs review':'Submitted');
    const repository=row?.url.match(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+/i)?.[0].replace(/\.git$/i,'');
    const repo=repository?'<a href="'+e(repository)+'" target="_blank" rel="noopener noreferrer">Open repository</a>':'—';
    const details=row?'<a href="'+e(row.url)+'" target="_blank" rel="noopener noreferrer">Open submission</a><details><summary>Details</summary><p>'+e(row.report)+'</p><p>'+e(new Date(row.submitted).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}))+' IST</p></details>':'—';
    return '<tr><td>'+(i+1)+'</td><td>'+e(student.registration_no||'—')+'</td><td><strong>'+e(student.student_name||student.email)+'</strong>'+(student.student_name?'<small>'+e(student.email)+'</small>':'')+'</td><td>'+repo+'</td><td>'+details+'</td>'+
      '<td>'+(row?'<select form="review-'+i+'" name="status" aria-label="Status for '+e(student.email)+'">'+statuses.map(value=>'<option'+(value===status?' selected':'')+'>'+value+'</option>').join('')+'</select>':'Not submitted')+'</td><td>'+
      (row?'<form id="review-'+i+'" data-review="'+e(row.email)+'"><select name="score" aria-label="Marks for '+e(student.email)+'"><option value="">Pending</option>'+marks.map(value=>'<option'+(value===row.score?' selected':'')+'>'+value+'</option>').join('')+'</select> <button>Save</button></form>':'—')+'</td></tr>';
  }).join('');
  const latest=classroom.weeks.reduce((max,row)=>row.is_open?Math.max(max,row.week):max,0);
  const next=latest+1;
  root.innerHTML='<section class="panel work-panel admin-tracker"><header class="tracker-heading"><div><h1>Admin panel</h1><p>Smart Retail Management System · Submission tracker</p></div><a href="#week-1">Student preview</a></header>'+
    '<p id="admin-status" role="status"></p><h2>Release weekly tasks</h2><div class="release-controls"><span>'+latest+' of 15 weeks open</span>'+
    (next<=15?'<button type="button" data-week-toggle="'+next+'">Open Week '+next+'</button>':'')+
    (latest>0?'<button type="button" data-week-toggle="'+latest+'">Lock Week '+latest+'</button>':'')+'</div>'+
    '<div class="tracker-toolbar"><label for="track-week">Track week</label><select id="track-week">'+course.map((lesson,i)=>'<option value="'+(i+1)+'"'+(week===i+1?' selected':'')+'>Week '+(i+1)+' · '+e(lesson.title)+(isWeekOpen(i+1)?'':' · Locked')+'</option>').join('')+'</select>'+instructionLink(week)+'</div>'+
    '<p>'+e(course[week-1].lead)+'</p><p><strong>'+submissions.length+'</strong> submitted · <strong>'+Math.max(0,students.size-submissions.length)+'</strong> awaiting submission</p>'+
    '<div class="table-scroll"><table class="er-table"><thead><tr><th rowspan="2">S.No.</th><th rowspan="2">Student ID<br>(Registration No.)</th><th rowspan="2">Student Name</th><th rowspan="2">GitHub Repository Link</th><th colspan="3">Week '+week+'</th></tr><tr><th>Submission Link</th><th>Status</th><th>Marks / 5</th></tr></thead><tbody>'+report+'</tbody></table></div>'+
    (report?'':'<p>No students on the roster yet.</p>')+
    '<h2>Student roster</h2><form id="approve-student"><input name="registration" maxlength="40" aria-label="Registration number" placeholder="Registration number"><input name="name" maxlength="100" aria-label="Student name" placeholder="Student name"><input name="email" required type="email" aria-label="Student email" placeholder="Student email"><button>Add or update</button></form></section>';
  root.querySelector('#track-week').onchange=event=>{trackerWeek=Number(event.target.value);renderAdmin()};
  const run=async(path,payload,button)=>{
    button.disabled=true;
    const status=document.querySelector('#admin-status');
    try {
      await classroomApi(path,payload);
      classroom=await classroomApi('classroom');
      if(location.hash==='#admin') {
        if(path==='week') trackerWeek=payload.week;
        renderAdmin();
        document.querySelector('#admin-status').textContent=path==='week'?'Week '+payload.week+(payload.open?' is open.':' is locked.'):'Saved.';
      }
    } catch(error) {status.textContent=error.message;status.scrollIntoView();}
    finally {button.disabled=false}
  };
  root.querySelectorAll('[data-week-toggle]').forEach(button=>button.onclick=()=>{const week=Number(button.dataset.weekToggle);run('week',{week,open:!isWeekOpen(week)},button)});
  root.querySelectorAll('[data-review]').forEach(form=>form.onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(form);
    const score=data.get('score');
    run('score',{week,email:form.dataset.review,status:data.get('status'),score:score===''?null:Number(score)},form.querySelector('button'));
  });
  const roster=root.querySelector('#approve-student');
  roster.onsubmit=event=>{event.preventDefault();run('roster',Object.fromEntries(new FormData(roster)),roster.querySelector('button'))};
}
function erLayout(model) {
  const shapes=[];
  const lines=[];
  for(const node of model.nodes) {
    const x=node.x+80, y=node.y+25;
    shapes.push({id:node.id,kind:'entity',x,y,label:node.name});
    node.attributes.forEach((value,i)=>{
      const col=i%5;
      const offset=Math.min(node.attributes.length-i+col,5);
      const shape={id:node.id+'-a'+i,kind:'attribute',x:x+(col-(offset-1)/2)*128,y:y+(i<5?86:-86),label:value.replace(/^\*\s*/,''),key:value.startsWith('*')};
      shapes.push(shape);
      lines.push({from:node.id,to:shape.id});
    });
  }
  for(const [i,edge] of model.edges.entries()) {
    const a=shapes.find(shape=>shape.id===edge.from);
    const b=shapes.find(shape=>shape.id===edge.to);
    if(!a || !b)continue;
    const shape={id:'relationship-'+i,kind:'relationship',x:(a.x+b.x)/2,y:(a.y+b.y)/2,label:edge.label};
    shapes.push(shape);
    lines.push({from:edge.from,to:shape.id},{from:shape.id,to:edge.to});
  }
  return {shapes,lines};
}
function erSvg(model,viewport) {
  const {shapes,lines}=erLayout(model);
  const coordinates=new Map(shapes.map(shape=>[shape.id,shape]));
  const connectors=lines.map(({from,to})=>{
    const a=coordinates.get(from),b=coordinates.get(to);
    return '<line x1="'+a.x+'" y1="'+a.y+'" x2="'+b.x+'" y2="'+b.y+'" stroke="#f05a24" stroke-width="2"/>';
  }).join('');
  const symbols=shapes.map(shape=>{
    const {id,kind,x,y,label,key}=shape;
    const mark=kind==='entity'?'<rect x="-75" y="-21" width="150" height="42"/>' :
      kind==='attribute'?'<ellipse rx="61" ry="20"/>' : '<polygon points="0,-29 80,0 0,29 -80,0"/>';
    const short=label.length>19?label.slice(0,18)+'…':label;
    return '<g '+(kind==='entity'?'data-node="'+id+'" ':'')+'transform="translate('+x+' '+y+')"><title>'+escapeHtml(label)+'</title><g fill="#ffffff" stroke="#f05a24" stroke-width="2">'+mark+'</g><text text-anchor="middle" dominant-baseline="central"'+(key?' text-decoration="underline"':'')+'>'+escapeHtml(short)+'</text></g>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+viewport.join(' ')+'" font-family="sans-serif" font-size="14">'+connectors+symbols+'</svg>';
}
function erDrawio(model) {
  const {shapes,lines}=erLayout(model);
  const nodes=shapes.map(shape=>{
    const [width,height,style]=shape.kind==='attribute'?[122,40,'ellipse;']:shape.kind==='relationship'?[160,58,'rhombus;']:[150,42,''];
    return '<mxCell id="'+shape.id+'" value="'+escapeHtml(shape.label)+'" style="'+style+'whiteSpace=wrap;html=0;'+(shape.key?'fontStyle=4;':'')+'" vertex="1" parent="1"><mxGeometry x="'+(shape.x-width/2)+'" y="'+(shape.y-height/2)+'" width="'+width+'" height="'+height+'" as="geometry"/></mxCell>';
  }).join('');
  const edges=lines.map((edge,i)=>'<mxCell id="line-'+i+'" edge="1" style="endArrow=none;" source="'+edge.from+'" target="'+edge.to+'" parent="1"><mxGeometry relative="1" as="geometry"/></mxCell>').join('');
  return '<mxfile><diagram name="ER model"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'+nodes+edges+'</root></mxGraphModel></diagram></mxfile>';
}
function initErEditor(week) {
  const model=readDraft(week,'er',{nodes:[],edges:[]});
  const board=document.querySelector('#er-board');
  const manager=document.querySelector('#er-manage');
  const edgeForm=document.querySelector('#add-edge');
  const addForm=document.querySelector('#add-entity');
  const viewport=[-300,-135,1500,840];
  const save=()=>writeDraft(week,'er',model);
  const attributes=value=>value.split(',').map(name=>name.trim()).filter(Boolean).slice(0,10);
  function paint() {board.innerHTML=erSvg(model,viewport);}
  function refresh() {
    paint();
    for(const select of edgeForm.querySelectorAll('select')) {
      const previous=select.value;
      select.innerHTML=model.nodes.map(node=>'<option value="'+node.id+'">'+escapeHtml(node.name)+'</option>').join('');
      if(model.nodes.some(node=>node.id===previous))select.value=previous;
    }
    board.dataset.empty=model.nodes.length ? '' : 'Add an entity to begin.';
    manager.innerHTML='<h4>Entities</h4><button type="button" data-clear-er'+(model.nodes.length||model.edges.length?'':' disabled')+'>Clear all</button>'+model.nodes.map((node,i)=>'<form data-entity="'+i+'"><input required name="name" maxlength="40" aria-label="Entity name" value="'+escapeHtml(node.name)+'"><input name="attributes" maxlength="400" aria-label="Attributes, separated by comma" value="'+escapeHtml(node.attributes.join(', '))+'"><button>Save entity</button><button type="button" data-delete-entity="'+i+'">Delete entity</button></form>').join('')+
      '<h4>Relationships</h4>'+model.edges.map((edge,i)=>'<form data-edge="'+i+'"><span>'+escapeHtml(model.nodes.find(node=>node.id===edge.from)?.name||'')+' ↔ '+escapeHtml(model.nodes.find(node=>node.id===edge.to)?.name||'')+'</span><input name="label" required maxlength="45" aria-label="Relationship label" value="'+escapeHtml(edge.label)+'"><button>Save relationship</button><button type="button" data-delete="'+i+'">Delete relationship</button></form>').join('')+
      (model.edges.length?'':'<p>No relationships yet.</p>');
  }
  manager.onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(event.target);
    if(event.target.dataset.entity!==undefined) {
      const node=model.nodes[Number(event.target.dataset.entity)];
      const name=data.get('name').trim();
      if(!name)return;
      node.name=name;node.attributes=attributes(data.get('attributes'));
    } else {
      const label=data.get('label').trim();
      if(!label)return;
      model.edges[Number(event.target.dataset.edge)].label=label;
    }
    save();refresh();
  };
  manager.onclick=event=>{
    if(event.target.closest('[data-clear-er]')) {
      if(!confirm('Clear the entire ER diagram? This removes all entities and relationships.'))return;
      model.nodes.length=0;model.edges.length=0;save();refresh();return;
    }
    const entityButton=event.target.closest('[data-delete-entity]');
    if(entityButton) {
      const i=Number(entityButton.dataset.deleteEntity),node=model.nodes[i];
      if(!node || !confirm('Delete '+node.name+' and its connected relationships?'))return;
      model.nodes.splice(i,1);model.edges=model.edges.filter(edge=>edge.from!==node.id && edge.to!==node.id);
      save();refresh();return;
    }
    const button=event.target.closest('[data-delete]');
    if(!button)return;
    model.edges.splice(Number(button.dataset.delete),1);
    save();refresh();
  };
  let drag=null;
  board.onpointerdown=event=>{
    const group=event.target.closest('[data-node]');
    if(!group || drag)return;
    drag={node:model.nodes.find(node=>node.id===group.dataset.node),x:event.clientX,y:event.clientY};
    board.setPointerCapture(event.pointerId);
  };
  board.onpointermove=event=>{
    if(!drag)return;
    const bounds=board.querySelector('svg').getBoundingClientRect();
    drag.node.x=Math.max(0,Math.min(880,drag.node.x+(event.clientX-drag.x)*viewport[2]/bounds.width));
    drag.node.y=Math.max(0,Math.min(520,drag.node.y+(event.clientY-drag.y)*viewport[3]/bounds.height));
    drag.x=event.clientX;drag.y=event.clientY;
    paint();
  };
  board.onlostpointercapture=()=>{if(drag)save();drag=null};
  addForm.onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(addForm),name=data.get('name').trim();
    if(!name || model.nodes.length>=24)return;
    const i=model.nodes.length;
    model.nodes.push({id:crypto.randomUUID(),name,attributes:attributes(data.get('attributes')),x:20+i%3*365,y:20+Math.floor(i/3)%3*185});
    addForm.reset();save();refresh();
  };
  edgeForm.onsubmit=event=>{
    event.preventDefault();
    const values=new FormData(edgeForm);
    const from=values.get('from'),to=values.get('to'),label=values.get('label').trim();
    if(!from || !to || from===to || !label || model.edges.length>=40)return;
    model.edges.push({from,to,label});save();refresh();
  };
  document.querySelector('#save-svg').onclick=()=>saveFile('ER_diagram.svg',erSvg(model,viewport),'image/svg+xml');
  document.querySelector('#save-er').onclick=()=>saveFile('ER_diagram.drawio',erDrawio(model),'application/xml');
  refresh();
}

importScripts('/vendor/sql-wasm.js');
self.onmessage=async ({data:script})=>{
  let db;
  try {
    const SQL=await initSqlJs({locateFile:file=>'/vendor/'+file});
    db=new SQL.Database();
    const results=[];
    for(const statement of db.iterateStatements(script.slice(0,60000))) {
      const columns=statement.getColumnNames();
      const lines=[];
      let more=false;
      while(statement.step()) {
        if(lines.length===100) {more=true;break;}
        lines.push(statement.get().map(value=>value===null?'NULL':String(value).slice(0,250)).join(' | '));
      }
      if(columns.length) results.push(columns.join(' | ')+'\n'+lines.join('\n')+(more?'\n… output limited to 100 rows':''));
      if(results.length===20) break;
    }
    self.postMessage(results.join('\n\n') || 'Executed successfully. No result rows.');
  } catch(error) { self.postMessage(error.message); }
  finally {if(db)db.close();}
};

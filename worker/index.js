const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
function guard(ok,status=403){if(!ok)throw status}
const max=100
async function processRequest(req,DB){
 const url=new URL(req.url),p=url.pathname
 const id=req.headers.get('oai-authenticated-user-id'),email=(req.headers.get('oai-authenticated-user-email')||'').trim().toLowerCase()
 if(p=='/health'){await DB.prepare('SELECT rev FROM versions LIMIT 1').first();return json({ok:true})}
 guard(id&&email,401)
 const sql=(q,...v)=>v.length?DB.prepare(q).bind(...v):DB.prepare(q)
 const all=async(q,...v)=>(await sql(q,...v).all()).results
 const post=req.method=='POST'
 guard(post||req.method=='GET',405)
 if(post)guard(req.headers.get('Origin')===url.origin&&req.headers.get('content-type')==='application/json')
 let owner=await sql('SELECT uid FROM members WHERE slot=-1').first()
 let admin=owner?.uid===id
 let user=admin?{role:9,slot:-1}:await sql('SELECT * FROM members WHERE enabled=1 AND slot>=0 AND email=? AND (uid IS NULL OR uid=?)',email,id).first()
 guard(user)
 if(!admin&&!user.uid){let update=await sql('UPDATE members SET uid=? WHERE email=? AND enabled=1 AND uid IS NULL',id,email).run();guard(update.meta.changes===1)}
 if(!p.startsWith('/api/')){
 let path=p==='/'?'/index.html':p
 guard(Object.hasOwn(files,path),404)
 return new Response(files[path],{headers:{'Content-Type':(path.endsWith('html')?'text/html':path.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8','Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}})
 }
 const row=await sql('SELECT rev,data FROM versions ORDER BY rev DESC LIMIT 1').first()
 let rev=row?.rev||0, state=row?JSON.parse(row.data):null,role=user.role
 const input=post?await req.json():{}
 const log=msg=>sql('INSERT INTO audit(actor,action) VALUES(?,?)',email,msg)
 if(p==='/api/state'&&!post){
 if(admin)return json({rev,state,role})
 guard(state&&state.ops.staff[user.slot])
 const {ops,db}=state
 const view={staff:ops.staff[user.slot]}
 if(role===0)view.stays=db.map(({u,n,a,b,s},k)=>({u,n,a,b,s,k})).filter(r=>r.s<2)
 if([1,2,7].includes(role))view.stock=ops.stock.map((a,i)=>({...a,i})).filter(a=>role===7||a.kind===role-1)
 if([3,5].includes(role))view.jobs=Object.entries(ops.blocks).filter(([,v])=>+v.staff===user.slot)
 if(role===4)view.activities=ops.activities.map((a,i)=>({...a,visits:ops.orders.filter(o=>o.activity===i).map(o=>({date:o.visit,n:o.person,q:o.items[0].q}))}))
 if(role===6)view.finance={paid:ops.receipts.reduce((s,r)=>s+r.amount,0)+ops.orders.filter(o=>!o.room).reduce((s,r)=>s+r.amount,0),expenses:ops.expenses}
 return json({role,rev,view})
 }
 if(p==='/api/control'&&!post&&admin)return json({accounts:await all('SELECT slot,email,role,enabled FROM members WHERE slot>=0'),history:await all('SELECT rev,created,author,reason FROM versions ORDER BY rev DESC LIMIT 100'),audit:await all('SELECT * FROM audit ORDER BY id DESC LIMIT 15')})
 if(p==='/api/export'&&admin&&!post)return json({rev,state})
 guard(post)
 if(p==='/api/account'&&admin){
 const {slot,role:level,enabled}=input,addr=String(input.email).trim().toLowerCase()
 guard(Number.isInteger(slot)&&slot>=0&&state.ops.staff[slot]&&Number.isInteger(level)&&level>=0&&level<=7&&(!enabled||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr))&&addr!==email,400)
 guard(!addr||!await sql('SELECT slot FROM members WHERE email=? AND slot<>?',addr,slot).first(),409)
 await DB.batch([sql('INSERT INTO members(slot,email,role,enabled) VALUES(?,?,?,?) ON CONFLICT(slot) DO UPDATE SET uid=CASE WHEN members.email=excluded.email THEN members.uid ELSE NULL END,email=excluded.email,role=excluded.role,enabled=excluded.enabled',slot,addr||null,level,+!!enabled),log('account '+slot+' / role '+level+' / '+(enabled?'on':'off'))])
 return json({ok:true})
 }
 guard(input.rev===rev,409)
 let reason='save'
 if(admin&&p==='/api/save'){
 state=input.state;guard(Array.isArray(state?.db)&&Array.isArray(state?.ops?.staff)&&Array.isArray(state.ops.orders),400)
 if(!rev)reason='initial'
 }else if(admin&&p==='/api/restore'){
 let copy=await sql('SELECT data FROM versions WHERE rev=?',input.target).first()
 guard(copy,404);state=JSON.parse(copy.data);reason='restore #'+input.target
 }else if(admin&&p==='/api/backup'){guard(state);reason='backup'}
 else if(!admin&&p==='/api/task'){
 const {k,q,n}=input,{ops,db}=state,staff=ops.staff[user.slot]
 const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Africa/Cairo'})
 guard(staff);reason='role '+role
 if(role===0){
 let r=db[k];guard(Number.isInteger(k)&&r&&r.s===0&&r.a<=date&&r.b>date&&!ops.blocks[r.u]);r.s=1
 }else if([3,5].includes(role)){
 guard(ops.blocks[k]&&+ops.blocks[k].staff===user.slot);delete ops.blocks[k]
 }else{
 guard(Number.isInteger(k)&&Number.isInteger(q)&&q>0&&q<=10000,400)
 if(role===6){guard(typeof n==='string'&&n.trim()&&n.length<100);ops.expenses.push({date,label:n,amount:q})}
 else if(role===4){
 let a=ops.activities[k];guard(a&&typeof n==='string'&&n.trim()&&n.length<100&&ops.orders.filter(o=>o.activity===k&&o.visit===date).reduce((s,o)=>s+o.items[0].q,0)+q<=a.cap)
 ops.orders.push({kind:8,date,label:['نقدي','Cash'],by:staff.n,items:[{n:a.n,q,amount:q*a.price}],amount:q*a.price,activity:k,visit:date,person:n})
 }else{
 let a=ops.stock[k];guard(a&&(role===7||([1,2].includes(role)&&a.kind===role-1)))
 let delta=role===7&&input.receive?q:-q;guard(a.qty+delta>=0,400)
 a.qty+=delta;ops.moves.unshift({date,n:a.n,q:delta,label:staff.n})
 if(role!==7)ops.orders.push({kind:role+4,date,label:['نقدي','Cash'],by:staff.n,items:[{n:a.n,q,amount:q*a.price}],amount:q*a.price})
 }
 }
 }else throw 403
 let data=JSON.stringify(state);guard(new TextEncoder().encode(data).length<1700000,413)
 let batch=[sql('INSERT INTO versions(rev,data,author,reason) VALUES(?,?,?,?)',rev+1,data,email,reason),sql('DELETE FROM versions WHERE rev<=?',rev+1-max)]
 if(admin){if(reason.startsWith('restore'))batch.push(sql('UPDATE members SET enabled=0 WHERE slot>=0'),log(reason))
 if(!rev||state.ops.staff.length!==JSON.parse(row.data).ops.staff.length)state.ops.staff.forEach((m,i)=>batch.push(sql('INSERT OR IGNORE INTO members(slot,role) VALUES(?,?)',i,+m.role)))}
 try{await DB.batch(batch)}catch(err){if(String(err).includes('UNIQUE'))throw 409;throw err}
 return json({rev:rev+1})
}
export default {async fetch(req,env){try{return await processRequest(req,env.DB)}catch(e){return json({error:'Request failed'},typeof e==='number'?e:500)}}}

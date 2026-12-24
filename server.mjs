import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {timingSafeEqual,createHash} from 'node:crypto'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const env=process.env, dir=env.DATA_DIR||'data'
const owner=env.ADMIN_EMAIL?.trim().toLowerCase()
if(!owner?.includes('@'))throw Error('Set ADMIN_EMAIL')
const users=new Map(Object.entries(JSON.parse(env.STAFF_PASSWORDS_JSON||'{}')).map(([k,v])=>[k.toLowerCase(),v]))
users.set(owner,env.ADMIN_PASSWORD)
if([...users.values()].some(x=>typeof x!=='string'||x.length<16))throw Error('Set ADMIN_PASSWORD and any optional staff passwords to at least 16 characters.')
const port=Number(env.PORT||3000),origin=new URL(env.PUBLIC_URL||'http://localhost:'+port).origin
fs.mkdirSync(dir,{recursive:true,mode:0o700})
const db=new DatabaseSync(dir+'/camp.sqlite')
db.exec('PRAGMA busy_timeout=5000')
function transaction(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
const read=p=>fs.readFileSync(p,'utf8')
if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='versions'").get())transaction(()=>{
 db.exec(read('drizzle/0000_camp.sql'))
 db.prepare('INSERT INTO members(slot,role,enabled,uid) VALUES(-1,9,1,?)').run(owner)
 if(env.IMPORT_JSON){
  const {rev,state}=JSON.parse(read(env.IMPORT_JSON))
  if(!Number.isInteger(rev)||!Array.isArray(state.db)||!Array.isArray(state.ops.staff))throw Error('Invalid snapshot')
  db.prepare("INSERT INTO versions(rev,data,author,reason) VALUES(?,?,?,'migration')").run(rev,JSON.stringify(state),owner)
  state.ops.staff.forEach((r,i)=>db.prepare('INSERT INTO members(slot,role,enabled) VALUES(?,?,0)').run(i,+r.role))
 }
})
const DB={prepare(q){const s=db.prepare(q);let args=[];return {bind(...a){args=a;return this},first(){return s.get(...args)},run(){return {meta:s.run(...args)}},all(){return {results:s.all(...args)}}}},batch:a=>transaction(()=>a.map(s=>s.run()))}
const files=Object.fromEntries(['index.html','ops.css','app.js','ops.js','cloud.js'].map(n=>['/'+n,read('ui/'+n)]))
const code=read('worker/index.js')+'\nconst files='+JSON.stringify(files)
const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default
const digest=x=>createHash('sha256').update(x).digest()
createServer(async(req,res)=>{
 try{
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Frame-Options','DENY')
 if(req.url==='/health'){res.end('OK');return}
 const raw=Buffer.from((req.headers.authorization||'').replace(/^Basic /i,''),'base64').toString()
 const i=raw.indexOf(':'),email=raw.slice(0,i).trim().toLowerCase(),expected=users.get(email)
 if(!expected||i<1||!timingSafeEqual(digest(expected),digest(raw.slice(i+1)))){res.writeHead(401,{'WWW-Authenticate':'Basic realm="Micheal House", charset="UTF-8"'});res.end('Sign in');return}
 if(!['GET','POST'].includes(req.method)){res.writeHead(405);res.end();return}
 const headers={'oai-authenticated-user-id':email,'oai-authenticated-user-email':email,'origin':req.headers.origin||'','content-type':req.headers['content-type']||''}
 let body
 if(req.method==='POST'){let a=[],n=0;for await(const b of req){n+=b.length;if(n>1900000){res.writeHead(413);res.end();return}a.push(b)}body=Buffer.concat(a)}
 const response=await worker.fetch(new Request(origin+req.url,{headers,method:req.method,body}),{DB})
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
 }catch{res.writeHead(500);res.end('Request failed')}
}).listen(port,env.PUBLIC_URL?'0.0.0.0':'127.0.0.1')

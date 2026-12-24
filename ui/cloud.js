let version=0,portal=null,working=false
const access=[...roles.slice(0,6),['المالية','Finance'],['المخازن','Inventory']]
const rights=[['تسجيل وصول الضيوف','Guest check-in'],['مبيعات المطعم النقدية','Restaurant cash orders'],['مبيعات الكافيه النقدية','Café cash orders'],['إنهاء مهام التنظيف المسندة','Assigned cleaning tasks'],['تسجيل مشاركي اليوم نقدًا','Cash activity bookings today'],['إنهاء مهام الصيانة المسندة','Assigned maintenance tasks'],['عرض المقبوضات وتسجيل المصروفات','View collections and record expenses'],['توريد وصرف المخزون','Receive and issue stock']]
async function api(path,data){
 let res=await fetch('/api/'+path,{cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,rev:version})}:{})})
 if(!res.ok)throw res.status
 return res.json()
}
function failure(code){
 document.body.classList.remove('busy');working=false;dlg.close()
 $('header').innerHTML=''
 $('main').innerHTML=block('Micheal House',({401:t('سجّل الدخول بحسابك','Please sign in'),403:t('الحساب غير مفعّل أو لا يملك الصلاحية.','This account is inactive or lacks permission.'),409:t('تغيّرت البيانات أو البريد مستخدم. لم تُحفظ العملية. حدّث البيانات وأعد المحاولة.','Data changed or email in use. Changes not saved. Reload and retry.'),413:t('تجاوزت البيانات سعة النسخة التجريبية','Demo storage limit reached')})[code]||t('تعذر تأكيد العملية. أعد تحميل البيانات للتحقق.','Could not confirm this operation. Reload to check.')+' ')+btn(t('إعادة التحميل','Reload'),'location.reload()')
}
async function lock(fn){if(working)return;working=true;document.body.classList.add('busy');try{await fn()}catch(e){failure(e)}finally{working=false;document.body.classList.remove('busy')}}
function cloudBar(){return '<div class="sync noprint"><b id="sync">'+t('سحابي · إصدار ','Cloud · Version ')+version+'</b>'+btn(t('تحديث','Refresh'),'loadCloud()')+(portal?'':btn(t('الحسابات والصلاحيات','Access control'),'control(0)')+btn(t('النسخ الاحتياطي','Backups'),'control(1)'))+'</div>'}
async function loadData(){let r=await api('state');version=r.rev;portal=r.view?{...r.view,role:r.role}:null
 if(!portal){if(!r.state){let x=await api('save',{state:{db,ops}});version=x.rev}else{db=r.state.db;ops=r.state.ops}}
 carts={5:{},6:{}};filter=0;q='';render()}
function loadCloud(){lock(loadData)}
function commit(){return lock(async()=>{let x=await api('save',{state:{db,ops}});version=x.rev;$('#sync').textContent=t('تم الحفظ · إصدار ','Saved · Version ')+version})}
let management
dlg.addEventListener('close',()=>{if(!dlg.open)dlg.classList.remove('wide')})
async function control(which){await lock(async()=>{management=await api('control');showControl(which)})}
function showControl(which){
 dlg.close();dlg.classList.add('wide')
 let {history,accounts,audit}=management
 popup(which?t('النسخ الاحتياطي','Backups'):t('حسابات الموظفين','Staff accounts'),which?
 '<p>'+t('تُحفظ آخر 100 نسخة من بيانات التشغيل تلقائيًا. الاستعادة توقف دخول الموظفين حتى تعيد تفعيل حساباتهم.','The last 100 operational versions are retained. Restoring disables staff access until reactivated.')+'</p>'+btn(t('نسخة الآن','Snapshot'),'snapshot()','main')+btn(t('تنزيل JSON','Download JSON'),'downloadBackup()')+history.map(h=>row2('<b>#'+h.rev+' · '+h.created+' UTC</b><small>'+esc(h.author)+' · '+esc(h.reason)+'</small>',h.rev==version?t('الحالية','Current'):btn(t('استعادة','Restore'),'restoreVersion('+h.rev+')'))).join(''):
 '<p>'+t('المالك فقط يدير الحسابات والنسخ. يتطلب الدخول بريدًا مفعّلًا وإذن مشاركة الموقع لنفس الحساب. لا يرسل الحفظ دعوات.','Owner-only administration. Staff need both an enabled email and site access. Saving does not send invitations.')+'</p>'+ops.staff.map((m,i)=>{let a=accounts.find(x=>x.slot==i);return row2('<b>'+safe(m.n)+' · '+tr(access[a?.role??m.role])+'</b><small>'+esc(a?.email||'—')+' · '+tr(rights[a?.role??m.role])+'</small>','<i class="'+(a?.enabled?'':'gold')+'">'+(a?.enabled?t('مفعّل','Enabled'):t('موقوف','Disabled'))+'</i>'+btn(t('إدارة','Manage'),'accountForm('+i+')'))}).join('')+'<details><summary>'+t('سجل إدارة الدخول','Access log')+'</summary>'+audit.map(x=>'<p>'+x.created+' UTC · '+esc(x.actor)+' · '+esc(x.action)+'</p>').join('')+'</details>')
}
function accountForm(i){
 let a=management.accounts.find(x=>x.slot==i)||{role:ops.staff[i].role};dlg.close();dlg.classList.remove('wide')
 popup(safe(ops.staff[i].n),'<form id="member">'+input(t('بريد حساب الدخول','Sign-in email'),'email',a.email||'','email').replace('required','')+select(t('الصلاحية','Access'), 'role',rights,a.role)+select(t('الحالة','Status'),'enabled',[['موقوف','Disabled'],['مفعّل','Enabled']],a.enabled)+'<button class="main">'+t('حفظ','Save')+'</button></form>')
 $('#member').onsubmit=e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));if(+f.enabled&&!f.email)return alert(t('أدخل البريد','Email required'));lock(async()=>{await api('account',{slot:i,email:f.email,role:+f.role,enabled:!!+f.enabled});management=await api('control');showControl(0)})}
}
function snapshot(){lock(async()=>{version=(await api('backup',{})).rev;render();management=await api('control');showControl(1)})}
function restoreVersion(target){if(confirm(t('ستستبدل البيانات الحالية وتتوقف حسابات الموظفين. متابعة؟','Replace current records and disable staff accounts?')))lock(async()=>{await api('restore',{target});dlg.close();await loadData()})}
function downloadBackup(){lock(async()=>{let data=await api('export'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.download='Micheal-House-'+today+'-v'+data.rev+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)})}
function staffRender(){
 let v=portal
 $('header').innerHTML='<strong>Micheal House</strong>'+safe(v.staff.n)+btn(t('English','العربية'),'switchLanguage()')+btn(dark?'☀':'☾','mode()')
 document.documentElement.dir=ar?'rtl':'ltr';document.documentElement.lang=ar?'ar':'en';document.body.classList.toggle('dark',dark)
 let body=''
 if(v.stays)body=v.stays.map(r=>row2(r.u+' · '+nameOf(r)+' · '+fmt(r.a),!r.s&&r.a<=today&&today<r.b?btn(t('وصول','Check in'),'task('+r.k+')'):status(r.s))).join('')
 if(v.stock)body=v.stock.map(a=>row2(safe(a.n)+' · '+a.qty,btn(v.role==7?t('حركة','Stock'):money(a.price),'task('+a.i+')'))).join('')
 if(v.jobs)body=v.jobs.map(([u,b],i)=>row2(esc(u)+' · '+esc(b.note),btn(t('تم','Complete'),'task('+i+')'))).join('')
 if(v.activities)body=v.activities.map((a,i)=>row2(safe(a.n)+' · '+money(a.price)+'<small>'+a.visits.filter(b=>b.date==today).map(b=>esc(b.n)+' × '+b.q).join(' · ')+'</small>',btn(t('حجز اليوم','Book today'),'task('+i+')'))).join('')
 if(v.finance)body=money(v.finance.paid)+btn(t('إضافة مصروف','Add expense'),'task(0)')+v.finance.expenses.map(e=>row2(safe(e.label),money(e.amount))).join('')
 $('main').innerHTML=cloudBar()+block(tr(rights[v.role]),body||empty())
}
function task(k){let v=portal,r=v.role;popup(tr(rights[r]),'<form id="action">'+([4,6].includes(r)?input(r==4?t('المشارك','Participant'):t('البند','Description'),'n'):'')+(r==7?select(t('حركة','Movement'),'receive',[['صرف','Issue'],['توريد','Receive']]):'')+([0,3,5].includes(r)?'':num(r==6?t('المبلغ','Amount'):t('العدد','Quantity'),'q',1,1,10000))+'<button class="main">'+t('تأكيد','Confirm')+'</button></form>');$('#action').onsubmit=e=>{e.preventDefault();let f=Object.fromEntries(new FormData(e.target));lock(async()=>{await api('task',{k:v.jobs?v.jobs[k][0]:k,q:+f.q,n:f.n,receive:!!+f.receive});dlg.close();await loadData()})}}
loadCloud()

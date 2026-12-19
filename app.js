import {money,sources,groups,total,currentMonth,shift,empty,validMonth,monthTitle,amount,validate,cents,makeRow,updateAmount,checkBook,activeSources,reconcile,parseChanges,applyOperations,localAnswer,hasGroup,guess,series,summary} from './ledger.js'
import {openBook,writeBook,request,download,reminder,prepare,hasDeviceKey,readDeviceKey,saveDeviceKey,forgetDeviceKey} from './storage.js?v=6'
import {deepseek,verifyDeepSeekKey} from './deepseek.js?v=6'
import {esc,button as btn,entry,choice,options,note,aiOn,header,content,dock,promptText} from './view.js?v=6'
import {icon} from './icons.js'

const $=id=>document.getElementById(id)
const sheet=$('sheet'),main=$('main')
const previous=shift(currentMonth(),-1)
const direct=location.hostname.endsWith('.github.io')||!!document.querySelector('meta[name="static-pages"]')
const s={
  book:{},revision:0,month:previous,end:previous,tab:'month',range:6,group:'',source:'',
  draft:null,warnings:[],undo:[],feedback:'',images:[],messages:[],busy:'',
  caps:{direct},useAI:false,selected:''
}
const saved=()=>s.book[s.month]
const working=()=>s.draft||saved()||empty(s.month)
const knownMonths=()=>Object.keys(s.book).sort().reverse()
const primary=(act,title,val='')=>btn(act,title,'primary wide',val)
async function api(op,body){
  if(!s.caps.direct)return request(op,body)
  const key=await readDeviceKey()
  if(!key)throw Object.assign(Error('请重新连接 DeepSeek。'),{status:401})
  return deepseek(op,body,key)
}
let timer,confirmAction,recognition
function toast(text){
  if(sheet.open){
    $('error').textContent=text
    $('error').scrollIntoView({block:'nearest'})
    return
  }
  const e=$('notice')
  clearTimeout(timer)
  e.hidden=false;e.textContent=text
  timer=setTimeout(()=>e.hidden=true,3600)
}
function close(){
  sheet.close()
  sheet.replaceChildren()
  confirmAction=null
}
function show(title,html){
  $('notice').hidden=true
  sheet.innerHTML=`<div class="sheet-wrap"><div class="line sheet-head"><h2 id="sheet-title">${esc(title)}</h2>${btn('close',icon('close',19),'close','','关闭')}</div><div class="sheet-body">${html}<div id="error" role="alert"></div></div></div>`
  if(!sheet.open)sheet.showModal()
  sheet.scrollTop=0
}
function confirm(title,details,yes,run,danger=false){
  confirmAction=run
  show(title,note(esc(details))+`<div class="confirm">${btn('close','返回','secondary')}${btn('confirmed',esc(yes),'primary'+(danger?' destructive':''))}</div>`)
}
function inputState(){
  const box=$('message'),a=$('action')
  const send=box.value.trim().length>0
  a.dataset.act=send?'send':'voice'
  a.setAttribute('aria-label',send?'发送':'语音输入')
  a.classList.toggle('submit',send)
  a.innerHTML=icon(send?'send':'mic',22)
  box.style.height='auto'
  box.style.height=Math.min(98,box.scrollHeight)+'px'
}
function render(position='stay',clear=false){
  const scroll=main.scrollTop,text=clear?'':$('message')?.value||''
  $('header').innerHTML=header(s)
  main.innerHTML=content(s)
  $('dock').innerHTML=dock(s)
  if($('message')){$('message').value=text;inputState()}
  main.scrollTop=position==='end'?main.scrollHeight:position==='top'?0:scroll
}
async function wait(label,run,position='top'){
  if(s.busy)return
  s.busy=label
  render('end')
  try{await run()}finally{s.busy='';render(position)}
}
async function persist(book){
  Object.assign(s,await writeBook(book,s.revision))
}
function resetDraft(){
  Object.assign(s,{draft:null,selected:'',undo:[],images:[],warnings:[],feedback:'',source:'',messages:[]})
}
function go(m){
  if(!validMonth(m))throw Error('请选择月份')
  if(s.draft&&m!==s.month)return confirm('还有未保存的修改','切换月份会放弃本次草稿。已保存的账单不会变化。','放弃并切换',()=>{resetDraft();go(m)},true)
  close()
  Object.assign(s,{month:m,tab:'month',source:'',selected:'',messages:[]})
  render('top',true)
}
function putDraft(bill,feedback='',extra={}){
  const draft=validate(bill)
  s.undo.push({draft:s.draft,warnings:s.warnings,images:s.images,feedback:s.feedback})
  if(s.undo.length>30)s.undo.shift()
  Object.assign(s,{draft,feedback,source:'',selected:'',messages:[],tab:'month'},extra)
  close()
  render('top')
}
function months(){
  const rows=[...new Set([previous,currentMonth(),...knownMonths()])].sort().reverse()
  show('选择月份',`<div class="date-row"><input id="date" aria-label="账单月份" type="month" min="1900-01" max="2199-12" value="${s.month}">${btn('go-date','打开','secondary')}</div>`+
    choice('month',rows.map(m=>[m,monthTitle(m),s.book[m]?money(total(s.book[m])):'待记账']),s.month))
}
function range(){
  show('趋势时段',choice('period',[[6,'近半年'],[12,'近一年']],s.range)+`<label for="date">截至月份</label><div class="date-row"><input id="date" aria-label="截至月份" type="month" min="1900-01" max="2199-12" value="${s.end}">${btn('end','应用','secondary')}</div>`+note('按已保存月份计算，草稿保留在「月账单」。'))
}
function keyPrompt(after=null,label='验证并保存',error=''){
  confirmAction=after
  show('连接 DeepSeek',
    (error?note(esc(error)):'')+
    `<label for="key">DeepSeek API Key</label><input id="key" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="170" placeholder="粘贴新密钥">`+
    note('密钥加密保存在此浏览器。所选截图、调整和问答所需的账单数据将直接发给 DeepSeek，按你的账户计费。')+
    primary('save-key',label)+
    `<div class="line"><a class="key-link" href="https://platform.deepseek.com/api_keys" target="_blank" rel="noopener noreferrer">获取密钥 ↗</a><span class="hint">输入「清除密钥」可移除</span></div>`)
}
async function withService(task,label){
  if(!s.caps.direct)return task()
  const resume=()=>withService(task,label)
  if(!aiOn(s))return keyPrompt(resume,label)
  try{return await task()}
  catch(error){
    if(error.status!==401)throw error
    s.caps.ai=false;s.useAI=false
    await forgetDeviceKey()
    keyPrompt(resume,label,'密钥已失效，请填写新密钥。')
  }
}
async function saveKey(){
  if(!s.caps.direct)return
  const field=$('key'),key=field.value.trim()
  const btn=sheet.querySelector('[data-act="save-key"]')
  if(btn.disabled)return
  const label=btn.textContent
  btn.disabled=true;field.readOnly=true
  btn.textContent='正在验证…';$('error').textContent=''
  try{
    await verifyDeepSeekKey(key)
    if($('key')!==field)return
    const resume=confirmAction
    await saveDeviceKey(key)
    if($('key')!==field){await forgetDeviceKey();return}
    field.value=''
    s.caps.ai=true;s.useAI=true
    close()
    if(resume)return resume()
    render();toast('已保存到此浏览器')
  }catch(error){
    if($('key')===field)throw error
  }finally{btn.disabled=false;field.readOnly=false;btn.textContent=label}
}
function removeKey(){
  if(!s.caps.direct)return connectAI()
  if(!aiOn(s))return toast('此浏览器没有保存密钥')
  return confirm('清除这台设备的密钥？','已保存的账单会保留。下次使用 DeepSeek 需要重新输入密钥。','清除密钥',async()=>{
    await forgetDeviceKey()
    s.caps.ai=false;s.useAI=false
    render();toast('已清除本机密钥')
  },true)
}
function connectAI(){
  if(s.caps.direct)return keyPrompt()
  if(!s.caps.local)return show('DeepSeek',note('当前站点暂未配置云端服务。'))
  const resume=s.caps.ai
  show('DeepSeek',aiOn(s)?primary('disable','停用 DeepSeek'):
    (resume?note('可使用本机服务中已有的密钥。'):'<label for="key">DeepSeek API Key</label><input id="key" type="password" autocomplete="off" maxlength="170" placeholder="请输入本机密钥">')+
    note('所选截图、调整和问答所需的信息会发送给 DeepSeek 并按用量计费。')+
    (resume?'':note('密钥仅在本机服务内存中暂存，最长 12 小时。'))+
    primary('connect','同意并启用 DeepSeek')+(resume&&!s.caps.env?btn('disable','移除本机暂存密钥','text-btn wide'):''))
}
function highlight(group){
  if(!saved()||s.draft||s.tab!=='month'||!groups.includes(group))return
  s.selected=s.selected===group?'':group
  for(const el of main.querySelectorAll('.segment'))el.setAttribute('aria-pressed',String(el.dataset.val===s.selected))
  for(const row of main.querySelectorAll('.category')){
    const active=row.dataset.val===s.selected
    row.setAttribute('aria-current',String(active))
    if(active)row.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
}
function listRows(source='',group=''){
  const b=working()
  const rows=b.rows.map((r,i)=>{
    if(source&&source!==r.source||group&&group!==r.group)return ''
    const adj=r.changes.length?`<small>${money(r.original)} ${r.changes.map(n=>(n<0?'−':'+')+money(Math.abs(n))).join(' ')}</small>`:''
    return entry('row',`${source?'':r.source+' · '}${esc(r.name)}${group?'':'<em>'+r.group+'</em>'}${adj}`,money(amount(r)),i)
  }).join('')
  show((source||'')+(group||'分类明细')+' · '+money(total(b,source,group)),(rows||note('还没有这一类支出。'))+
   note('点击条目可以调整金额和归类，确认保存后才会更新月报。')+btn('add',icon('plus',17)+' 补充一项','secondary wide',group||source))
}
function rowEditor(index=-1,preset=''){
  const b=working()
  const r=b.rows[index],source=r?.source||(sources.includes(preset)?preset:'手动'),group=r?.group||(groups.includes(preset)?preset:'其他')
  const name=r?.name||(groups.includes(preset)?preset:'')
  show(r?'编辑明细':'手动录入',`
  <div class="field-grid">
  <label>来源<select id="src">${options(sources,source)}</select></label>
  <label>归入分类<select id="group">${options(groups,group)}</select></label>
  </div>
  <label>原分类名<input id="name" maxlength="32" value="${esc(name)}" placeholder="留空使用上面的分类"></label>
  <label>计入金额（元）<input id="value" autocomplete="off" inputmode="decimal" placeholder="0.00" value="${r?(amount(r)/100).toFixed(2):''}"></label>
  ${r?note('原始金额 '+money(r.original)+'。要排除整项，可把金额改为 0。'):''}
  ${primary('apply-row','应用到草稿',index)}${r?btn('remove-row','移除此项','danger wide text-btn',index):''}`)
}
function applyRow(i){
  const b=structuredClone(working())
  const source=$('src').value,group=$('group').value,name=$('name').value.trim()||group
  const n=cents($('value').value)
  if(b.rows.some((r,j)=>j!==i&&r.source===source&&r.name===name))throw Error('已有同来源同名条目，请修改已有项或换一个名称。')
  if(i<0)b.rows.push(makeRow(source,name,n,group))
  else{
    const r=b.rows[i]
    Object.assign(r,{source,name,group})
    updateAmount(r,n)
  }
  putDraft(b,'已更新'+source+'「'+name+'」，计入 '+money(n)+'。')
}
function choose(){
  if(sheet.open)close()
  $('photos').click()
}
async function scan(files){
  if(!files.length||s.busy)return
  const base=working()
  const remote=aiOn(s)
  if(s.caps.direct&&!remote)throw Error('请先连接 DeepSeek。')
  close()
  s.tab='month'
  const browserOCR=!remote&&!s.caps.ocr
  const status=msg=>{
    s.busy=msg
    const node=main.querySelector('.busy')
    if(node)node.lastChild.textContent=msg
  }
  await wait(remote?'DeepSeek 正在识别截图…':'正在本机识别截图…',async()=>{
    const batch=await prepare(files,base.digests,remote)
    const images=batch.map(i=>i.url)
    let pages
    if(browserOCR){
      status('正在准备本机识别，首次需下载约 27 MB…')
      const {recognize}=await import('./recognize.js')
      pages=await recognize(images,status)
    }else{
      pages=(await api(remote?'scan':'local',{images})).pages
    }
    const result=reconcile(base,pages)
    result.bill.digests.push(...batch.map(i=>i.hash))
    putDraft(result.bill,'',{warnings:[...s.warnings,...result.warnings],images:[...s.images,...batch]})
  })
}
function detailContext(b){
  return {月份:b.month,支出:total(b)/100,明细:b.rows.map(r=>({来源:r.source,原分类:r.name,分类:r.group,金额:amount(r)/100}))}
}
function questionContext(text){
  const trend=s.tab==='trend',end=trend?s.end:s.month
  const range=/半年|六个月|6个月/.test(text)?6:/一年|12个月/.test(text)?12:trend?s.range:1
  const points=series(s.book,end,range,trend?s.group:'')
  const stat=summary(points)
  const monthSet=new Set(series(s.book,end,Math.max(2,range)).map(p=>p.month))
  for(const match of text.matchAll(/(?:(\d{4})年)?(\d{1,2})月/g)){
    const m=(match[1]||end.slice(0,4))+'-'+match[2].padStart(2,'0')
    if(validMonth(m)&&monthSet.size<24)monthSet.add(m)
  }
  const months=[...monthSet].sort().map(month=>{
    const b=s.book[month]
    if(!b)return {月份:month,记录:'未录入'}
    return {月份:month,总计:total(b)/100,分类:Object.fromEntries(groups.map(g=>[g,g==='租房'&&!hasGroup(b,g)?'未录入':total(b,'',g)/100])),
      来源:Object.fromEntries(activeSources(b).map(a=>[a,total(b,a)/100]))}
  })
  return {所选月份:end,时段月数:range,筛选:(trend?s.group:s.source)||'全部',月度汇总:months,
    当前明细:!trend&&saved()?detailContext(saved()):undefined,
    趋势:trend||range>1&&!s.source?{已记月份数:stat.n,月均:stat.mean===null?null:stat.mean/100,合计:stat.total/100}:undefined}
}
async function change(text){
  const b=working()
  let ops
  if(aiOn(s)){
    const result=await api('adjust',{text,context:detailContext(b)})
    ops=result.ops
    if(!ops?.length)throw Error(result.message||'请明确要改哪个来源、哪一项和金额。')
  }else ops=parseChanges(text,b)
  if(!ops)throw Error('可以试试「银行卡购物减 100 元，租房 0 元」，或点分类明细手动修改。')
  const next=applyOperations(b,ops,text)
  const diff=total(next)-total(b)
  $('message').value=''
  putDraft(next,diff?'合计'+(diff<0?'减少 ':'增加 ')+money(Math.abs(diff)):'已调整')
}
async function send(){
  if(s.tab!=='month')return
  const text=$('message').value.trim()
  if(!text||s.busy)return
  if(/sk-[\w-]{12,}/.test(text)){
    $('message').value='';inputState();return toast('密钥不能发在对话里，请先在平台作废已公开的密钥。')
  }
  const shortcut=({'怎么截图':'guide','导出备份':'export','导入备份':'import','月初提醒':'calendar','手动录入':'add','启用DeepSeek':'ai','更换密钥':'ai','清除密钥':'forget-key','删除密钥':'forget-key','停用DeepSeek':'forget-key','删除本月账单':'delete','调整账单':'edit'})[text.replace(/\s/g,'')]
  if(typeof shortcut==='string'&&!(shortcut==='edit'&&!saved())){
    $('message').value='';inputState()
    return action(shortcut,'')
  }
  return withService(()=>sendText(text),'保存并发送')
}
async function sendText(text){
  const edit=!saved()||s.draft
  if(!edit&&/(?:删掉|减掉|扣掉|补记|剔除|去掉|增加|移除|改成|改为|加上|不计入|减去|扣除)/.test(text)&&!/[?？]|多少|如果|假如/.test(text)){
    return confirm('要修改这份账单吗？','确认后先把调整放入草稿，保存前不会更改月报。','生成草稿',()=>withService(()=>wait('正在处理调整…',()=>change(text)),'保存并调整'))
  }
  if(edit)return wait('正在核对调整…',()=>change(text))
  await wait('正在查看账单…',async()=>{
    const useAI=aiOn(s)
    const a=useAI?(await api('ask',{text,context:questionContext(text),recent:s.messages.slice(-4)})).answer:
      localAnswer(s.book,s.month,(s.source&&!sources.some(x=>text.includes(x))?s.source:'')+text)
    s.messages.push({q:text,a,by:useAI?'DeepSeek':'本机统计'})
    if(s.messages.length>12)s.messages.shift()
    $('message').value=''
  },'end')
}
function voice(){
  if(recognition){recognition.stop();return}
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Speech){$('message').focus();return toast('当前浏览器不支持语音识别，可使用输入法的麦克风。')}
  confirm('语音输入','浏览器可能将语音发给其语音识别服务。转成文字后，由你检查并发送。','开始说话',()=>{
    const rec=new Speech()
    rec.lang='zh-CN'
    rec.onresult=e=>{
      if(!$('message')||rec!==recognition)return
      $('message').value=($('message').value+e.results[0][0].transcript).slice(0,450)
      inputState()
      $('message').focus()
    }
    rec.onerror=()=>toast('暂时无法识别语音，可用键盘或输入法的麦克风。')
    rec.onend=()=>{
      if(rec!==recognition)return
      recognition=null
      if($('message')){$('message').classList.remove('listening');$('message').placeholder=promptText(s)}
    }
    rec.start();recognition=rec
    $('message').classList.add('listening')
    $('message').placeholder='正在听，再点一次结束'
  })
}
async function save(){
  const b=s.draft
  if(!b?.rows.length)throw Error('请至少录入一项支出')
  if($('message').value.trim())throw Error('输入框里还有未发送的内容，请先发送或清空。')
  await persist({...s.book,[s.month]:b})
  resetDraft()
  s.end=s.month
  render('top',true)
  toast(monthTitle(s.month)+'账单已保存')
}
async function loadBackup(file){
  if(!file)return
  if(s.draft)throw Error('请先完成或取消当前草稿。')
  let data
  try{
    if(file.size>16000000)throw Error()
    const json=JSON.parse(await file.text())
    if(json.version!==1)throw Error()
    data=checkBook(json.book)
    if(!Object.keys(data).length)throw Error()
  }catch{throw Error('无法读取，请选用「月记」导出的有效 JSON 备份。')}
  const count=Object.keys(data).length,clash=Object.keys(data).filter(m=>s.book[m]).length
  confirm('恢复备份','备份含 '+count+' 个月，将覆盖其中 '+clash+' 个同名月份。其他月份保持不变。','确认恢复',async()=>{
    await persist({...s.book,...data})
    s.end=knownMonths()[0]
    go(s.end)
    toast('已恢复 '+count+' 个月')
  },clash>0)
}
async function action(act,v){
  if(s.busy)return toast('请稍等，正在处理上一次操作。')
  switch(act){
    case 'close':return close()
    case 'confirmed':{const run=confirmAction;close();return run?.()}
    case 'months':return months()
    case 'month':return go(v)
    case 'go-date':return go($('date').value)
    case 'range':return range()
    case 'period':s.range=+v;break
    case 'end':if(!validMonth($('date').value))throw Error('请选择有效的月份');s.end=$('date').value;break
    case 'tab':
      if(s.tab===v)return
      if(recognition){recognition.abort();recognition=null}
      s.selected=''
      s.tab=v
      if(v==='trend')s.end=s.month
      break
    case 'sources':return show('选择账户',choice('source',[['','全部账户',money(total(saved()))],...activeSources(saved()).map(a=>[a,a,money(total(saved(),a))])],s.source))
    case 'source':s.source=v;s.selected='';break
    case 'categories':return show('趋势分类',choice('category',[['','全部分类'],...groups.map(g=>[g,g])],s.group))
    case 'category':s.group=v;break
    case 'detail':return listRows(s.source,v)
    case 'highlight':return highlight(v)
    case 'rows':return listRows(v)
    case 'add':return rowEditor(-1,v)
    case 'row':return rowEditor(+v)
    case 'apply-row':return applyRow(+v)
    case 'remove-row':{
      const b=structuredClone(working())
      b.rows.splice(+v,1)
      return putDraft(b,'条目已移除，可点撤销恢复。')
    }
    case 'rent':case 'zero':{
      const b=working(),index=b.rows.findIndex(r=>r.group==='租房')
      if(index>=0||act==='rent')return rowEditor(index,'租房')
      return putDraft(applyOperations(b,[{source:'手动',name:'租房',action:'set',value:0}]),'本月租房已记为 0 元。')
    }
    case 'edit':
      close()
      if(!s.draft)putDraft(saved())
      $('message').focus()
      return
    case 'pick':return choose()
    case 'image':return show('对照原图',`<img class="original" src="${s.images[+v].url}" alt="截图原图">`)
    case 'save':return save()
    case 'undo':{
      if(!s.undo.length)return
      Object.assign(s,s.undo.pop())
      render('top');return
    }
    case 'cancel':return confirm('放弃这次修改？','不会改变已保存的月账单。','放弃草稿',()=>{resetDraft();render('top',true)},true)
    case 'ai':return connectAI()
    case 'save-key':return saveKey()
    case 'forget-key':return removeKey()
    case 'connect':{
      if(!s.caps.local)return
      const key=$('key')?.value.trim()||''
      const resume=s.caps.local&&s.caps.ai
      if(!resume&&!key)throw Error('请先填写密钥')
      s.caps=resume?await api('status'):await request('connect',{key})
      if(!s.caps.ai)return connectAI()
      s.useAI=true
      close();render();toast('已启用，首次调用时验证服务。');return
    }
    case 'disable':{
      s.useAI=false
      close();render()
      if(s.caps.local&&!s.caps.env)s.caps=await api('connect',{key:''})
      toast('DeepSeek 已停用');return
    }
    case 'export':
      if(!knownMonths().length)throw Error('还没有已保存的月报')
      download('月记备份-'+currentMonth()+'.json',JSON.stringify({version:1,book:s.book},null,2),'application/json')
      close();toast('已导出，请妥善保管含有金额明细的备份文件。');return
    case 'import':
      if(s.draft)throw Error('请先保存或取消这次草稿。')
      $('backup').click();return
    case 'delete':
      if(!saved())throw Error('本月还没有已保存的账单。')
      if(s.draft)throw Error('请先保存或取消这次草稿。')
      return confirm('删除'+monthTitle(s.month)+'的账单？','此操作无法撤销。建议先导出备份。','确认删除',async()=>{
        const book={...s.book}
        delete book[s.month]
        await persist(book);resetDraft();go(s.month);toast('本月账单已删除')
      },true)
    case 'calendar':return show('每月 1 日提醒',note('下载后在系统日历中打开这个文件，选择导入并允许通知。日历会在每月 1 日晚上 8 点提醒你整理上个月的账单。')+note('导入一次即可。需要换时间或取消时，在日历里编辑这组重复日程。')+primary('ics','下载日历提醒'))
    case 'ics':reminder();close();return
    case 'guide':return show('怎么截图？',`<h3>微信</h3>${note('在月账单里展开「支出构成」，包含月份、总额和所有分类。')}<h3>支付宝</h3>${note('打开月度「支出分类」，滚动分成几张都可以。只取一级分类，花呗等支付方式不重复计算。')}<h3>银行卡</h3>${note('选月度支出分类，检查银行卡与微信、支付宝有无重复付款。可以说「去掉银行卡转账，购物减掉 100 元」。')}<h3>核对再保存</h3>${note('每次最多 8 张，月份要一致。同来源同名分类只取一次。选错金额或分类可点明细修改，保存后点击支出分类仍可调整。')}${primary('pick','选择截图')}`)
    case 'voice':return voice()
    case 'send':return send()
    case 'clear-chat':break
    default:return
  }
  s.messages=[]
  close();render('top',true)
}
function run(task){Promise.resolve().then(task).catch(err=>toast(err.message||'处理失败，请重试。'))}
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-act]')
  if(t)run(()=>action(t.dataset.act,t.dataset.val||''))
  else if(e.target===sheet){
    const r=sheet.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }
})
document.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return
  if(e.target.id==='key'&&s.caps.direct&&e.key==='Enter'){e.preventDefault();return run(saveKey)}
  if(e.target.id==='message'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();run(send)}
  if(e.target.matches('g[data-act]')&&[' ','Enter'].includes(e.key)){e.preventDefault();run(()=>action('month',e.target.dataset.val))}
})
sheet.addEventListener('cancel',e=>{e.preventDefault();close()})
document.addEventListener('input',e=>{
  if(e.target.id==='message')inputState()
  if(e.target.id==='name'&&e.target.value.trim())$('group').value=guess(e.target.value)
})
$('photos').onchange=e=>{
  const files=[...e.target.files]
  e.target.value=''
  receive(files)
}
$('backup').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  run(()=>loadBackup(file))
}
function receive(files){
  if(!files.length||sheet.open||s.busy||s.tab!=='month')return
  if(s.caps.direct)return run(()=>withService(()=>scan(files),'保存并识别 '+files.length+' 张截图'))
  if(aiOn(s))return confirm('识别截图','将 '+files.length+' 张截图发送给 DeepSeek 识别？','发送',()=>scan(files))
  run(()=>scan(files))
}
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{e.preventDefault();receive([...e.dataTransfer.files])})
document.addEventListener('paste',e=>{if(e.clipboardData.files.length){e.preventDefault();receive([...e.clipboardData.files])}})
window.addEventListener('beforeunload',e=>{if(s.draft||s.busy){e.preventDefault();e.returnValue=true}})
async function init(){
  const [state,caps]=await Promise.all([openBook(),direct?{direct}:api('status').catch(()=>({}))])
  s.caps=caps
  if(direct)caps.ai=await hasDeviceKey().catch(()=>false)
  s.useAI=!!(caps.ai&&(direct||caps.local&&!caps.env))
  if(state){s.book=checkBook(state.book);s.revision=state.revision}
  else if(caps.personal){
    const book=checkBook(await api('first'))
    if(Object.keys(book).length)await persist(book)
  }
  const latest=knownMonths()[0]
  s.month=latest&&latest>=previous?latest:previous
  s.end=s.month
  render('top')
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('未能启用离线访问。'))
}
init().catch(err=>{
  render('top')
  show('账本暂时无法打开',note('请检查浏览器的站点存储权限，确认月记已启动，再刷新页面。')+note(esc(err.message)))
})

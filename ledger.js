// 金额在账本里一律用整数分。截图原值不改写，按顺序应用每一次调整。
export const sources = ['微信','支付宝','银行卡','手动']
export const groups = ['购物','餐饮','交通','服饰','租房','其他']
export const colors = ['#cf876c','#aab78d','#9ab8d3','#e7ba72','#73b7b0','#b9ada1']
export const unit = n => (n / 100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
export const money = n => '¥' + unit(n)
export const pct = (part,all) => (all ? part * 100 / all : 0).toFixed(2)+'%'
export const sum = list => list.reduce((t,v)=>t+v,0)
export const validMonth = value => typeof value==='string' && /^(?:19|20|21)\d\d-(0[1-9]|1[012])$/.test(value)
export const monthLabel = m => Number(m.slice(5))+'月'
export const monthTitle = m => m.slice(0,4)+'年'+monthLabel(m)
export const days = m => new Date(+m.slice(0,4),+m.slice(5),0).getDate()
export function shift(m,n) {
  const d=new Date(Date.UTC(+m.slice(0,4),+m.slice(5)-1+n,1))
  return d.toISOString().slice(0,7)
}
export function currentMonth() {
  const d=new Date()
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')
}
export function guess(name) {
  if(/服饰|服装|衣服|鞋靴|穿搭/.test(name))return '服饰'
  if(/房租|租房|租金/.test(name))return '租房'
  if(/餐饮|美食|吃饭|外卖|正餐|食品|饮食/.test(name))return '餐饮'
  if(/交通|出行|打车|公交|地铁/.test(name))return '交通'
  if(/购物|网购|商超购物/.test(name))return '购物'
  return '其他'
}
function bounded(n) {
  if(!Number.isSafeInteger(n)||n<0||n>99999999999) throw Error('金额超出有效范围，请核对。')
  return n
}
export function cents(value) {
  const s=String(value??'').normalize('NFKC').trim().replace(/^[¥￥]/,'').replace(/元$/,'').trim()
  if(!/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(s))throw Error('金额请填写非负数字，最多两位小数。')
  const [whole,fraction='']=s.replaceAll(',','').split('.')
  return bounded(Number(whole)*100+Number(fraction.padEnd(2,'0')))
}
export function empty(month) {
  if(!validMonth(month))throw Error('请选择有效月份')
  return {month,rows:[],totals:{},history:[],digests:[]}
}
export function makeRow(source,name,amount,group=guess(name)) {
  if(!sources.includes(source)||!groups.includes(group)||typeof name!=='string'||!name.trim()||name.length>32)throw Error('请检查来源和分类名称')
  return {source,name:name.trim(),group,original:bounded(amount),changes:[]}
}
export const amount = row => bounded(row.original+sum(row.changes))
export const total = (bill,source,group) => sum(bill.rows.filter(r=>(!source||source===r.source)&&(!group||r.group===group)).map(amount))
export const activeSources = bill => sources.filter(s=>bill.rows.some(r=>r.source===s))
export const hasGroup = (bill,g)=>bill.rows.some(r=>r.group===g)
export function validate(b) {
  const result=empty(b.month)
  if(!Array.isArray(b.rows)||b.rows.length>400)throw Error('账单条目异常')
  result.rows=b.rows.map(r=>{
    const item=makeRow(r.source,r.name,r.original,r.group)
    if(!Array.isArray(r.changes)||r.changes.length>200)throw Error('调整记录异常')
    let current=item.original
    for(const change of r.changes){
      if(!Number.isSafeInteger(change))throw Error('调整金额异常')
      current=bounded(current+change)
      item.changes.push(change)
    }
    return item
  })
  for(const s of sources) if(b.totals?.[s]!=null)result.totals[s]=bounded(b.totals[s])
  result.digests=(b.digests||[]).filter(h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)).slice(0,80)
  result.history=(b.history||[]).filter(t=>typeof t==='string').slice(-35).map(t=>t.slice(0,500))
  return result
}
export function checkBook(book) {
  if(!book||Array.isArray(book)||typeof book!=='object'||Object.keys(book).length>1200)throw Error('备份无效')
  const out={}
  for(const [m,b] of Object.entries(book)){
    if(!validMonth(m)||m!==b.month || !b.rows?.length)throw Error('备份月份或分类不完整')
    out[m]=validate(b)
  }
  return out
}
export function discrepancies(bill) {
  const notes=[]
  for (const key of Object.keys(bill.totals)) {
    const computed=sum(bill.rows.filter(r=>r.source===key).map(r=>r.original))
    if(computed!==bill.totals[key]) notes.push(key+'原始分类合计 '+money(computed)+'，截图总额 '+money(bill.totals[key])+'。')
  }
  return notes
}
export function reconcile(base,pages){
  const bill=structuredClone(base), warnings=new Set()
  let additions=0,duplicates=0
  if(!Array.isArray(pages)||!pages.length)throw Error('没有可用的识别结果。请重试或手动添加。')
  for(const p of pages){
    const {source,month,items}=p
    if(!sources.slice(0,3).includes(source)||!Array.isArray(items)||items.length>80){warnings.add('有图片来源不清，请手动核对。');continue}
    if(month && month!==bill.month)throw Error('发现 '+String(month).slice(0,10)+' 的截图，请切换月份或移除该图后重试。')
    if(!month)warnings.add(source+'未识别到月份，按当前所选月份处理。')
    if(p.warning)warnings.add(String(p.warning).slice(0,130))
    if(!items.length)warnings.add(source+'未识别出分类，请补充完整截图。')
    if(p.total!=null&&p.total!==''){
      try{
        const n=cents(p.total)
        if(bill.totals[source]!=null && bill.totals[source]!==n) warnings.add(source+'各页总额不一致，请核对后编辑。')
        else bill.totals[source]=n
      }catch{warnings.add(source+'总额不清，按分类金额汇总。')}
    }
    for(const item of items){
      const name=String(item.name||'').trim()
      if(!name||/^(花呗|借呗|余额宝|支付方式|支出方式|微信支付|零钱|余额|合计|总支出|共支出|总计|收入)$/.test(name))continue
      let n
      try{n=cents(item.amount)}catch{warnings.add(source+name+'金额不清，请手动补录。');continue}
      const old=bill.rows.find(r=>r.source===source && r.name===name)
      if(old){
        if(old.original!==n)warnings.add(source+'「'+name+'」有两个金额，已保留 '+money(old.original)+'，另一个是 '+money(n)+'。请核对。')
        duplicates++;continue
      }
      bill.rows.push(makeRow(source,name,n));additions++
    }
  }
  if(!additions&&!duplicates)throw Error('没能读到分类金额。请用完整的月支出分类截图，或点「手动录入」。')
  if(duplicates)warnings.add('已跳过 '+duplicates+' 条同来源、同分类的重复记录。')
  return {bill:validate(bill),warnings:[...warnings],additions}
}
export function updateAmount(r,value) {
  const delta=bounded(value)-amount(r)
  if(delta)r.changes.push(delta)
}
export function adjustments(b) {
  const list=[]
  for(const r of b.rows){
    let cur=r.original
    for(const d of r.changes){
      list.push({source:r.source,name:r.name,delta:d,before:cur,after:cur+d})
      cur+=d
    }
  }
  return list
}
// Operations use yuan at the service boundary. Apply the entire batch atomically.
export function applyOperations(bill,ops,note=''){
  if(!Array.isArray(ops)||ops.length<1||ops.length>30)throw Error('请说清平台、分类和要修改的金额。')
  const next=structuredClone(bill)
  for(const {source,name,action,value} of ops){
    if(!['set','add','subtract','exclude'].includes(action)||!sources.includes(source)||!name)throw Error('请确认要调整的分类。')
    const matches=next.rows.filter(r=>r.source===source && (r.name===name||r.group===name))
    const exact=matches.filter(r=>r.name===name)
    const found=exact.length?exact:matches
    if(found.length>1)throw Error('有多项「'+name+'」，请在明细中逐项调整。')
    const n=action==='exclude'?0:cents(value)
    const r=found[0]
    if(!r){
      if(!['add','set'].includes(action))throw Error(source+'里找不到「'+name+'」，请核对分类。')
      next.rows.push(makeRow(source,name,n))
    }else{
      const goal=action==='subtract'?amount(r)-n:action==='add'?amount(r)+n:n
      if(goal<0)throw Error(r.name+'只剩 '+money(amount(r))+'，不能再扣 '+money(n)+'。')
      updateAmount(r,goal)
    }
  }
  if(note)next.history.push(note)
  return validate(next)
}
function hanNumber(s) {
  const digits='零一二三四五六七八九'
  if(/^\d/.test(s))return s
  let left=0,sum=0,last=0
  for(const c of s.replaceAll('两','二')){
    const digit=digits.indexOf(c)
    if(digit>=0)last=digit
    else if(c==='万'){left=(sum+last||1)*10000;sum=last=0}
    else {sum+=(last||1)*({十:10,百:100,千:1000}[c]);last=0}
  }
  return String(left+sum+last)
}
export function parseChanges(raw,bill){
  const ops=[]
  let previous=''
  const text=raw.normalize('NFKC').replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1')
    .replace(/[\r\n]+/g,',').replace(/\s/g,'')
    .replace(/第[零一二两三四五六七八九十\d]+(?:张图?|笔|个|项)(?:是|的)?/g,'')
    .replace(/(?:这|那)?一笔(?:的)?/g,'').replace(/(?:然后|另外|再把|还有一项)/g,',')
  if(/不要删|不要减|不用扣|不删|别扣|别减|不需要扣|多少|[?？]|如果|[+-]\d|\.\d{3,}|[一二三四五六七八九十百千零两]点[零一二三四五六七八九]/.test(text))return null
  const names=[...new Set([...bill.rows.map(r=>r.name),...groups,'房租','转账','交通出行','餐饮美食','服饰装扮','日用百货','宠物'])].sort((a,b)=>b.length-a.length)
  for(const part of text.split(/[,。；;！\n]+/).filter(Boolean)){
    const explicit=sources.find(s=>part.includes(s))||(/银行|卡里|卡的/.test(part)?'银行卡':'')
    let name=names.find(n=>part.includes(n))
    if(name==='房租')name='租房'
    if(!name&&explicit&&!/[\d零一二两三四五六七八九十百千万]|减|扣|删|加|去掉/.test(part)){previous=explicit;continue}
    if(!name||sources.filter(s=>part.includes(s)).length>1)return null
    if(names.some(n=>n!==name&&!(name==='租房'&&n==='房租')&&part.replaceAll(name,'').includes(n)))return null
    let source=explicit
    const owners=[...new Set(bill.rows.filter(r=>r.name===name||r.group===name).map(r=>r.source))]
    if(!source && owners.length===1)source=owners[0]
    if(!source && previous && owners.includes(previous))source=previous
    const digits=(part.replaceAll(name,'').match(/\d+(?:\.\d{1,2})?|[零一二两三四五六七八九十百千万]+/g)||[]).map(hanNumber)
    let action=/减|扣|删|去掉|去除|排除|剔除|不计|取消/.test(part)?'subtract':/加上|补记|增加|加回|补上|加了|加\d/.test(part)?'add':'set'
    if(!digits.length && action==='subtract')action='exclude'
    if(/全部|整笔|整项|全删|不计入/.test(part)&&action==='subtract')action='exclude'
    if(!digits.length&&action!=='exclude')return null
    if(!source&&owners.length===0&&['add','set'].includes(action))source='手动'
    if(!source)throw Error('请说清要修改哪个平台的「'+name+'」。')
    if(digits.length>1&&(action==='set'||!/[以及和、再]/.test(part)))return null
    if(action==='exclude')ops.push({source,name,action})
    else for(const value of digits)ops.push({source,name,action,value})
    previous=source
  }
  return ops.length?ops:null
}
export function series(book,end,n,group=''){
  return Array.from({length:n},(_,i)=>{
    const m=shift(end,i-n+1),b=book[m]
    return {month:m,value:!b||(group==='租房'&&!hasGroup(b,group))?null:total(b,'',group)}
  })
}
export function summary(rows){
  const vals=rows.filter(p=>p.value!==null)
  const n=vals.length,t=sum(vals.map(p=>p.value))
  return {n,total:t,mean:n?Math.round(t/n):null,high:vals.slice().sort((a,b)=>b.value-a.value)[0]}
}
export function localAnswer(book,month,question,range=1,selected=''){
  const key=question.match(/(?:(\d{4})年)?(\d{1,2})月/)
  const comparing=/环比|相比|比较|比上|对比|相比|变化|多了|少了/.test(question)
  const target=key?(key[1]||month.slice(0,4))+'-'+key[2].padStart(2,'0'):!comparing&&/上个?月/.test(question)?shift(month,-1):month
  const b=book[target]
  const cats=groups.find(g=>question.includes(g))||(/吃|饭/.test(question)?'餐饮':/房租/.test(question)?'租房':selected)
  const src=sources.find(s=>question.includes(s))||''
  const exclude=/不含|排除|除去|去掉|扣除|不算/.test(question)
  const period=/半年|六个月|6个月/.test(question)?6:/近一年|12个月/.test(question)?12:range
  if(!validMonth(target))return '请确认月份。'
  if(/商户|哪家|几笔|哪天|哪一笔|几次/.test(question))return '月度截图只有分类金额，无法判断具体交易。'
  if(period>1&&!key&&!/本月|这个月|上个?月/.test(question)){
    const st=summary(series(book,target,period,cats).map(p=>p.value===null?p:{...p,value:total(book[p.month],src,exclude?'':cats)-(exclude&&cats?total(book[p.month],src,cats):0)}))
    return !st.n?'这个时段还没有已确认的数据。':'近 '+period+' 个月中已记录 '+st.n+' 个月。'+src+(exclude?'不含':'')+(cats||'支出')+'合计 '+money(st.total)+'，月均 '+money(st.mean)+'，最高为 '+monthTitle(st.high.month)+'（'+money(st.high.value)+'）。未记录月份未参与计算。'
  }
  if(!b)return monthTitle(target)+' 没有已确认的账单。'
  if(cats==='租房'&&!hasGroup(b,cats))return '这个月的租房金额还没有录入。'
  const all=total(b,src),v=exclude&&cats?all-total(b,src,cats):total(b,src,cats)
  const title=monthLabel(target)+src+(exclude?'不含':'')+(cats||'支出')
  if(comparing){
    const before=book[shift(target,-1)]
    if(!before)return '上个月没有账单，暂时无法比较。'
    const old=total(before,src,exclude?'':cats)-(exclude&&cats?total(before,src,cats):0)
    return title+'为 '+money(v)+'，上月 '+money(old)+(old===v?'，两个月持平。':'，本月'+(v>old?'多':'少')+'了 '+money(Math.abs(old-v))+'。')
  }
  if(!cats&&/最多|最高|排名|大头|占比|在哪/.test(question)){
    return '按金额排序，'+groups.map(g=>[g,total(b,src,g)]).filter(a=>a[1]).sort((a,b)=>b[1]-a[1]).map(([g,n])=>g+' '+money(n)+'（'+pct(n,all)+'）').join('，')+'。'
  }
  if(!/花|餐|购物|交通|服饰|饮|房|消费|支出|多少|日均|合计|平均|支付|微信|卡|占比|其他|分析|总结/.test(question))return '本机可以查询分类、占比和月均支出。例如「餐饮占比多少？」'
  const parts=activeSources(b).map(s=>[s,total(b,s,cats)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1])
  return title+' '+money(v)+'，日均 '+money(Math.round(v/days(target)))+'。'+(cats&&!exclude&&all?'占支出的 '+pct(v,all)+'。':'')+(!exclude&&!src&&parts.length?'\n'+parts.map(([s,n])=>s+' '+money(n)).join('，')+'。':'')
}

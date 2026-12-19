import {money,unit,pct,colors,groups,hasGroup,activeSources,total,adjustments,discrepancies,days,monthTitle,monthLabel,series,summary} from './ledger.js'
import {icon,pictogram} from './icons.js'

export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const button=(act,text,cls='',val='',label='')=>`<button type="button" class="${cls}" data-act="${act}" data-val="${esc(val)}"${label?' aria-label="'+esc(label)+'" title="'+esc(label)+'"':''}>${text}</button>`
export const entry=(act,text,right='',val='',cls='')=>button(act,`<span>${text}</span><span class="tail">${right} ${icon('right',16)}</span>`,'entry '+cls,val)
export const choice=(act,items,selected)=>items.map(([v,t,aside=''])=>button(act,`<span>${esc(t)}</span><span class="tail">${esc(aside)} ${String(v)===String(selected)?icon('check',18):''}</span>`,'entry '+(String(v)===String(selected)?'chosen':''),v)).join('')
export const options=(items,chosen)=>items.map(t=>`<option ${t===chosen?'selected':''}>${t}</option>`).join('')
export const note=t=>`<p class="hint">${t}</p>`
export const aiOn=s=>!!(s.useAI&&s.caps.ai&&(!s.caps.invite||s.invite))
const arrow=icon('down',16)
export function header(s){
  const monthly=s.tab==='month'
  return `<div class="bar">
  <span class="logo"><img src="./brand.svg" width="37" height="37" alt="">月记</span>
  ${button(monthly?'months':'range',(monthly?monthTitle(s.month):s.range===6?'近半年':'近一年')+arrow,'date')}
  </div>
  <nav aria-label="主要页面">
  <button type="button" data-act="tab" data-val="month" aria-pressed="${monthly}">${icon('book',22)} 月账单${s.draft&&!monthly?'<i class="dot"></i>':''}</button>
  <button type="button" data-act="tab" data-val="trend" aria-pressed="${!monthly}">${icon('trend',25)} 趋势</button>
  </nav>`
}
export const promptText=s=>s.draft?'说说要调整的地方':'点击上传记账截图'
export function dock(s) {
  if(s.tab==='trend')return ''
  const hint=promptText(s)
  const confirm=s.draft?.rows.length&&!s.busy
  return `${confirm?`<div class="save-row"><span>合计 <b class="num">${money(total(s.draft))}</b></span>${button('save',s.book[s.month]?'确认更新月账单':'确认保存月账单','primary')}</div>`:''}<div class="composer">
  ${button('pick',icon('plus',27),'tool','','上传记账截图')}
  <textarea rows="1" id="message" maxlength="450" enterkeyhint="send" aria-label="${hint}" placeholder="${hint}"></textarea>
  <button type="button" class="tool" id="action" data-act="voice" aria-label="语音输入">${icon('mic',23)}</button>
  </div>`
}
function figure(n){
  return n===null?'<div class="figure">—</div>':`<div class="figure num" style="--chars:${unit(n).length}"><span>¥</span>${unit(n)}</div>`
}
function distribution(arr,n,selected){
  const bars=arr.map((v,i)=>v?`<button type="button" class="segment" data-act="highlight"
    data-val="${groups[i]}" aria-controls="row-${i}" aria-pressed="${groups[i]===selected}"
    aria-label="${groups[i]} ${pct(v,n)}" style="flex-grow:${v};--tone:${colors[i]}"></button>`:'').join('')
  return `<div class="distribution"><img class="peek" src="./peek.svg" alt=""><div role="group" aria-label="支出占比" class="strip">${bars}</div></div>`
}
export function changes(bill){
  const edits=adjustments(bill)
  return edits.map(e=>`<div class="line small"><span>${e.source} · ${esc(e.name)}</span><span class="num">${money(e.before)} ${e.delta>0?'+':'−'} ${unit(Math.abs(e.delta))} = ${money(e.after)}</span></div>`).join('')
}
function report(s,b) {
  const n=total(b,s.source)
  const values=groups.map(g=>total(b,s.source,g))
  return `<section class="hero">
  <div class="line"><h1>${s.source||'本月'}支出</h1></div>
  ${figure(n)}
  <div class="sub num">日均&nbsp; ${money(Math.round(n/days(s.month)))}</div>
  ${distribution(values,n,s.selected)}</section>
  <section class="breakdown">
  <div class="line section-title"><h2>支出分类</h2>${button('sources',(s.source||'全部账户')+arrow,'select')}</div>
  ${groups.map((g,i)=>{
    const missing=g==='租房'&&!s.source&&!hasGroup(b,g)
    return `<button type="button" id="row-${i}" data-act="detail" data-val="${g}" class="category" style="--tone:${colors[i]}" aria-current="${g===s.selected}"><span class="catname">${pictogram(i)}${g}</span><span class="share num">${missing?'—':pct(values[i],n)}</span><span class="num price">${missing?'未录入':money(values[i])}</span></button>`
  }).join('')}
  </section>`
}
function start(s){
  const method=aiOn(s)?'由 DeepSeek 识别，截图将发送给模型':'在本机识别，原图不离开设备'
  return `<section class="welcome">
    <h1>整理${monthLabel(s.month)}账单</h1>
    <p>选几张月度支出分类截图，就能开始。</p>
    ${button('pick',`<img class="peek" src="./peek.svg" alt="">${icon('upload',30)}<strong>添加账单截图</strong><small>微信 · 支付宝 · 银行卡</small>`,'upload')}
    <div class="privacy">${icon('lock',14)}${method}</div>
    <div class="inline center">${button('add','手动录入','text-btn') }<span class="sep">·</span>${button('guide','怎么截图？','text-btn')}</div>
    <div class="empty-tip">有需要扣除或补上的金额，选好截图后告诉我就行。</div>
  </section>`
}
function pending(s,b){
  const n=total(b)
  const warnings=[...new Set([...s.warnings,...discrepancies(b)])]
  const edited=changes(b)
  return `<section class="draft">
    <div class="line"><h1>核对${monthLabel(s.month)}支出</h1><div class="inline">${s.undo.length?button('undo',icon('undo',17)+' 撤销','select'):''}${button('cancel','取消','select muted')}</div></div>
    ${figure(n)}
    ${s.images.length?`<div class="thumbs">${s.images.map((img,i)=>button('image',`<img src="${img.url}" alt="截图 ${i+1}">`,'thumb',i)).join('')}${button('pick',icon('plus',20),'thumb','','继续添加截图')}</div>`:''}
    <div class="draft-sources">${activeSources(b).map(a=>entry('rows',a==='手动'&&b.rows.filter(r=>r.source===a).length===1?'手动 · '+esc(b.rows.find(r=>r.source===a).name):a,money(total(b,a)),a)).join('')}</div>
    <div class="line draft-tools">${button('add',icon('plus',18)+' 手动补充','select') }${button('rows',icon('edit',16)+' 核对明细','select')}</div>
    ${warnings.length?`<div class="warning">${warnings.map(t=>`<div>${esc(t)}</div>`).join('')}</div>`:''}
    ${edited?`<div class="edits"><h3>已调整</h3>${edited}</div>`:''}
    ${!hasGroup(b,'租房')?`<div class="line rent">本月租房未录入 <span>${button('rent','填金额','text-btn') }${button('zero','记为 0 元','text-btn')}</span></div>`:''}
    ${s.feedback?`<div class="feedback">${esc(s.feedback)}</div>`:note('在下方说出调整，例如「银行卡购物减掉 100 元」。')}
  </section>`
}
function chart(points) {
  const real=points.filter(p=>p.value!==null)
  if(!real.length)return '<div class="nocharts">这个时段还没有记录</div>'
  const values=real.map(p=>p.value/100)
  const max=Math.max(...values,1),min=Math.min(...values)
  const target=(max-Math.max(0,Math.min(min*.91,max*.72)))/3
  const order=10**Math.floor(Math.log10(target))
  const step=Math.max(.01,[1,1.5,2,2.5,3,4,5,6,8,10].find(x=>x*order>=target)*order||order*10)
  const top=Math.ceil(max/step)*step
  const bottom=Math.max(0,Math.min(top-3*step,Math.floor(min/step)*step))
  const ticks=Math.max(2,Math.round((top-bottom)/step))
  const formatter=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2})
  const left=Math.max(31,formatter.format(top).length*7+9)
  const x=i=>left+14+i*(340-left-14)/(points.length-1)
  const y=n=>14+137*(top-n/100)/(top-bottom)
  let grid='',dots='',labels='',fills='',d='',start,end
  for(let i=0;i<=ticks;i++){
    const yy=14+i/ticks*137
    grid+=`<path d="M${left} ${yy}H359" stroke="#d7d4d1" stroke-dasharray="1.5 3"/><text x="${left-6}" y="${yy+4}" text-anchor="end">${formatter.format(top-(top-bottom)*i/ticks)}</text>`
  }
  points.forEach(({month,value},i)=>{
    const xx=x(i)
    const show=points.length===6||i%2===1
    if(show)labels+=`<text x="${xx}" y="176" text-anchor="middle">${monthLabel(month)}</text>`
    if(value===null)return
    const yy=y(value)
    if(!d){d=`M${xx} ${yy}`;start=xx}
    else{
      const mid=(end+xx)/2
      d+=` C${mid} ${y(points[i-1].value)} ${mid} ${yy} ${xx} ${yy}`
    }
    end=xx
    if(points[i+1]?.value==null){
      fills+=`<path d="${d} L${end} 152 H${start}Z" fill="url(#shade)"/><path d="${d}" fill="none" stroke="#cd7759" stroke-width="2"/>`
      d=''
    }
    dots+=`<g data-act="month" data-val="${month}" tabindex="0" role="button" aria-label="${monthTitle(month)} ${money(value)}"><title>${monthTitle(month)} ${money(value)}</title><circle cx="${xx}" cy="${yy}" r="13" fill="${month===real.at(-1).month?'#feead987':'transparent'}"/><circle cx="${xx}" cy="${yy}" r="4.3" fill="white" stroke="#c96d4d" stroke-width="1.8"/></g>`
  })
  return `<svg viewBox="0 0 360 184" class="chart" aria-label="月度支出趋势图"><defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e8a48b" stop-opacity=".3"/><stop offset="1" stop-color="#e8a48b" stop-opacity=".025"/></linearGradient></defs>${grid}${fills}${dots}${labels}</svg>`
}
function trend(s){
  const points=series(s.book,s.end,s.range,s.group)
  const stat=summary(points)
  return `<section class="hero trend">
  <div class="line"><h1>月均支出</h1>${button('categories',(s.group||'全部分类')+arrow,'select')}</div>
  ${figure(stat.mean)}
  <div class="sub num">${s.range===6?'半年':'近一年'}合计&nbsp; ${stat.n?money(stat.total):'—'}</div>
  ${chart(points)}
  <div class="line section-title"><h2>每月支出</h2>${button('range','截至 '+monthTitle(s.end)+arrow,'select muted')}</div>
  ${note('已记录 '+stat.n+' 个月，未录入的月份不计入月均。')}
  <div class="months">${points.reverse().map(p=>entry('month',monthTitle(p.month),p.value===null?(s.book[p.month]?'未录入':'补记'):money(p.value),p.month,p.value===null?'missing':'')).join('')}</div>
  </section>`
}
export function content(s){
  const isTrend=s.tab==='trend',b=s.book[s.month]
  const body=isTrend?trend(s):s.draft?pending(s,s.draft):b?report(s,b):start(s)
  const messages=!isTrend&&!s.draft&&b?s.messages:[]
  return body+(messages.length?`<section id="conversation"><div class="line"><h2>账单问答</h2>${button('clear-chat','收起对话','select muted')}</div>${messages.map(m=>`<div class="question">${esc(m.q)}</div><div class="answer"><small>${m.by}</small>${esc(m.a)}</div>`).join('')}</section>`:'')+
   (s.busy?`<div class="busy" role="status"><i></i>${esc(s.busy)}</div>`:'')
}

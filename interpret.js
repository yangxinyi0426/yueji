// Parse visual lines from Windows OCR or the web worker. Coordinates use the source width as a scale.
function parseMoney(text){
  const m=text.match(/(?:^|[¥￥])(\d{1,9}(?:,\d{3})*)[.,](\d{2})(?![\dA-Za-z.,])/)
  return m?m[1].replaceAll(',','')+'.'+m[2]:null
}
function vote(list){
  const counts=new Map()
  for(const k of list)if(k)counts.set(k,(counts.get(k)||0)+1)
  return [...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a))[0]
}
const known='交通出行 餐饮美食 服饰装扮 日用百货 生活缴费 文化休闲 酒店旅游 家居家装 数码电器 美容美发 交通 餐饮 转账 购物 服务 其他 娱乐 宠物 住房物业 收入 亲友代付 房租 旅行 健康 医疗 教育 旅游 酒店 汽车 话费 服饰 租房 出行'.split(' ')
export function interpret(passes){
  const lines=passes.flatMap(({width,lines},pass)=>lines.map(({x,y,t})=>({pass,x:x/width,y:y/width,t:t.normalize('NFKC').replace(/\s/g,'').replace(/[·。]/g,'.').replace(/旧用百货/g,'日用百货')})))
  const whole=lines.map(l=>l.t).join(' ')
  const dates=Array.from(whole.matchAll(/(20\d\d)年(\d{1,2})月/g),m=>m[1]+'-'+m[2].padStart(2,'0'))
  const month=vote(dates)
  const source=/微信|支出构成|共支出/.test(whole)?'微信':/支付宝|花呗|月度小结|省钱建议/.test(whole)?'支付宝':/银行卡|月总支出|信用卡/.test(whole)?'银行卡':''
  const warns=new Set()
  const header=lines.find(l=>/总支出|共支出/.test(l.t))
  const top=header?header.y:0
  const total=header?vote(lines.filter(l=>l.x<0.61&&l.y>top&&l.y<top+.28).map(l=>parseMoney(l.t))):null
  const cutoff=Math.min(...lines.filter(l=>/支出方式|支付方式|收支方式/.test(l.t)).map(l=>l.y),Infinity)
  // Group by the baseline rather than line order: platform labels and money
  // often live in completely separate columns in Windows OCR's output.
  const moneyLines=lines.filter(l=>l.x>.605&&l.y<cutoff&&l.y>top&&!/[%％]/.test(l.t)&&parseMoney(l.t))
  const clusters=[]
  for(const line of moneyLines.sort((a,b)=>a.y-b.y)){
    const old=clusters.find(c=>Math.abs(c.y-line.y)<.035)
    if(old)old.values.push(parseMoney(line.t))
    else clusters.push({y:line.y,values:[parseMoney(line.t)]})
  }
  const items=[]
  for(const {y,values} of clusters){
    const names=lines.filter(l=>l.x<.43&&Math.abs(l.y-y)<.038).map(l=>{
      const label=l.t.replace(/^\d+[.、,]?/,'').replace(/\d+笔/g,'').replace(/[.、,]?\d*[.,]?\d*[%％].*$/,'')
      if(/花呗|支付方式|支出方式|余额宝|零钱|信用卡还款/.test(label))return ''
      return known.find(v=>label.includes(v))||label.match(/[\u4e00-\u9fff]{2,8}/)?.[0]
    })
    let name=vote(names.filter(n=>known.includes(n)))||vote(names)
    if(!name){warns.add('有未辨清的类别，请检查明细。');name='待核对'+(items.length+1)}
    if(new Set(values).size>1)warns.add(name+'的金额可能有误，请核对。')
    items.push({name,amount:vote(values)})
  }
  if(!total&&header)warns.add(source+'截图总额不清，已按分类汇总，请对照原图。')
  if(source==='银行卡')warns.add('请检查绑卡消费是否与微信、支付宝重复。')
  return {month,source,total,items,warning:[...warns].join('')}
}

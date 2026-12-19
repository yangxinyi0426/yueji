import {apiBase} from './config.js?v=6'
import {checkBook,currentMonth,shift} from './ledger.js'

let database
export async function openBook(){
  database=await new Promise((ok,fail)=>{
    const req=indexedDB.open('yueji-months',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('state')
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
  })
  return new Promise((ok,fail)=>{
    const req=database.transaction('state').objectStore('state').get('main')
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
  })
}
// A stale tab must not overwrite newer data in another window.
export function writeBook(book,revision) {
  const clean=checkBook(book)
  return new Promise((ok,fail)=>{
    if(!database)throw Error('浏览器本地存储不可用。请允许网站存储后刷新。')
    const tx=database.transaction('state','readwrite')
    const store=tx.objectStore('state')
    const get=store.get('main')
    let stale=false
    get.onsuccess=()=>{
      if((get.result?.revision||0)!==revision){stale=true;tx.abort();return}
      store.put({book:clean,revision:revision+1},'main')
    }
    tx.oncomplete=()=>ok({book:clean,revision:revision+1})
    tx.onabort=()=>fail(Error(stale?'另一窗口已修改账本，请刷新后再试。':'没有保存成功，请检查可用存储空间。'))
  })
}

// The credential is its own record. Only "main" is exported with the ledger.
// A non-extractable key avoids storing a plaintext API key. Same-origin JS
// can still use this credential, so this feature is for a trusted phone only.
const credentialId='deepseek:'+new URL('.',import.meta.url).href
function credential(record){
  return new Promise((resolve,reject)=>{
    const tx=database.transaction('state',record===undefined?'readonly':'readwrite')
    const store=tx.objectStore('state')
    const req=record===undefined?store.get(credentialId):record===null?store.delete(credentialId):store.put(record,credentialId)
    tx.oncomplete=()=>resolve(req.result)
    tx.onabort=()=>reject(Error('请允许月记在此设备上存储数据。'))
  })
}
export const hasDeviceKey=async()=>!!(await credential())
export const forgetDeviceKey=()=>credential(null)
export async function saveDeviceKey(secret){
  try{
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(secret))
    await credential({key,iv,data})
  }catch{throw Error('此浏览器未能保存密钥。请退出无痕模式，或换用支持站点存储的浏览器。')}
}
export async function readDeviceKey(){
  const saved=await credential()
  if(!saved)return ''
  try{
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},saved.key,saved.data)
    return new TextDecoder().decode(data)
  }catch{return ''}
}

export async function request(op,body={}) {
  const headers={'Content-Type':'application/json','X-Yueji':'1'}
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),op==='scan'?125000:op==='connect'||op==='status'||op==='disconnect'?14000:115000)
  try{
    const response=await fetch(apiBase+op,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',
      redirect:'error',credentials:'same-origin',referrerPolicy:'no-referrer',signal:controller.signal})
    const data=await response.json().catch(()=>null)
    if(!response.ok||!data)throw Object.assign(Error(data?.error||'服务暂不可用，请稍后再试。'),{status:response.status})
    return data
  }catch(e){
    if(e?.status)throw e
    if(controller.signal.aborted)throw Error('连接超时，请稍后再试。')
    throw Error('连接失败，请检查网络或重新启动月记。')
  }finally{clearTimeout(timer)}
}
export function download(file,content,type) {
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([content],{type}))
  a.download=file
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function reminder() {
  const now=new Date(),first=now.getDate()===1&&now.getHours()<20?currentMonth():shift(currentMonth(),1)
  const dt=first.replace('-','')+'01T200000'
  const date=now.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
  const text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yueji//Monthly//ZH','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT','UID:monthly-ledger@yueji.local','DTSTAMP:'+date,'DTSTART:'+dt,
    'DURATION:PT10M','RRULE:FREQ=MONTHLY;BYMONTHDAY=1','SUMMARY:月记 · 整理上月账单',
    'DESCRIPTION:截取微信、支付宝和银行卡的月度支出分类。','BEGIN:VALARM','TRIGGER:PT0S','ACTION:DISPLAY',
    'DESCRIPTION:整理上月账单','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
  download('月记每月提醒.ics',text,'text/calendar;charset=utf-8')
}
const fileURL=file=>new Promise((ok,fail)=>{
  const r=new FileReader()
  r.onload=()=>ok(r.result)
  r.onerror=()=>fail(Error('读取图片失败'))
  r.readAsDataURL(file)
})
export async function prepare(files,digests,cloud=false) {
  if(files.length>8)throw Error('请分批导入，每次最多选 8 张。')
  const unique=new Set(digests), result=[]
  for(const file of files){
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>18*1024*1024)throw Error('请选择 18 MB 以内的 JPG、PNG 或 WebP 截图。')
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
    if(unique.has(hash))continue
    unique.add(hash)
    const img=new Image()
    img.src=await fileURL(file)
    try{await img.decode()}catch{throw Error('图片无法打开，请换一张截图。')}
    const scale=Math.min(1,(cloud?3100:3900)/Math.max(img.width,img.height))
    if(img.width*scale<280)throw Error('文字太小了，长图请分段截图。')
    let url=img.src
    if(scale<1||file.size>(cloud?0.65:3.5)*1024*1024||file.type==='image/webp'){
      const c=document.createElement('canvas')
      c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale)
      const ctx=c.getContext('2d')
      ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
      ctx.drawImage(img,0,0,c.width,c.height)
      url=c.toDataURL('image/jpeg',.93)
    }
    result.push({hash,url})
  }
  if(!result.length)throw Error('这些截图已经导入过了。')
  if(result.reduce((a,p)=>a+p.url.length,0)>23*1024*1024)throw Error('截图较大，请分批导入。')
  return result
}

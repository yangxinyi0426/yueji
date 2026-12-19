const prefix='yueji-'+self.registration.scope+'-'
const version=prefix+'6'
const assets=['./','./index.html','./app.css?v=6','./app.js?v=6','./deepseek.js?v=6','./view.js?v=6','./ledger.js','./storage.js?v=6','./icons.js','./config.js?v=6','./brand.svg','./peek.svg','./manifest.webmanifest?v=2','./icon-192.png?v=2','./icon-512.png?v=2','./apple-touch-icon.png']
const urls=new Set(assets.map(a=>new URL(a,self.registration.scope).href))
const recognition=new Set([
  './recognize.js','./interpret.js','./ocr-worker.js','./ocr-engine.js',
  './ocr/ch_PP-OCRv4_det_infer.onnx','./ocr/ch_PP-OCRv4_rec_infer.onnx',
  './ocr/ppocr_keys_v1.txt','./ocr/ort-wasm-simd-threaded.mjs',
  './ocr/ort-wasm-simd-threaded.wasm','./ocr/ort.wasm.min.mjs'
].map(a=>new URL(a,self.registration.scope).href))
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k)
  await self.clients.claim()
})()))
// Only cache known public files. OCR, AI and private first-run data never enter Cache Storage.
self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||!(urls.has(req.url)||recognition.has(req.url)))return
  event.respondWith((async()=>{
    const cache=await caches.open(version)
    if(recognition.has(req.url)){
      const hit=await cache.match(req)
      if(hit)return hit
    }
    try{
      const r=await fetch(req)
      if(r.ok)await cache.put(req,r.clone()).catch(()=>{})
      return r
    }catch{return await cache.match(req)||Response.error()}
  })())
})

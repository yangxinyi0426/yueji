import * as ort from './ocr/ort.wasm.min.mjs'

ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
const modelFiles=['ch_PP-OCRv4_det_infer.onnx','ch_PP-OCRv4_rec_infer.onnx','ppocr_keys_v1.txt']
const readAsset=async name=>{
  const res=await fetch(new URL('./ocr/'+name,import.meta.url))
  if(!res.ok)throw Error('识别文件下载失败，请联网后再试。')
  return new Uint8Array(await res.arrayBuffer())
}
export async function loadModels(read=readAsset) {
  const [d,r,k]=await Promise.all(modelFiles.map(read))
  const create=bytes=>ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'})
  const detector=await create(d)
  const reader=await create(r)
  const labels=['',...new TextDecoder().decode(k).trimEnd().split(/\r?\n/),' ']
  return {detector,reader,labels}
}

// Both models use planar BGR pixels. The detector sees a smaller page,
// the recognizer receives the original lines to preserve decimals and punctuation.
function pixels(image,rect,w,h,det=false){
  const {data,width,height}=image
  const [left,top,right,bottom]=rect
  const rowSize=w*h, out=new Float32Array(3*rowSize)
  const mean=det?[.485,.456,.406]:[.5,.5,.5]
  const std=det?[.229,.224,.225]:[.5,.5,.5]
  const sx=(right-left)/w,sy=(bottom-top)/h
  for(let j=0;j<h;j++){
    const y=Math.max(0,Math.min(height-1.001,top+sy*(j+.5)-.5)),iy=Math.floor(y),fy=y-iy
    for(let i=0;i<w;i++){
      const x=Math.max(0,Math.min(width-1.001,left+sx*(i+.5)-.5)),ix=Math.floor(x),fx=x-ix
      const p=(iy*width+ix)*4
      for(let k=0;k<3;k++){
        const a=p+2-k,b=a+4*width
        const val=((data[a]*(1-fx)+data[a+4]*fx)*(1-fy)+(data[b]*(1-fx)+data[b+4]*fx)*fy)/255
        out[k*rowSize+j*w+i]=(val-mean[k])/std[k]
      }
    }
  }
  return out
}
async function run(model,buffer,w,h){
  const input=new ort.Tensor('float32',buffer,[1,3,h,w])
  try{return (await model.run({[model.inputNames[0]]:input}))[model.outputNames[0]]}
  finally{input.dispose()}
}
// Bill screenshots have horizontal text. Grow each connected text region
// slightly so the full strokes survive, without crossing into the next row.
function boxes(map,w,h){
  const spans=[],stack=new Int32Array(w*h)
  const fill=(at,end)=>{if(map[at]>.3){map[at]=0;stack[end++]=at}return end}
  for(let start=0;start<w*h;start++){
    if(map[start]<=.3)continue
    let len=fill(start,0),x1=w,x2=0,y1=h,y2=0,area=0
    while(len){
      const p=stack[--len],x=p%w,y=Math.floor(p/w)
      area++;x1=Math.min(x,x1);x2=Math.max(x,x2);y1=Math.min(y,y1);y2=Math.max(y,y2)
      if(x>0)len=fill(p-1,len)
      if(x<w-1)len=fill(p+1,len)
      if(y>0)len=fill(p-w,len)
      if(y<h-1)len=fill(p+w,len)
    }
    const bh=y2-y1+1,bw=x2-x1+1
    if(bh<4||bw<8||bw<bh*.85||area<32||bh>w*.15)continue
    if((y1+y2)/2<.078*w||y1>h-.08*w)continue
    const pad=Math.max(3,bh*.48)
    spans.push([Math.max(0,x1-pad),Math.max(0,y1-pad),Math.min(w,x2+1+pad),Math.min(h,y2+1+pad)])
  }
  return spans.sort((a,b)=>a[1]-b[1]||a[0]-b[0])
}
function decode(out,labels){
  const stride=out.dims.at(-1)
  if(stride!==labels.length)throw Error('识别字表与模型不匹配。')
  let last=0,t='',score=0,count=0
  for(let p=0;p<out.data.length;p+=stride){
    let idx=0
    for(let i=1;i<stride;i++)if(out.data[p+i]>out.data[p+idx])idx=i
    if(idx&&last!==idx){t+=labels[idx];score+=out.data[p+idx];count++}
    last=idx
  }
  return {t,confidence:count?score/count:0}
}
export async function readLines(image,models) {
  const {width,height}=image
  const scale=Math.min(1,1216/Math.max(width,height))
  const w=Math.max(32,Math.round(width*scale/32)*32),h=Math.max(32,Math.round(height*scale/32)*32)
  const det=await run(models.detector,pixels(image,[0,0,width,height],w,h,true),w,h)
  const rects=boxes(det.data,w,h)
  det.dispose()
  if(rects.length>140)throw Error('这张长图文字过多，请拆成几张月度分类截图。')
  const lines=[]
  for(const region of rects){
    const r=region.map((v,i)=>v*(i%2===0?width/w:height/h))
    const rw=Math.max(32,Math.min(680,Math.ceil(48*(r[2]-r[0])/(r[3]-r[1])/8)*8))
    const out=await run(models.reader,pixels(image,r,rw,48),rw,48)
    const {t,confidence}=decode(out,models.labels)
    out.dispose()
    if(t&&confidence>.5)lines.push({x:r[0],y:(r[1]+r[3])/2,t,confidence})
  }
  return {width,lines}
}

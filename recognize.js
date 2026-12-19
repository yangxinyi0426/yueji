// Model downloads are public. Image pixels travel only to a local web worker.
export async function recognize(images,status) {
  const reader=new Worker(new URL('./ocr-worker.js',import.meta.url),{type:'module'})
  const pages=[]
  try{
    for(const url of images){
      const img=new Image()
      img.src=url
      await img.decode()
      const c=document.createElement('canvas')
      c.width=img.naturalWidth;c.height=img.naturalHeight
      const ctx=c.getContext('2d')
      ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
      ctx.drawImage(img,0,0)
      const image=ctx.getImageData(0,0,c.width,c.height)
      c.width=c.height=1
      const page=await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('本机识别超时，请检查网络并分批尝试。')),150000)
        const done=(err,val)=>{clearTimeout(timeout);err?reject(Error(err)):resolve(val)}
        reader.onerror=()=>done('本机识别加载失败，请联网后再试，或选择手动录入。')
        reader.onmessage=({data})=>{
          if(data.ready)status('正在本机识别第 '+(pages.length+1)+' / '+images.length+' 张…')
          else done(data.error,data.page)
        }
        reader.postMessage({width:image.width,height:image.height,data:image.data},[image.data.buffer])
      })
      pages.push(page)
    }
    return pages
  }finally{reader.terminate()}
}

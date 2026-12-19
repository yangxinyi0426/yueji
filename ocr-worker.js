import {loadModels,readLines} from './ocr-engine.js'
import {interpret} from './interpret.js'
let models
self.onmessage=async({data})=>{
  try{
    models??=await loadModels()
    self.postMessage({ready:true})
    const pass=await readLines(data,models)
    const page=interpret([pass])
    if(pass.lines.some(l=>l.x/pass.width>.605&&/\d[.,]\d\d/.test(l.t)&&l.confidence<.91)){
      page.warning+=(page.warning?' ':'')+'有金额识别把握较低，请对照原图。'
    }
    self.postMessage({page})
  }catch(e){
    self.postMessage({error:/[\u4e00-\u9fff]/.test(e.message)?e.message:'未能运行本机识别，请检查网络或浏览器，或手动录入。'})
  }
}

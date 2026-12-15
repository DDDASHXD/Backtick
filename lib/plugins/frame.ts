// Only the trusted renderer touches the DOM. Untrusted view code runs in a
// worker created in the opaque origin and inherits the frame's network policy.
export const frame = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<style>
body{margin:0;color:#242830;background:#fafafa;font:15px/1.5 system-ui;padding:16px}
*{box-sizing:border-box;overflow-wrap:anywhere}
section,article,form{display:grid;align-content:start;gap:12px}
main{display:flex;align-items:start;gap:12px;overflow:auto}
article{flex:1;min-width:190px;background:#fff;border:1px solid #ddd;border-radius:12px;padding:14px}
button,input,textarea,select{border:1px solid #ddd;border-radius:8px;padding:9px 12px;font:inherit;color:inherit;background:white}
button{cursor:pointer;background:#273345;color:white}
button:hover{background:#465776}h2,h3,p{margin:0}small{opacity:.7}p{white-space:pre-wrap}
</style><body><script>
let worker
const send=data=>parent.postMessage(data,"*")
function render(node,depth=0){
 if(depth>30||!node||typeof node!=="object")return document.createTextNode(String(node??""))
 const el=document.createElement(["main","section","article","form","input","button","textarea","h2","h3","p","small","strong","select","option","label"].includes(node.tag)?node.tag:"div")
 if(typeof node.text==="string")el.textContent=node.text
 for(const k of ["placeholder","name","value"])if(typeof node[k]==="string"&&k in el)el[k]=node[k]
 if(el.tagName==="BUTTON")el.type="button"
 for(const child of node.children||[])el.append(render(child,depth+1))
 if(el.tagName==="FORM"){
   // Dispatch locally without granting the frame browser form submission.
   const submit=e=>{e.preventDefault();worker.postMessage({action:node.action,values:Object.fromEntries(new FormData(el))})}
   el.onkeydown=e=>{if(e.key==="Enter"&&e.target.tagName==="INPUT")submit(e)}
   el.onclick=e=>{if(e.target.tagName==="BUTTON"&&!e.target.onclick)submit(e)}
 }
 else if(node.action)el.onclick=()=>worker.postMessage({action:node.action})
 return el
}
onmessage=e=>{
 if(e.source!==parent)return
 if(worker){worker.postMessage(e.data);return}
 const url=URL.createObjectURL(new Blob([e.data.code],{type:"text/javascript"}))
 worker=new Worker(url); URL.revokeObjectURL(url)
 worker.onerror=()=>{document.body.textContent="Unable to load this view."}
 worker.onmessage=({data})=>{
 if(data?.render){const active=document.activeElement,field=active?.name,v=active?.value
 document.body.replaceChildren(render(data.render))
 if(field&&!data.reset){const next=document.getElementsByName(field)[0];if(next){next.value=v;next.focus()}}
 }else if(Number.isSafeInteger(data?.seq)&&typeof data.op==="string")send(data)
 }
}
</script>`

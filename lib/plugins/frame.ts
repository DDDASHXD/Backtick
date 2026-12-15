// The bootstrap runs before any plugin code. Only the initial document receives
// a port. A later navigation cannot inherit the capability or a new bundle.
export const frame = `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; worker-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<style>html,body,#root{height:100%;margin:0}</style>
<div id="root"></div>
<script>
addEventListener('message',function init(e){
 if(e.source!==parent || !e.ports[0])return
 removeEventListener('message',init)
 const port=e.ports[0]
 const theme=values=>{
  for(const [key,value] of Object.entries(values))document.documentElement.style.setProperty(key,value)
 }
 theme(e.data.theme)
 port.addEventListener("message",e=>{if(e.data.theme)theme(e.data.theme)})
 port.start()
 window.__backtick={scope:e.data.scope,port}
 const style=document.createElement('style')
 style.textContent=e.data.css
 document.head.append(style)
 const script=document.createElement('script')
 script.src=URL.createObjectURL(new Blob([e.data.code],{type:'text/javascript'}))
 script.onload=()=>{URL.revokeObjectURL(script.src);port.postMessage({ready:true})}
 script.onerror=()=>port.postMessage({failed:true})
 addEventListener("error",()=>port.postMessage({failed:true}))
 document.body.append(script)
})
</script>`

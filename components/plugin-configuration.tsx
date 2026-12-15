"use client"
import {useEffect,useState} from "react"
import {toast} from "sonner"
import {call} from "@/lib/plugins/client"
import type {Plugin,SettingScope} from "@/lib/plugins/manifest"
import {PluginFrame} from "./plugin-host"
import {Input} from "./ui/input"
import {Button} from "./ui/button"

type Values=Record<string,string|number|boolean>
type Grant={action:string;resource:string}
type Props={p:Pick<Plugin,"m"|"hash">;workspace?:string;scope:SettingScope}
export function PluginConfiguration(props:Props){
 const {p,scope,workspace}=props
 const spec=p.m.settings.find(s=>s.scope===scope)
 const actions=p.m.actions.filter(a=>a.scope===scope)
 if(!spec&&!actions.length)return null
 return <Panel key={workspace+p.hash+scope} {...props} spec={spec} actions={actions}/>
}
function Panel({p,scope,workspace="",spec,actions}:Props&{spec?:Plugin["m"]["settings"][number];actions:Plugin["m"]["actions"]}){
 const [values,set]=useState<Values>()
 const [grants,update]=useState<Grant[]>([])
 const [busy,pending]=useState(false)
 const [error,fail]=useState("")
 const plugin=p.m.id,hash=p.hash
 const hasActions=!!actions.length
 const form=spec&&!spec.custom
 useEffect(()=>{
  let stale=false
  const args=workspace?{workspace,plugin,hash,scope}:{id:plugin,hash,scope}
  Promise.all([form?call<Values>("readSettings",args):{},hasActions?call<Grant[]>("accessList",args):[]]).then(([data,access])=>{
   if(!stale){set(data);update(access)}
  }).catch(e=>{if(!stale)fail(e.message)})
  return ()=>{stale=true}
 },[workspace,plugin,hash,scope,form,hasActions])
 async function save(op:string,data:object){
  pending(true)
  try{
   const ctx=workspace?{workspace,plugin,hash,scope}:{id:plugin,hash,scope}
   await call(op,{...ctx,...data})
   if(op==="approveAction")update(await call<Grant[]>("accessList",ctx))
   toast.success("Plugin settings saved")
  }catch(e){toast.error((e as Error).message)}
  finally{pending(false)}
 }
 if(error)return <p role="alert">{error}</p>
 if(!values)return <p>Loading settings…</p>
 return <section className="space-y-4 rounded-xl border bg-card p-4 text-sm">
 <h3 className="font-semibold capitalize">{scope} settings</h3>
 {spec?.custom?<PluginFrame p={p} scope={scope} workspace={workspace} noteId={null}/>:spec&&
 <form className="grid gap-3" onSubmit={e=>{
  e.preventDefault()
  const fd=new FormData(e.currentTarget)
  const data=Object.fromEntries(spec.fields.flatMap(f=>{
   const value=fd.get(f.name)
   if(f.type==="number"&&value==="")return []
   return [[f.name,f.type==="boolean"?fd.has(f.name):f.type==="number"?Number(value):value]]
  }))
  void save("writeSettings",{data})
 }}>
 {spec.fields.map(f=><label key={f.name} className="flex flex-wrap items-center justify-between gap-2">{f.label}
 {f.type==="boolean"?<input name={f.name} type="checkbox" defaultChecked={values[f.name]===true}/>:<Input name={f.name} type={f.type} step={f.type==="number"?"any":undefined} maxLength={f.maxLength??4096} defaultValue={String(values[f.name]??"")} className="max-w-sm"/>}
 </label>)}
 <Button className="justify-self-end" disabled={busy}>Save</Button>
 </form>}
 {actions.map(a=>{
 const grant=grants.find(g=>g.action===a.id)
 return <form key={a.id} className="grid gap-2 border-t pt-3" onSubmit={e=>{
 e.preventDefault()
 const fields=new FormData(e.currentTarget)
 void save("approveAction",{action:a.id,active:!grant,...Object.fromEntries(fields)})
 e.currentTarget.reset()
 }}>
 <strong>{a.label}</strong>
 <code className="break-all text-xs">{a.method} {a.url.replace("{resource}",grant?.resource??"{resource}")}</code>
 {scope!=="personal"&&<p className="text-muted-foreground">Approval lets this plugin use the action for everyone in this {scope}.</p>}
 {!grant&&a.url.includes("{resource}")&&<Input required name="resource" placeholder="Resource path, e.g. owner/repository" aria-label="Resource path"/>}
 {!grant&&a.url.startsWith("https://")&&<Input type="password" autoComplete="off" name="token" aria-label={a.label+" bearer token"} placeholder="Optional bearer token"/>}
 <Button className="justify-self-start" variant="outline" disabled={busy}>{grant?"Revoke action":"Approve action"}</Button>
 </form>
 })}
 </section>
}

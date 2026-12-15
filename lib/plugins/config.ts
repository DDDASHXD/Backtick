import { createCipheriv,createDecipheriv,createHash,randomBytes } from "node:crypto"
import {z} from "zod"
import {sessionSecret} from "../cookie"
import {getDb} from "../db"
import {key,settingScope,type Manifest,type Plugin,type SettingScope} from "./manifest"
import {check,request,viewBundle,digest} from "./packages"
const secretKey = () =>
  createHash("sha256")
    .update("plugin-credential:" + sessionSecret())
    .digest()
function seal(value: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", secretKey(), iv)
  return Buffer.concat([
    iv,
    c.update(value),
    c.final(),
    c.getAuthTag(),
  ]).toString("base64")
}
function open(value: string) {
  const b = Buffer.from(value, "base64"),
    c = createDecipheriv("aes-256-gcm", secretKey(), b.subarray(0, 12))
  c.setAuthTag(b.subarray(-16))
  return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString()
}
export const configOps=["readSettings","writeSettings","settingsView","accessList","approveAction"] as const
export const configFields={
 scope:settingScope.default("personal"),
 action:key.optional(),
 resource:z.string().max(200).default(""),
 token:z.string().max(4096).regex(/^[!-~]*$/).default(""),
}
export const values=z.record(key,z.union([z.string().max(8000),z.boolean(),z.number()]))
type Package=Pick<Plugin,"m"|"hash">
type Fields=z.infer<typeof values>
type Query=z.infer<ReturnType<typeof configSchema>>
function configSchema(){return z.object({...configFields,op:z.string(),active:z.boolean(),data:values})}

export function validateSettings(m:Manifest,scope:SettingScope,data:Fields){
 const spec=m.settings.find(s=>s.scope===scope)
 check(spec,"Settings unavailable")
 for(const [name,value] of Object.entries(data)){
   const f=spec.fields.find(f=>f.name===name)
   check(f && (f.type==="text"? typeof value==="string" && value.length<=(f.maxLength??4096):typeof value===f.type),"Invalid setting")
 }
 return data
}

type Action=Manifest["actions"][number]
export function actionURL(a:Action,resource:string){
 const slot=a.url.includes("{resource}")
 check(slot ? /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(resource) : !resource,"Invalid resource")
 const url=a.url.replace("{resource}",resource)
 check(url.startsWith("https://") || url===process.env.PLUGIN_ALLOWED_ENDPOINT,"Use public HTTPS")
 return url
}
function identity(scope:SettingScope,workspace:string,user:string){
 if(scope==="instance")return {workspace:"",owner:"instance"}
 check(workspace)
 if(scope==="workspace")return {workspace,owner:"workspace"}
 check(user!=="workspace")
 return {workspace,owner:user}
}
type Approval={_id:string;plugin:string;workspace:string;owner:string;hash:string;action:string;resource:string;secret:string}
const approvals=async()=>(await getDb()).collection<Approval>("pluginApprovals")
function approvalKey(p:Package,a:Action,workspace:string,user:string){
 const {owner,workspace:ws}=identity(a.scope,workspace,user)
 return digest(JSON.stringify([p.m.id,p.hash,a.id,ws,owner]))
}
export async function configure(p:Package,q:Query, workspace="",user="",manager=false){
 const {m,hash}=p
 const scope=q.scope
 const admin=!workspace
 check(admin?scope==="instance":scope!=="instance"||q.op==="readSettings")
 const target={plugin:m.id,...identity(scope,workspace,user)}
 if(q.op!=="readSettings")check(admin||scope==="personal"||manager)
 if(q.op==="accessList"){
  return (await approvals()).find({...target,hash},{projection:{_id:0,action:1,resource:1}}).toArray()
 }
 if(q.op==="approveAction"){
   const a=m.actions.find(a=>a.id===q.action&&a.scope===scope)
   check(a,"Unknown action")
   const _id=approvalKey(p,a,workspace,user)
   const col=await approvals()
   if(!q.active) await col.deleteOne({_id})
   else {
     const url=actionURL(a,q.resource)
     check(!q.token || url.startsWith("https://"),"Credentials require HTTPS")
     await col.replaceOne({_id},{...target,hash,action:a.id,resource:q.resource,secret:seal(q.token)},{upsert:true})
   }
   return true
 }
 const spec=m.settings.find(s=>s.scope===scope)
 check(spec,"Settings unavailable")
 if(q.op==="settingsView"){
   check(spec.custom)
   return viewBundle(hash,true)
 }
 const db=await getDb()
 const col=db.collection<{_id:string;data:Fields}>("pluginSettings")
 const _id=digest(JSON.stringify(target))
 if(q.op==="readSettings"){
   const saved=(await col.findOne({_id}))?.data??{}
   return Object.fromEntries(spec.fields.filter(f=>Object.hasOwn(saved,f.name)).map(f=>[f.name,saved[f.name]]))
 }
 check(q.op==="writeSettings")
 await col.updateOne({_id},{$set:{...target,data:validateSettings(m,scope,q.data)}},{upsert:true})
 return true
}

export async function invoke(p:Package,workspace:string,user:string,id:string,body?:unknown,job?:string){
 const a=p.m.actions.find(a=>a.id===id)
 check(a && p.m.permissions.includes("network"),"Unknown action")
 const grant=await (await approvals()).findOne({_id:approvalKey(p,a,workspace,user)})
 check(grant,"Action needs approval")
 const url=actionURL(a,grant.resource)
 const payload=body===undefined?undefined:JSON.stringify(body)
 check(payload===undefined || (a.method!=="GET"&&payload.length<=64000),"Invalid request body")
 const token=open(grant.secret)
 const bytes=await request(url,url===process.env.PLUGIN_ALLOWED_ENDPOINT,{
  Accept:"application/json",
  ...(payload?{"Content-Type":"application/json"}:{}),
  ...(job?{"Idempotency-Key":job}:{}),
  ...(token?{Authorization:"Bearer "+token}:{})
 },0,{method:a.method,body:payload})
 check(bytes.length<256000,"Response too large")
 const text=bytes.toString()
 check(!token||!text.includes(token),"Unsafe response")
 return text?JSON.parse(text):null
}

export type { Manifest } from "./manifest.js"
type Fields = Record<string, string | number | boolean>
export type Row<T = Fields> = {
  _id: string
  author: string
  created: string
  workspace: string
  data: T
}
export type Job = (input: {
  id: string
  event: string
  response: unknown
}) => { collection: string; data: Fields }[]
import type { SettingScope } from "./manifest.js"
type Bridge = {scope?:SettingScope; port: MessagePort}
const pending = new Map<number, (reply: {value: unknown; error?: string})=>void>()
let seq=0
let connected=false
function bridge() {
 const api=(globalThis as typeof globalThis & {__backtick?:Bridge}).__backtick
 if(!api) throw Error("Open this plugin in Backtick")
 if(!connected) {
   api.port.addEventListener("message", ({data})=>pending.get(data.seq)?.(data))
   api.port.start()
   connected=true
 }
 return api
}
function request<T>(op:string,args:unknown={}):Promise<T>{
 const n=++seq
 return new Promise((resolve,reject)=>{
  const {port}=bridge()
  const timer=setTimeout(()=>{pending.delete(n);reject(Error("Request timed out"))},15000)
  pending.set(n,({value,error})=>{
    clearTimeout(timer);pending.delete(n)
    if(error)reject(Error(error))
    else resolve(value as T)
  })
  port.postMessage({seq:n,op,args})
 })
}
function collection<T extends Fields = Fields>(name: string) {
  return {
    find: (data: Partial<T> = {}) => request<Row<T>[]>("find", { name, data }),
    insert: (data: T) => request<string>("insert", { name, data }),
    update: (id: string, data: T) =>
      request<boolean>("update", { name, id, data }),
    delete: (id: string) => request<boolean>("delete", { name, id }),
  }
}
export const app = {

  db: { collection },
  settings: {
    get scope(){return bridge().scope},
    read: <T extends Fields=Fields>(scope:SettingScope=bridge().scope??"personal")=>request<Partial<T>>("readSettings",{scope}),
    save: (data:Fields)=>request<boolean>("writeSettings",{data}),
  },
  http: {
    request: <T=unknown>(action:string,body?:unknown)=>request<T>("http",{action,body}),
  },
  notes: () =>
    request<{ id: string; title: string; updated: string }[]>("notes"),
  editor: {
    read: () => request<string>("read"),
    edit: (
      base: string,
      changes: { from: number; to: number; insert: string }[],
    ) => request<boolean>("edit", { base, changes }),
  },
  files: {
    list: () => request<{ name: string; content: string }[]>("files"),
    save: (name: string, content: string) =>
      request<boolean>("saveFile", { name, content }),
  },
}

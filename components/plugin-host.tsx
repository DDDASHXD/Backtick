"use client"
import { useEffect, useRef, useState, useCallback } from "react"
import { toast } from "sonner"
import { createContext, useContext, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { subscribeNoteActions } from "@/lib/editor-bridge"
import { noteView, viewPath } from "./plugin-ui"
import type { NoteRecord } from "@/lib/types"
import { registerPluginAction } from "@/lib/actions/registry"
import { getEditorBridge } from "@/lib/editor-bridge"
import { updateSyntax } from "@/lib/plugins/syntax"
import { frame } from "@/lib/plugins/frame"
import { call } from "@/lib/plugins/client"
import type { Active,SettingScope } from "@/lib/plugins/manifest"
import { z } from "zod"
type Scope = { workspace: string; noteId: string | null }
type List = { manager: boolean; items: Active[] }
const fail = (e: Error) => toast.error(e.message)
export const context = (workspace: string, p: Package) => ({
  plugin: p.m.id,
  hash: p.hash,
  workspace,
})
const edit = z.object({
  base: z.string(),
  changes: z
    .array(
      z.object({
        from: z.number().int().nonnegative(),
        to: z.number().int().nonnegative(),
        insert: z.string(),
      }),
    )
    .max(1000),
})
async function editor(scope: Scope, p: Package, write = false) {
  const id = scope.noteId
  if (!id) throw Error("Open a saved note first")
  await call("authorize", { ...context(scope.workspace, p), id, write })
  const bridge = getEditorBridge(id)
  if (!bridge) throw Error("Open the editor first")
  return bridge
}
type Package = Pick<Active,"hash"|"m">
const tokens = ["background","foreground","card","card-foreground","popover","popover-foreground","primary","primary-foreground","secondary","secondary-foreground","muted","muted-foreground","accent","accent-foreground","border","input","ring","destructive","radius","sidebar","settings-navigation","brand-accent"]
function themeValues(){
 const styles=getComputedStyle(document.body)
 return Object.fromEntries(tokens.map(name=>["--"+name,styles.getPropertyValue("--"+name)]))
}
export function PluginFrame({p,workspace,noteId,scope}:{p:Package;scope?:SettingScope}&Scope){
 const [error,setError]=useState("")
 const ref=useRef<HTMLIFrameElement>(null)
 const hash=p.hash, plugin=p.m.id
 useEffect(()=>{
   const element=ref.current
   if(!element)return
   const channel=new MessageChannel()
   const port=channel.port1
   const ctx=workspace?{workspace,plugin,hash}:{id:plugin,hash}
   let closed=false,started=false,count=0
   function stop(message:string){
     if(!closed)setError(message)
     closed=true
     port.close()
   }
   const timeout=setTimeout(()=>stop("This plugin did not start. Reopen to retry."),20000)
   const reset=setInterval(()=>{count=0},1000)
   const theme=new MutationObserver(()=>port.postMessage({theme:themeValues()}))
   theme.observe(document.documentElement,{attributes:true,attributeFilter:["class","style","data-theme"]})
   theme.observe(document.body,{attributes:true,attributeFilter:["class","style","data-theme"]})
   theme.observe(document.head,{childList:true,subtree:true,characterData:true})
   // Instance settings have no workspace privileges. A settings frame may only
   // change the scope that the host opened for the current user.
   port.onmessage=async({data})=>{
     if(closed||!data)return
     if(++count>30)return stop("Plugin request limit exceeded.")
     if(data.ready){clearTimeout(timeout);return}
     if(data.failed)return stop("Unable to load this plugin.")
     const {op,seq,args}=data
     if(!Number.isSafeInteger(seq)||typeof op!=="string")return
     try{
       let value:unknown
       if(op==="readSettings")value=await call(op,{...ctx,scope:scope??args.scope})
       else if(scope && op==="writeSettings")value=await call(op,{...ctx,scope,data:args.data})
       else if(scope)throw Error("Unavailable in settings")
       else if(op==="read")value=(await editor({workspace,noteId},p)).read()
       else if(op==="edit"){
         const {base,changes}=edit.parse(args)
         ;(await editor({workspace,noteId},p,true)).edit(base,changes)
         value=true
       }else if(["find","insert","update","delete","files","saveFile","notes","http"].includes(op)){
         value=await call(op,{...args,...ctx})
       }else throw Error("Unknown operation")
       if(!closed)port.postMessage({seq,value})
     }catch(e){if(!closed)port.postMessage({seq,error:(e as Error).message})}
   }
   element.onload=async()=>{
     if(started)return stop("Plugin navigation blocked.")
     started=true
     try{
       const bundle=await call<{code:string;css:string}>(scope?"settingsView":"view",{...ctx,scope})
       if(!closed)element.contentWindow?.postMessage({...bundle,scope,theme:themeValues()},"*",[channel.port2])
     }catch(e){stop((e as Error).message)}
   }
   element.srcdoc=frame
   return ()=>{
     closed=true
     element.onload=null
     theme.disconnect()
     port.close()
     clearInterval(reset)
     clearTimeout(timeout)
   }
 },[workspace,hash,plugin,noteId,scope])
 if(error)return <p role="alert" className="p-6 text-sm">{error}</p>
 return <iframe ref={ref} title={scope?p.m.name+" "+scope+" settings":p.m.name} sandbox="allow-scripts" referrerPolicy="no-referrer" className={scope?"block h-64 w-full border-0":"block h-full w-full border-0"} />
}
export function PluginView({ p, workspace, noteId }: { p: Active } & Scope) {
  const ready = useSyncExternalStore(
    subscribeNoteActions,
    () => !noteId || !!getEditorBridge(noteId),
    () => false,
  )
  return ready ? (
    <PluginFrame
      key={workspace + p.hash + noteId}
      p={p}
      workspace={workspace}
      noteId={noteId}
    />
  ) : null
}
export function switchPlugin(id?: string) {
  const url = new URL(location.href)
  if (id) url.searchParams.set("plugin", id)
  else if (url.searchParams.has("plugin")) url.searchParams.delete("plugin")
  else return
  window.history.pushState(null, "", url)
}
type Shell = {
  workspace: string
  slug: string
  name: string
  notes: NoteRecord[]
  noteId: string | null
}
const empty = { manager: false, items: [] as Active[] }
const Plugins = createContext<
  List &
    Shell & { loaded: boolean; failed: boolean; reload: () => Promise<void> }
>({
  ...empty,
  workspace: "",
  slug: "",
  name: "",
  notes: [],
  noteId: null,
  loaded: false,
  failed: false,
  reload: async () => {},
})
export const usePlugins = () => useContext(Plugins)
export function PluginHost({
  children,
  ...shell
}: Shell & { children: React.ReactNode }) {
  const { workspace, slug } = shell
  const router = useRouter()
  const [data, set] = useState<List & { workspace: string }>()
  const [failed, setFailed] = useState(false)
  const state = !failed && data?.workspace === workspace ? data : empty
  const generation = useRef(0)
  const reload = useCallback(async () => {
    const n = ++generation.current
    if (!workspace) return
    const result = await call<List>("list", { workspace }).catch((error) => {
      if (n === generation.current) setFailed(true)
      throw error
    })
    if (n === generation.current) {
      setFailed(false)
      set((old) =>
        old?.workspace === workspace &&
        JSON.stringify(old.items) === JSON.stringify(result.items) &&
        old.manager === result.manager
          ? old
          : { ...result, workspace },
      )
    }
  }, [workspace])
  useEffect(() => {
    const refresh = () => void reload().catch(() => {})
    refresh()
    const timer = setInterval(refresh, 20000)
    window.addEventListener("focus", refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", refresh)
    }
  }, [reload])
  useEffect(() => {
    const active = state.items.filter((p) => p.active)
    updateSyntax(active.flatMap((p) => p.m.syntax))
    const unregister = [
      registerPluginAction({
        id: "plugin.manage",
        name: "Workspace plugins",
        category: "Workspace",
        run: () => router.push("/settings/plugins"),
      }),
    ]
    for (const p of active) {
      if (p.m.view)
        unregister.push(
          registerPluginAction({
            id: "plugin." + p.m.id,
            name: p.m.view,
            category: "View",
            run: (ctx) => {
              if (noteView(p.m) && ctx.noteId && !ctx.noteIsDraft)
                switchPlugin(p.m.id)
              else router.push(viewPath(slug, p.m))
            },
          }),
        )
      p.m.commands.forEach((c, i) =>
        unregister.push(
          registerPluginAction({
            id: "plugin." + p.m.id + "." + i,
            name: c.name,
            category: "Edit",
            enabled: (ctx) => !!ctx.noteId,
            shortcut: c.shortcut
              ? [{ key: c.shortcut, primary: true, shift: true }]
              : undefined,
            run: (ctx) =>
              editor({ workspace, noteId: ctx.noteId }, p, true)
                .then((b) => b.insert(c.insert))
                .catch(fail),
          }),
        ),
      )
    }
    return () => {
      unregister.forEach((f) => f())
      updateSyntax([])
    }
  }, [state, workspace, slug, router])
  const theme = state.items.find((p) => p.active && p.theme)?.m.theme
  const palette = theme && {
    ...theme,
    ...(theme.background && {
      "workspace-paper": theme.background,
      "settings-navigation": theme.background,
    }),
    ...(theme.card && { "settings-field": theme.card }),
    ...(theme.border && {
      input: theme.border,
      "settings-field-border": theme.border,
    }),
    ...(theme.foreground && {
      "card-foreground": theme.foreground,
      "popover-foreground": theme.foreground,
      "muted-foreground":
        "color-mix(in srgb,var(--foreground) 78%,var(--background))",
      "accent-foreground": theme.foreground,
      "secondary-foreground": theme.foreground,
    }),
    ...(theme.primary && {
      "brand-accent": theme.primary,
      "primary-foreground": theme.background ?? "var(--background)",
    }),
    ...(theme.muted && {
      accent: theme.muted,
      secondary: theme.muted,
      "workspace-tile": theme.muted,
    }),
  }
  return (
    <Plugins.Provider
      value={{
        ...shell,
        ...state,
        failed,
        loaded: failed || (!!data && data.workspace === workspace),
        reload,
      }}
    >
      {palette && theme && (
        <style>
          {":root,html body{" +
            Object.entries(palette)
              .map(([k, v]) => "--" + k + ":" + v + " !important;")
              .join("") +
            "} .cm-editor .cm-content{" +
            (theme.text ? "color:" + theme.text + "!important;" : "") +
            "} .cm-editor{" +
            (theme.editor ? "background:" + theme.editor + "!important;" : "") +
            "}"}
        </style>
      )}
      {children}
    </Plugins.Provider>
  )
}
export function useCommands() {
  const { workspace, noteId, items } = usePlugins()
  return items
    .filter((p) => p.active)
    .flatMap((p) =>
      p.m.commands.map((c) => ({
        name: c.name,
        run: () =>
          editor({ workspace, noteId }, p, true)
            .then((b) => b.insert(c.insert))
            .catch(fail),
      })),
    )
}

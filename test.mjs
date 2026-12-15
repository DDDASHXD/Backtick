import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { manifest } from "./dist/manifest.js"
import { app } from "./dist/index.js"
test("starter manifest", () =>
  assert.equal(
    manifest.parse(JSON.parse(readFileSync("example/manifest.json"))).id,
    "local.hello",
  ))
test("uses a private port for scoped requests",async()=>{
 const {port1,port2}=new MessageChannel()
 globalThis.__backtick={scope:"workspace",port:port1}
 port2.onmessage=({data})=>port2.postMessage({seq:data.seq,value:data.args})
 try{
  assert.deepEqual(await app.settings.read(),{scope:"workspace"})
  assert.deepEqual(await app.http.request("issues"),{action:"issues",body:undefined})
 }finally{port1.close();port2.close()}
})

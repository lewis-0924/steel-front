// Run with node tests/campaign.cjs. Only the DOM, audio, drawing and delays are stubbed.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const elements = {},
  ctx = new Proxy({}, { get: (_, k) => (k === "canvas" ? {} : () => ctx) });
const element = () => ({
  style: {},
  children: [],
  getContext: () => ctx,
  after() {},
});
const items = new Map();
const localStorage = {
  getItem: (key) => items.get(key) ?? null,
  setItem: (key, val) => items.set(key, val),
  removeItem: (key) => items.delete(key),
};
const document = {
  getElementById: (s) => (elements[s] ??= element()),
  createElement: element,
};
const script = fs
  .readFileSync(path.join(__dirname, "../index.html"), "utf8")
  .split("<script>")[1]
  .split("</script>")[0];
const logic = script
  .replace(/function paintMap\(\)\s*\{/, "function paintMap(){return;")
  .replace(/if \(skip\) return;/, "return;")
  .replace("function draw() {", "function draw() {return;");
vm.runInNewContext(
  logic +
    `
(async()=>{
mute=true
// Replay every chapter through the serialized representation, including
// selection, provisional moves and predictions, before committing an action.
function cycle(){
 const state=snapshot()
 assert.ok(validBattle(state),mode)
 assert.ok(writeSlot(1,state))
 const reloaded=readSlot(1)
 assert.ok(reloaded.data,reloaded.error)
 restore(reloaded.data)
 assert.equal(JSON.stringify({...snapshot(),time:0}),JSON.stringify({...state,time:0}))
}
const initial=snapshot()
assert.ok(writeSlot(2,initial))
launch(4)
assert.equal(readSlot(2).data.level,0)
localStorage.setItem(slotKey(3),'invalid')
assert.ok(readSlot(3).error)
initial.units[0].hp=-1
assert.ok(!validBattle(initial))
restore(readSlot(2).data)
choices[0][1]();pick({x:3,y:5});cycle();cancel()
assert.equal(active.x,2)
assert.equal(readSlot(0).data.units[0].x,2)
const originalCheckpoint=checkpoint
checkpoint=(...args)=>{
 originalCheckpoint(...args)
 const slot=readSlot(0)
 assert.ok(slot.data,slot.error)
}

assert.equal(plans.length,chapters.length)
for(let i=0;i<chapters.length;i++){
launch(i)
assert.equal(new Set(units.map(key)).size,units.length)
assert.ok(units.every(u=>land(u.x,u.y)))
assert.equal(tile(base.x,base.y),'h')
assert.ok(terrain.every(row=>row.length===16))
assert.ok(!check())
Object.assign(team(true)[0],base);assert.ok(check());assert.ok(!records[i])
start()
for(const u of team(false))u.hp=0
assert.ok(check());assert.ok(!records[i])
start()
if(stage.hold){
round=stage.hold-1;assert.ok(!check(true));round++
assert.ok(!check());assert.ok(check(true));assert.equal(records[i],round)
}
if(stage.target){
for(const u of team(true))u.hp=0
assert.ok(!check())
}
delete records[i];start()
for(const [r,j,x,y,v,w] of plans[i]){
assert.equal(active.i,j);assert.equal(round,r);assert.ok(!busy&&!done)
cycle();choices[0][1]();cycle();assert.ok(range.has(key({x,y})));pick({x,y});cycle()
if(v!=null){choices[0][1]();cycle();choices[w][1]();cycle();pick(units[v]);assert.equal(mode,'confirm');cycle();await choices[0][1]()}
else choices[1][1]()
if(busy)await new Promise(resolve=>setImmediate(resolve))
}
assert.ok(done);assert.equal(records[i],round)
assert.equal(readSlot(0).data,undefined)
assert.equal(readSlot(1).data.level,i)
assert.equal(readSlot(2).data.level,0)
console.log(stage.name,round)
}
})()`,
  {
    document,
    localStorage,
    setTimeout: (f) => f(),
    setImmediate,
    assert,
    console,
    plans: require("./routes.json"),
  },
);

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
  append(child) {
    this.children.push(child);
  },
  replaceChildren() {
    this.children = [];
  },
  showModal() {
    this.open = true;
  },
  close() {
    this.open = false;
  },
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
  .replace("function draw() {", "function draw() {return;");
vm.runInNewContext(
  logic +
    `
(async () => {
  mute = true;
  playDuel = (duel, stop, done) => done();
  // Ignore colors so a recolor alone cannot pass as a new chassis.
  const forms = new Set(), seen = new Set();
  const terrains = new Set(chapters.flatMap(c => [...c.map.join("")]));
  assert.deepEqual(terrains, new Set(Object.keys(names)));
  for (const {u} of arsenal) {
    if (seen.has(u.skin??u.i)) continue;
    seen.add(u.skin??u.i);
    const points = [];
    const record = (...coords) => {
      assert.ok(coords.every(Number.isFinite));
      points.push(coords);
    };
    const pen = new Proxy(ctx("pic"), {
      get: (obj, key) => ["lineTo", "ellipse", "arc"].includes(key) ? record : obj[key],
    });
    robot(pen, u, 0, 0, u.bad);
    assert.ok(points.length, u.name);
    forms.add(JSON.stringify(points));
  }
  assert.equal(forms.size, 22);
  console.log("9 种地形和 22 款机体造型通过");
  // All nine backdrops must be reachable from walkable squares. A shore
  // substitutes for grass only, not a bridge, road or other terrain.
  const firstMap = terrain, reachable = new Set();
  assert.deepEqual(new Set(Object.keys(scenes)), terrains);
  assert.deepEqual(new Set(Object.keys(sceneNames)), terrains);
  for (const chapter of chapters) {
    terrain = chapter.map;
    each((x, y, tileName) => {
      if (!land(x,y)) return;
      const banks = dirs.map(([dx,dy]) => tile(x+dx,y+dy));
      const expected = tileName === "." ? ["~","w"].find(k => banks.includes(k)) || "." : tileName;
      assert.equal(firingScene({x,y}), expected);
      reachable.add(expected);
    });
  }
  terrain = firstMap;
  assert.deepEqual(reachable, terrains);
  const { u: lead, v: enemyUnit, w: rifle } = arsenal[1];
  const shooter = { ...lead, x: 7, y: 5 }, defender = { ...enemyUnit, x: 7, y: 6 };
  const attackScene = new Duel(ctx("sample"),shooter,defender,rifle,500,80,false);
  const counterScene = new Duel(ctx("sample"),defender,shooter,defender.w[0],500,80,false,true);
  assert.equal(attackScene.scene, "r");
  assert.equal(counterScene.scene, "f");
  for (const name of terrains) {
    const demoScene = new Duel(ctx("sample"),lead,enemyUnit,rifle,500,80,false,false,name);
    assert.equal(demoScene.scene, name);
    demoScene.frame(110);
    demoScene.frame(demoScene.hit + 145);
    assert.ok(backdrops.size <= 3);
  }
  console.log("9 种战斗场景、河岸与海岸、攻击和反击切景通过");
  // Each playable weapon must have its own render path. Draw times out of
  // order, as a player can seek backwards in a preview.
  const weapons = new Set();
  for (let i = 0; i < chapters.length; i++)
    for (const unit of deploy(i, newTeam(4)))
      for (const w of unit.w) weapons.add(w.n);
  // Each new family must be present outside the preview as well.
  const veteran = newTeam(4);
  for(const [key, kit] of Object.entries(loadouts)){
    assert.equal(kit.length,3);
    if(key in recruits && key!=="ally"){
      enroll(veteran,key,4);
      const index = veteran.pilots.length-1;
      const unit = extraUnit(index,veteran);
      assert.equal(unit.skin,key);
      assert.deepEqual(unit.w.map(w=>w.n),kit.map(row=>row[0]));
      assert.equal(unit.w[2].c,35);
      veteran.pilots[index].xp=399;
      assert.equal(extraUnit(index,veteran).w.length,2);
      veteran.pilots[index].xp=400;
      unit.w.forEach(w=>weapons.add(w.n));
    }
  }
  for(const [i,phase] of [[19,0],[25,0],[25,1],[25,2]]){
    const boss=deploy(i,veteran,{...freshOps(),phase}).find(u=>u.core);
    assert.ok(boss);
    for(const w of boss.w){
      assert.equal(battleWeapon(boss,w),w);
      const final=battleWeapon({...boss,hp:boss.max/2},w);
      assert.equal(final.n,loadouts[boss.skin][2][0]);
      assert.deepEqual({...final,n:w.n},w);
      weapons.add(w.n);
      weapons.add(final.n);
    }
    if(i===19){
      configureBoss(boss,chapters[i],{...freshOps(),cut:3});
      assert.equal(battleWeapon({...boss,hp:1},boss.w[0]),boss.w[0]);
    }
  }
  const sky=deploy(18,veteran).find(u=>u.core);
  assert.equal(battleWeapon({...sky,hp:1},sky.w[0]),sky.w[0]);
  for (const [chapter,contact] of Object.entries(contacts)) {
    const enemy=deploy(Number(chapter)-1,newTeam(4)).find(u=>u.candidate);
    assert.deepEqual(enemy.w.map(w=>w.n),loadouts[contact.key].slice(0,2).map(row=>row[0]));
  }
  const originalFight=fight;
  const oldLevel=level;
  level=14;ops.support=true;
  const support=[];
  fight=async (u,v,w)=>{ support.push(w.n); weapons.add(w.n) };
  for(round=1;round<=3;round++) await airSupport();
  assert.deepEqual(support,["消音长铳","消音长铳","雾海猎杀"]);
  round=1;level=oldLevel;delete ops.support;fight=originalFight;
  assert.equal(weapons.size, 61);
  assert.equal(arsenal.length,61);
  assert.deepEqual(new Set(arsenal.map(a => a.w.n)), weapons);
  assert.equal(new Set(arsenal.map(a => shots[a.w.n][2])).size, weapons.size);
  const unmodified = JSON.stringify([units, crew, arsenal]);
  const launches = new Set(), hits = new Set();
  for (const {u, v, w} of arsenal) {
    const patterns = [];
    for (const amount of [0, w.p, v.hp]) {
      const duel = new Duel(ctx("sample"), u, {...v, hp: v.hp - amount}, w,
        v.hp, amount, true, true);
      assert.ok(duel.duration > duel.hit && duel.hit > 0);
      const events = [];
      weaponSound(duel, {
        tone: (...args) => events.push(["tone", ...args]),
        hiss: (...args) => events.push(["hiss", ...args]),
        sample: (name, ...args) => events.push([name, ...args]),
      });
      for (const [kind, at, ...args] of events) {
        assert.ok(["tone","hiss","servo","slice","blast"].includes(kind));
        assert.ok(at >= 0 && at < duel.duration / 1000);
        assert.ok(args.every(value => typeof value === "string" || Number.isFinite(value)));
      }
      patterns.push(events);
      for (const ms of [0, duel.hit * .21, duel.hit * .82, duel.hit,
        duel.hit + 145, duel.duration, duel.hit * .56]) duel.frame(ms);
    }
    const [miss, hit, kill] = patterns;
    // The shared prefix is the firing sequence. Only contacts may add damage cues.
    const contact = hit.findIndex((e,i) => JSON.stringify(e) !== JSON.stringify(miss[i]));
    assert.ok(contact > 0 && contact < miss.length, w.n);
    launches.add(JSON.stringify(hit.slice(0,contact)));
    hits.add(JSON.stringify(hit.slice(contact)));
    assert.deepEqual(kill.slice(0,hit.length), hit);
    assert.ok(kill.length > hit.length);
  }
  assert.equal(launches.size, weapons.size);
  assert.equal(hits.size, weapons.size);
  assert.equal(JSON.stringify([units, crew, arsenal]), unmodified);
  console.log("61 种武器演出与音效、反击、必闪和击破通过");
  // Replay every chapter through the serialized representation, including
  // selection, provisional moves and predictions, before committing an action.
  function cycle() {
    const state = snapshot();
    assert.ok(validBattle(state), mode);
    assert.ok(writeSlot(1, state));
    const reloaded = readSlot(1);
    assert.ok(reloaded.data, reloaded.error);
    restore(reloaded.data);
    assert.equal(
      JSON.stringify({ ...snapshot(), time: 0 }),
      JSON.stringify({ ...state, time: 0 }),
    );
  }
  // Pin only the initial draw for reproducible replay. Neither prediction nor
  // saving/loading advances the combat stream.
  const realTactics = newTactics;
  newTactics=()=>({...realTactics(),manual:false,seed:23456789+level});
  const initial = snapshot();
  assert.ok(writeSlot(2, initial));
  launch(4);
  assert.equal(readSlot(2).data.level, 0);
  localStorage.setItem(slotKey(3), "invalid");
  assert.ok(readSlot(3).error);
  initial.units[0].hp = -1;
  assert.ok(!validBattle(initial));
  restore(readSlot(2).data);
  choices[0][1]();
  pick({ x: 3, y: 5 });
  cycle();
  cancel();
  assert.equal(active.x, 2);
  assert.equal(readSlot(0).data.units[0].x, 2);
  const resumes = new Map();
  const originalCheckpoint = checkpoint;
  checkpoint = (...args) => {
    originalCheckpoint(...args);
    const slot = readSlot(0);
    assert.ok(slot.data, slot.error);
    const s = slot.data;
    if (s.enemyFrom !== null && s.round === 1) {
      if (s.level === 14 && s.ops.support && s.ops.aided && s.enemyFrom === 3)
        resumes.set("支援", {mid:s});
      if (s.level === 19 && s.ops.step === 1 && !s.ops.cut && !resumes.has("连动"))
        resumes.set("连动", {mid:s});
    }
    for (const pair of resumes.values()) {
      if (!pair.next && s.level === pair.mid.level && s.round === pair.mid.round + 1 && s.enemyFrom === null)
        pair.next = s;
    }
  };

  // Exercise each pilot's unlocks, costs, buffs, conversion of pre-growth slots,
  // action rollback, and settlement without relying on fabricated campaign wins.
  home = newTeam();
  launch(0);
  assert.equal(buy(0, 0), true);
  assert.equal(buy(0, 1), true);
  assert.equal(buy(0, 2), true);
  assert.equal(buy(0, 3), false);
  assert.equal(crew.cash, 400);
  assert.equal(active.max, 1780);
  assert.equal(active.enMax, 75);
  assert.equal(active.armor, 25);
  assert.equal(cast(2), false);
  assert.equal(cast(3), false);
  assert.equal(cast(0), true);
  assert.equal(cast(0), false);
  assert.equal(active.sp, 30);
  assert.equal(movement(active), 8);
  cycle();
  assert.equal(active.effects.speed, true);
  choices[0][1]();
  pick({ x: 9, y: 5 });
  assert.equal(active.x, 9);
  cycle();
  cancel();
  assert.equal(active.x, 2);
  assert.ok(!buy(0, 0));
  start();
  assert.equal(active.sp, 40);
  assert.equal(active.hp, 1780);
  assert.equal(active.en, 75);
  assert.equal(crew.cash, 400);
  home = newTeam(4);
  launch(0);
  assert.equal(buy(0, 3), true);
  assert.equal(active.w[2].p, 1032);
  assert.equal(active.w[2].c, 35);
  active.hp = 500;
  assert.equal(cast(2), true);
  assert.equal(active.hp, 500 + Math.ceil(active.max * 0.35));
  assert.equal(cast(4), true);
  assert.equal(cast(3), false);
  const scout = units[4];
  assert.equal(damage(active, scout.w[1], scout), 110);
  cycle();
  assert.equal(active.effects.wall, true);
  start();
  assert.equal(cast(1), true);
  assert.equal(damage(active, units[4].w[1], units[4]), 0);
  await strike(units[4], active, units[4].w[1]);
  assert.equal(active.hp, active.max);
  assert.equal(active.effects.dodge, undefined);
  start();
  assert.equal(cast(3), true);
  assert.equal(cast(5), true);
  cycle();
  active.will=110;
  tactics.seed=1;
  const beforeShot = snapshot();
  const shoot = async () => {
    const foe = units[4];
    assert.equal(damage(foe, active.w[2], active), 1717);
    await fight(active, foe, active.w[2]);
    assert.equal(foe.hp, 0);
    assert.equal(active.en, 25);
    assert.equal(active.effects.heat, undefined);
    assert.equal(active.effects.luck, undefined);
    assert.equal(crew.cash, 2500);
    assert.equal(crew.pilots[0].xp, 460);
  };
  await shoot();
  restore(beforeShot);
  await shoot();
  start();
  assert.equal(crew.cash, 1700);
  assert.equal(crew.pilots[0].xp, 400);
  home = newTeam();
  launch(0);
  levelUp(0, 80);
  const drone = units[4];
  drone.x = 3;
  drone.y = 5;
  drone.hp = 100;
  tactics.seed=1;
  await fight(drone, active, drone.w[0]);
  assert.equal(drone.hp, 0);
  assert.equal(crew.pilots[0].xp, 140);
  assert.equal(active.max, 1690);
  assert.equal(crew.cash, 3400);
  levelUp(0, 260);
  assert.equal(active.w[2].n, "烈焰斩");
  levelUp(0, 99999);
  assert.equal(pilotLevel(crew.pilots[0]), 99);
  assert.equal(active.spMax, 100);
  assert.equal(crew.pilots[0].xp, 9800);
  start();
  assert.equal(crew.pilots[0].xp, 0);
  assert.equal(crew.cash, 3000);
  home = newTeam(11);
  launch(11);
  prepareStage(home,freshOps(true));
  select(units[0]);
  const legacy = snapshot();
  delete legacy.ops;
  const v2 = clone(legacy);
  v2.version = 2;
  delete v2.crew.story;
  delete v2.home.story;
  assert.ok(validBattle(v2));
  restore(v2);
  assert.ok(ops.legacy);
  assert.equal(units.length, stage.foes.length+3);
  cycle();
  start();
  assert.equal(ops.legacy,false);
  assert.equal(units.length,stage.foes.length+3+stage.waves.length);
  legacy.version = 1;
  delete legacy.home;
  delete legacy.crew;
  delete legacy.started;
  for (const u of legacy.units) {
    delete u.effects;
    delete u.sp;
  }
  legacy.units[0].hp -= 240;
  legacy.units[0].en = 15;
  assert.ok(validBattle(legacy));
  home = newTeam();
  restore(legacy);
  assert.equal(active.max, 2590);
  assert.equal(active.hp, 2350);
  assert.equal(active.en, 15);
  assert.equal(active.w[0].p, 818);
  assert.equal(active.sp, 62);
  cycle();
  const broken = snapshot();
  broken.units[0].sp = 1000;
  assert.ok(!validBattle(broken));
  home = newTeam();
  launch(0);
  console.log("成长、改造、精神与旧档迁移通过");

  // V2 tactics. Pin representative hits, misses and criticals, but run the
  // real combat and movement code, including volley costs and support.
  home = newTeam(5);
  launch(0);
  let pilot = units[0], foe = units[4];
  Object.assign(foe,{x:3,y:5});
  assert.ok(!can(pilot,foe,pilot.w[2]));
  gain(pilot,10);
  assert.ok(can(pilot,foe,pilot.w[2]));
  const baseCrit=odds(pilot,foe,pilot.w[0]).crit;
  const baseAim=odds(foe,pilot,foe.w[0]).hit;
  pilot.hp=100;
  assert.equal(odds(pilot,foe,pilot.w[0]).crit,baseCrit+20);
  assert.equal(odds(foe,pilot,foe.w[0]).hit,baseAim-20);
  pilot.hp=pilot.max;
  const savedSeed=tactics.seed;
  const forecast=predict(foe,pilot,foe.w[0]);
  planEnemy(foe);
  assert.equal(tactics.seed,savedSeed);
  assert.equal(odds(foe,pilot,foe.w[0],"evade").hit,forecast.hit-40);
  tactics.seed=8;
  assert.equal((await strike(foe,pilot,foe.w[0])).d,forecast.fatal);
  assert.ok(ops.log.at(-1).includes("暴击"));
  gain(pilot,70);
  assert.equal(morale(pilot),150);
  const shielded={...pilot,i:2};
  assert.equal(damage(shielded,foe.w[0],foe),Math.round(forecast.normal*.8));

  // A manual prompt is a resumable state after enemy movement but before
  // either pilot spends EN. Loading it must not replay the movement.
  start();
  tactics.manual=true;
  pilot=units[0]; foe=units.at(-1);
  Object.assign(foe,{x:3,y:5});
  ops.aided=true;
  tactics.seed=1;
  const pendingPrompt=responsePrompt(foe,pilot,foe.w[0],units.indexOf(foe));
  const savedPrompt=readSlot(0).data;
  assert.ok(savedPrompt.tactics.incoming);
  const invalid=clone(savedPrompt);
  invalid.tactics.incoming.victim=invalid.enemyFrom;
  assert.ok(!validBattle(invalid));
  const resumed=restore(savedPrompt);
  assert.equal(await pendingPrompt,null);
  await new Promise(r=>setImmediate(r));
  assert.ok($("reaction").open);
  const selected=$("counters").children;
  assert.equal(selected[2].disabled,true);
  assert.equal(selected[0].disabled,false);
  selected[0].onclick();
  await resumed;
  assert.equal(round,2);
  assert.equal(units[0].en,units[0].enMax);
  assert.equal(ops.log.filter(t=>t.includes("光束剑")).length,1);
  for(const action of ["defend","hold","evade"]){
    start();
    foe=units[4];pilot=units[0];
    Object.assign(foe,{x:3,y:5});
    tactics.seed=1000;
    const f=predict(foe,pilot,foe.w[0],action);
    await fight(foe,pilot,foe.w[0],action);
    assert.equal(pilot.hp,pilot.max-(action==="evade"?0:f.normal));
    assert.equal(foe.hp,foe.max);
    assert.equal(pilot.en,pilot.enMax);
  }

  start();
  pilot=units[0];foe=units[4];
  Object.assign(foe,{x:3,y:5});
  pilot.will=110;
  choices[1][1]();choices[2][1]();pick(foe);
  assert.equal(mode,"confirm");
  const old=snapshot();
  old.version=3;
  delete old.tactics;
  for(const u of old.units) for(const k of ["will","frozen","chained","guarded"])delete u[k];
  assert.ok(validBattle(old));
  restore(old);
  assert.equal(weapon.n,"烈焰斩");
  assert.equal(morale(active),110);
  cycle();
  const locked=snapshot();
  locked.units[0].will=100;
  assert.ok(!validBattle(locked));

  for(const k of Object.keys(recruits))if(k!=="ally")enroll(home,k,6);
  launch(0);
  const unit=k=>team(false).find(v=>trait(v)===k);
  assert.equal(new Set(team(false).map(trait)).size,12);
  const waterTile=[...terrain.entries()].flatMap(([y,row])=>[...row].map((t,x)=>({x,y,t}))).find(p=>water(p.t));
  const sub=unit("tide"),fly=unit("meteor");
  Object.assign(sub,pos(waterTile));
  select(sub);
  assert.ok(validBattle(snapshot()));
  const grounded={...sub,skin:"flash"};
  const dummy={...foe.w[0],p:500};
  assert.equal(damage(sub,dummy,foe),400);
  assert.equal(damage(grounded,dummy,foe),500);
  const dry={...units[4],x:2,y:5};
  assert.equal(damage(dry,dummy,sub),Math.round(damage(dry,dummy,grounded)*1.2));
  assert.ok(traversable(fly,"w")&&traversable(fly,"~")&&!traversable(grounded,"w"));
  const badWater=snapshot();
  [badWater.units[0].x,badWater.units[0].y]=[sub.x,sub.y];
  badWater.units[badWater.player.selected].hp=0;
  badWater.player.selected=0;
  assert.ok(!validBattle(badWater));
  cycle();

  // Give each ability a clear test lane, away from any other aura.
  start();
  terrain=Array(10).fill("................");
  pilot=unit("falcon");foe=units[4];
  Object.assign(pilot,{x:8,y:5});
  Object.assign(foe,{x:9,y:5,max:8000,hp:8000});
  const wing=unit("wing"),tank=unit("guard"),knight=unit("knight");
  const plain=odds(pilot,foe,pilot.w[1]).hit;
  Object.assign(wing,{x:8,y:3});
  assert.equal(odds(pilot,foe,pilot.w[1]).hit,Math.min(100,plain+10));
  Object.assign(tank,{x:8,y:6});
  assert.equal(damage(pilot,dummy,foe),400);
  Object.assign(knight,{x:7,y:5});
  pilot.hp=60;
  tactics.seed=1;
  await strike(foe,pilot,dummy);
  assert.equal(pilot.hp,60);
  assert.equal(knight.hp,knight.max-400);
  assert.ok(!protection(pilot,400));
  Object.assign(unit("dawn"),{x:8,y:4});
  roundTraits();
  assert.equal(pilot.hp,60+Math.ceil(pilot.max*.1));
  assert.equal(protection(pilot,1000),knight);
  const snow=unit("snow");
  tactics.seed=2;
  await strike(snow,foe,snow.w[0]);
  assert.equal(movement(foe),0);
  roundTraits();
  assert.equal(movement(foe),foe.m);
  const thunder=unit("thunder");
  Object.assign(thunder,{x:9,y:4,will:110});
  tactics.seed=1;
  await fight(thunder,foe,thunder.w[2]);
  assert.equal(thunder.hp,thunder.max);
  assert.ok(ops.log.at(-1).includes("麻痹"));
  const echo=unit("echo");
  tactics.seed=10;
  await strike(foe,echo,dummy);
  assert.equal(echo.hp,echo.max);
  assert.ok(ops.log.at(-1).includes("分身"));
  start();foe=units[4];
  const flash=unit("flash");
  select(flash);
  foe.hp=1;tactics.seed=1;
  assert.equal(await fight(flash,foe,flash.w[0]),true);
  finish(true);
  assert.ok(active===flash&&!flash.used&&flash.chained);
  units[3].hp=1;tactics.seed=1;
  assert.equal(await fight(flash,units[3],flash.w[0]),false);
  home=newTeam();
  launch(0);
  console.log("12 项机体能力、气力、命中暴击、手动应对、旧版必杀预测迁移通过");

  // AI scenarios use an open lane with two equally exposed pilots.
  // Focus breaks the tie, but a guaranteed kill and base capture take priority.
  home=newTeam();
  launch(0);
  terrain=Array(10).fill("................");
  const hunter=units[4];
  for(const u of units)if(u.bad&&u!==hunter)u.hp=0;
  Object.assign(hunter,{x:8,y:5,m:0});
  Object.assign(units[0],{x:8,y:4});
  Object.assign(units[1],{x:8,y:6});
  Object.assign(units[2],{x:2,y:6});
  tactics.focus=0;
  assert.equal(planEnemy(hunter).v,units[0]);
  tactics.focus=1;
  assert.equal(planEnemy(hunter).v,units[1]);
  units[0].hp=100;
  assert.equal(planEnemy(hunter).v,units[0]);
  units[0].hp=units[0].max;
  hunter.hp=10;hunter.m=3;
  const retreat=planEnemy(hunter);
  assert.ok(!retreat.v && dist(retreat.p,units[0])>1);
  Object.assign(hunter,{x:2,y:5,hp:hunter.max});
  assert.equal(dist(planEnemy(hunter).p,base),0);
  hunter.frozen=1;
  assert.equal(dist(planEnemy(hunter).p,hunter),0);
  console.log("AI 集火、补刀、撤退、占领和冰冻限制通过");
  start();
  // Each row records turn, pilot, destination, target, weapon, spirits and optional command.
  async function play(route) {
    for (const [r, j, x, y, v, w, skills, action] of route) {
      assert.equal(active.i, j);
      assert.equal(round, r);
      assert.ok(!busy && !done);
      for(const skill of skills)assert.ok(cast(skill));
      cycle();
      choices[0][1]();
      cycle();
      assert.ok(range.has(key({ x, y })));
      pick({ x, y });
      cycle();
      if (action) {
        const item = choices.find(([name]) => name.includes(action === "talk" ? "劝降" : "断能"));
        assert.ok(item, action);
        item[1]();
      } else if (v != null) {
        choices[0][1]();
        cycle();
        choices[w][1]();
        cycle();
        pick(units[v]);
        assert.equal(mode, "confirm");
        cycle();
        await choices[0][1]();
      } else choices[1][1]();
      if (busy) await new Promise((resolve) => setImmediate(resolve));
    }
    assert.ok(done && victorious,stage.name);
  }
  let preDeep;
  assert.equal(chapters.length,26);
  assert.equal(plans.length, chapters.length);
  for (let i = 0; i < chapters.length; i++) {
    launch(i);
    const before = clone(home);
    assert.equal(new Set(units.filter(u=>u.hp).map(key)).size, units.filter(u=>u.hp).length);
    assert.ok(units.every((u) => land(u.x, u.y)));
    assert.equal(tile(base.x, base.y), "h");
    assert.ok(terrain.every((row) => row.length === 16));
    assert.ok(!check());
    if (at(base)) at(base).hp = 0;
    Object.assign(team(true)[0], base);
    assert.ok(check());
    assert.ok(!records[i]);
    start();
    for (const u of team(false)) u.hp = 0;
    assert.ok(check());
    assert.ok(!records[i]);
    start();
    if (stage.hold) {
      round = stage.hold - 1;
      assert.ok(!check(true));
      round++;
      assert.ok(!check());
      assert.ok(check(true));
      assert.equal(records[i], round);
    }
    if (stage.target) {
      for (const u of team(true)) u.hp = 0;
      assert.ok(!check());
    }
    delete records[i];
    home = before;
    start();
    if (i === 19) preDeep = clone(home);
    await play(plans[i]);
    if (i === 19) {
      assert.equal(ops.retreated,1);
      assert.equal(round,8);
      assert.ok(!home.story.abyss);
    }
    assert.ok(done);
    assert.equal(records[i], round);
    assert.ok(home.cash >= before.cash + 1000 + i * 100);
    assert.ok(home.pilots.every((p, j) => p.xp >= (before.pilots[j]?.xp||0) + 25));
    const settled = clone(home);
    assert.ok(check());
    assert.deepEqual(home, settled);
    assert.equal(readSlot(0).data, undefined);
    assert.equal(readSlot(1).data.level, i);
    assert.equal(readSlot(2).data.level, 0);
    console.log(stage.name, round);
  }
  assert.match(ending(home),/普通结局/);
  home = preDeep;
  launch(19);
  await play(secrets.towers);
  assert.equal(ops.cut,3);
  assert.equal(ops.retreated,0);
  assert.ok(!hasPilot(home,"tide"));
  assert.equal(units.find(u=>u.core).armor,0);
  console.log("双塔断能通关通过");

  // Recruitment is optional. Missed prerequisites and late approaches must fail.
  home = newTeam();
  launch(3);
  let candidate=contactUnit();
  candidate.hp=Math.ceil(candidate.max*.4);
  assert.ok(!eligible(candidate));
  candidate.hp--;
  assert.ok(eligible(candidate));
  candidate.hp=1;
  ops.spare=true;
  assert.equal(damage(candidate,active.w[0],active),0);
  ops.spare=false;
  tactics.seed=1;
  await fight(active,candidate,active.w[0]);
  assert.ok(crew.story.lost_snow);
  assert.ok(!home.story?.lost_snow);
  start();
  assert.ok(contactUnit());
  for(const i of [5,9,10,18]){
    launch(i);
    assert.ok(!eligible(contactUnit()));
    if(i===10){
      for(const v of units.filter(u=>u.guard)) v.hp=0;
      round=5;
      assert.ok(eligible(contactUnit()));
      round=6;
      assert.ok(!eligible(contactUnit()));
    }
  }
  for(const i of [13,21,15,22]){
    launch(i);
    if(stage.escort)ops.train=0;
    else round=stage.deadline;
    assert.ok(check(true)&&!victorious);
  }
  home = newTeam();
  records = {};
  assert.equal(secrets.allies.length,26);
  for (const [i,route] of secrets.allies.entries()) {
    launch(i);
    if (contactUnit()) {
      openIntel();
      $("holdFire").onclick();
      $("backIntel").onclick();
      assert.ok(ops.spare);
    }
    if (i===14) {
      assert.equal(team(false).length,6);
      assert.equal(units.filter(u=>u.bad).length,18);
    }
    if (i===25) assert.equal(units.filter(u=>!u.bad && u.spawn===2).length,5);
    await play(route);
    if(i===5)assert.match(ending(home),/同盟结局/);
    if(i===7)assert.ok(home.story.link&&!hasPilot(home,"echo"));
    if(i===14)assert.ok(home.story.ally && ops.support);
    if(i===19)assert.ok(!ops.cut && home.story.abyss && hasPilot(home,"tide"));
  }
  assert.equal(ops.phase,2);
  assert.match(ending(home),/真结局/);
  console.log("全员招募、隐藏奖励、三阶段决战及三种结局条件通过");
  checkpoint = originalCheckpoint;
  assert.equal(resumes.size, 2);
  for (const [label,{mid,next}] of resumes) {
    assert.ok(next,label);
    await restore(mid);
    const live = snapshot();
    assert.deepEqual({...live,time:0}, {...next,time:0},label);
    console.log(label + "中途恢复后与连续战斗结果一致");
  }
})();
`,
  {
    document,
    localStorage,
    setTimeout: (f) => f(),
    setImmediate,
    assert,
    console,
    plans: require("./routes.json"),
    secrets: require("./secrets.json"),
  },
);

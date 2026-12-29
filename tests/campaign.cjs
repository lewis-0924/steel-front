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
(async () => {
  mute = true;
  // Ignore colors so a recolor alone cannot pass as a new chassis.
  const forms = new Set(), seen = new Set();
  const terrains = new Set(chapters.flatMap(c => [...c.map.join("")]));
  assert.deepEqual(terrains, new Set(Object.keys(names)));
  for (const {u} of arsenal) {
    if (seen.has(u.i)) continue;
    seen.add(u.i);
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
  assert.equal(forms.size, 8);
  console.log("9 种地形和 8 款机体造型通过");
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
  assert.equal(weapons.size, 19);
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
  console.log("19 种武器演出与音效、反击、必闪和击破通过");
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
  const originalCheckpoint = checkpoint;
  checkpoint = (...args) => {
    originalCheckpoint(...args);
    const slot = readSlot(0);
    assert.ok(slot.data, slot.error);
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
  const beforeShot = snapshot();
  const shoot = async () => {
    const foe = units[4];
    assert.equal(damage(foe, active.w[2], active), 1651);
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
  const legacy = snapshot();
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

  assert.equal(plans.length, chapters.length);
  for (let i = 0; i < chapters.length; i++) {
    launch(i);
    const before = clone(home);
    assert.equal(new Set(units.map(key)).size, units.length);
    assert.ok(units.every((u) => land(u.x, u.y)));
    assert.equal(tile(base.x, base.y), "h");
    assert.ok(terrain.every((row) => row.length === 16));
    assert.ok(!check());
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
    for (const [r, j, x, y, v, w] of plans[i]) {
      assert.equal(active.i, j);
      assert.equal(round, r);
      assert.ok(!busy && !done);
      cycle();
      choices[0][1]();
      cycle();
      assert.ok(range.has(key({ x, y })));
      pick({ x, y });
      cycle();
      if (v != null) {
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
    assert.ok(done);
    assert.equal(records[i], round);
    assert.ok(home.cash >= before.cash + 1000 + i * 100);
    assert.ok(home.pilots.every((p, j) => p.xp >= before.pilots[j].xp + 25));
    const settled = clone(home);
    assert.ok(check());
    assert.deepEqual(home, settled);
    assert.equal(readSlot(0).data, undefined);
    assert.equal(readSlot(1).data.level, i);
    assert.equal(readSlot(2).data.level, 0);
    console.log(stage.name, round);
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
  },
);

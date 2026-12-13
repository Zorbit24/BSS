'use strict';

const db = require('./db');
const cfg = require('./config');

const STAR_PREFIXES = [
  'Alpha', 'Vega', 'Cygnus', 'Orion', 'Lyra', 'Draco', 'Nova', 'Sirius',
  'Altair', 'Rigel', 'Polaris', 'Antares', 'Hydra', 'Centauri', 'Kepler',
  'Solari', 'Kronos', 'Helios', 'Aether', 'Vortex', 'Cetus', 'Aquila'
];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function safeParse(str, fallback) {
  if (!str) return fallback;
  try { return JSON.parse(str); } catch { return fallback; }
}

function getNextFreeCoord() {
  const rows = db.prepare('SELECT coord_x, coord_y FROM systems').all();
  const used = new Set(rows.map(r => `${r.coord_x}:${r.coord_y}`));
  // Spiral/sequential grid 1..99 x 1..20
  for (let x = 1; x <= 99; x++) {
    for (let y = 1; y <= 15; y++) {
      if (!used.has(`${x}:${y}`)) return { x, y };
    }
  }
  return { x: Math.floor(Math.random() * 900) + 100, y: Math.floor(Math.random() * 15) + 1 };
}

function createSystemForUser(userId, username, isNpc = false, npcTier = 1) {
  const { x, y } = getNextFreeCoord();
  const prefix = STAR_PREFIXES[(x * 7 + y * 3 + userId) % STAR_PREFIXES.length];
  const sysName = isNpc ? `Sektor Perompak ${prefix}-${x}${y}` : `Sistem ${prefix}-${x}${y}`;

  const sysRes = db.prepare(
    'INSERT INTO systems (name, coord_x, coord_y, owner_id, is_npc) VALUES (?, ?, ?, ?, ?)'
  ).run(sysName, x, y, userId, isNpc ? 1 : 0);
  const systemId = Number(sysRes.lastInsertRowid);

  const now = Date.now();
  // 7 planet per sistem: slot 1 Terran (Homeworld), slot 2-7 variasi tipe planet untuk dikolonisasi
  const poolTypes = ['metallic', 'crystal', 'oceanic', 'volcanic', 'arid', 'ice'];
  // Shuffle deterministik ringan berdasarkan systemId
  const ordered = [];
  for (let i = 0; i < 6; i++) {
    ordered.push(poolTypes[(i + systemId) % poolTypes.length]);
  }

  for (let slot = 1; slot <= 7; slot++) {
    const pType = slot === 1 ? 'terran' : ordered[slot - 2];
    const isHome = slot === 1 ? 1 : 0;
    const planetName = isHome
      ? (isNpc ? `Markas ${username}` : `${prefix} Prime`)
      : `${prefix} ${ROMAN[slot - 1]}`;

    let ownerId = null;
    let metal = 0, crystal = 0, deut = 0;
    let buildings = {};
    let defenses = {};
    let ships = {};

    if (isHome) {
      ownerId = userId;
      if (!isNpc) {
        metal = 1000;
        crystal = 700;
        deut = 350;
        buildings = {
          command_center: 1,
          metal_mine: 1,
          crystal_mine: 1,
          deut_refinery: 1,
          fusion_reactor: 2,
          metal_vault: 0,
          crystal_vault: 0,
          deut_tank: 0,
          shipyard: 1,
          research_lab: 1,
          defense_grid: 1,
          shield_bunker: 0,
        };
        defenses = { laser_battery: 2 };
        ships = { recon_probe: 3, fighter_mk1: 6 };
      } else {
        // NPC Homeworld skala sesuai tier
        const t = npcTier;
        metal = 1200 * t * t;
        crystal = 850 * t * t;
        deut = 450 * t * t;
        buildings = {
          command_center: t,
          metal_mine: t + 1,
          crystal_mine: t + 1,
          deut_refinery: t,
          fusion_reactor: t + 2,
          metal_vault: t,
          crystal_vault: t,
          deut_tank: t,
          shipyard: Math.min(15, t + 1),
          research_lab: t,
          defense_grid: t,
          shield_bunker: 0,
        };
        defenses = buildNpcDefenses(t);
        ships = buildNpcShips(t);
      }
    } else if (isNpc && slot <= Math.min(4, npcTier)) {
      // NPC tier tinggi punya beberapa planet koloni dalam sistemnya
      ownerId = userId;
      const t = Math.max(1, npcTier - 1);
      metal = 700 * t * t;
      crystal = 500 * t * t;
      deut = 250 * t * t;
      buildings = {
        command_center: t,
        metal_mine: t,
        crystal_mine: t,
        deut_refinery: Math.max(1, t - 1),
        fusion_reactor: t + 1,
        metal_vault: t,
        crystal_vault: t,
        deut_tank: t,
        shipyard: t,
        research_lab: 0,
        defense_grid: t,
        shield_bunker: 0,
      };
      defenses = buildNpcDefenses(t);
      ships = buildNpcShips(Math.max(1, t - 1));
    }

    db.prepare(`
      INSERT INTO planets (
        system_id, slot, name, planet_type, owner_id, is_homeworld,
        metal, crystal, deut, last_tick,
        buildings_json, defenses_json, ships_json,
        build_queue_json, ship_queue_json, defense_queue_json, shield_until
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', '[]', 0)
    `).run(
      systemId, slot, planetName, pType, ownerId, isHome,
      metal, crystal, deut, now,
      JSON.stringify(buildings), JSON.stringify(defenses), JSON.stringify(ships)
    );
  }

  return systemId;
}

function buildNpcDefenses(tier) {
  if (tier === 1) return { laser_battery: 3 };
  if (tier === 2) return { laser_battery: 10, ion_cannon: 3 };
  if (tier === 3) return { laser_battery: 25, ion_cannon: 10, plasma_turret: 3 };
  if (tier === 4) return { laser_battery: 50, ion_cannon: 25, plasma_turret: 10, orbital_railgun: 2 };
  if (tier === 5) return { laser_battery: 100, ion_cannon: 50, plasma_turret: 25, orbital_railgun: 8, shield_dome: 2 };
  return { laser_battery: 250, ion_cannon: 120, plasma_turret: 60, orbital_railgun: 20, shield_dome: 5 };
}

function buildNpcShips(tier) {
  if (tier === 1) return { fighter_mk1: 4 };
  if (tier === 2) return { fighter_mk1: 12, interceptor: 6, corvette: 2 };
  if (tier === 3) return { fighter_mk1: 30, heavy_fighter: 15, corvette: 8, frigate: 4 };
  if (tier === 4) return { interceptor: 50, bomber: 15, gunship: 18, destroyer: 8, ion_cruiser: 4 };
  if (tier === 5) return { heavy_fighter: 90, destroyer: 25, heavy_cruiser: 14, battlecruiser: 6, battleship: 2 };
  return { bomber: 80, heavy_cruiser: 40, battlecruiser: 18, battleship: 10, dreadnought: 4, titan: 1 };
}

function seedNpcGalaxy() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users WHERE is_npc = 1').get().c;
  if (count > 0) return;

  const npcs = [
    { name: 'Perompak-T1-Korsair', tier: 1, xp: 150 },
    { name: 'Perompak-T1-Scavenger', tier: 1, xp: 200 },
    { name: 'Sindikat-T2-Valkyr', tier: 2, xp: 800 },
    { name: 'Kartel-T3-Nebula', tier: 3, xp: 3200 },
    { name: 'Armada-T4-Obsidian', tier: 4, xp: 10000 },
    { name: 'Dominion-T5-Helios', tier: 5, xp: 28000 },
    { name: 'Benteng-T6-Leviathan', tier: 6, xp: 85000 },
  ];

  const now = Date.now();
  for (const npc of npcs) {
    const resTech = {
      weapons: Math.max(0, npc.tier - 1),
      shields: Math.max(0, npc.tier - 1),
      hull_armor: Math.max(0, npc.tier - 1),
      espionage: Math.max(0, npc.tier - 1),
      energy_tech: npc.tier,
    };
    const res = db.prepare(`
      INSERT INTO users (username, password_hash, xp, research_json, is_npc, created_at, last_seen)
      VALUES (?, 'NPC_LOCKED', ?, ?, 1, ?, ?)
    `).run(npc.name, npc.xp, JSON.stringify(resTech), now, now);
    createSystemForUser(Number(res.lastInsertRowid), npc.name, true, npc.tier);
  }
}

function addUserXp(userId, amount) {
  const gain = Math.max(1, Math.floor(amount));
  db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(gain, userId);
}

function getPlanetStats(planet, user) {
  const buildings = safeParse(planet.buildings_json, {});
  const research = safeParse(user ? user.research_json : '{}', {});
  const cmdInfo = cfg.computeLevelFromXp(user ? user.xp : 0);
  const pType = cfg.PLANET_TYPES.find(p => p.id === planet.planet_type) || cfg.PLANET_TYPES[0];

  const energyProd = cfg.getEnergyProduction(buildings.fusion_reactor || 0, planet.planet_type, research.energy_tech || 0);
  const energyUse = cfg.getEnergyConsumption(buildings);
  const efficiency = energyUse <= 0 ? 1 : (energyProd >= energyUse ? 1 : Math.max(0.25, energyProd / energyUse));

  const metalPerHour = cfg.getMineProductionPerHour('metal_mine', buildings.metal_mine || 0, pType.metalMod, efficiency, cmdInfo.level, research.colonization || 0);
  const crystalPerHour = cfg.getMineProductionPerHour('crystal_mine', buildings.crystal_mine || 0, pType.crystalMod, efficiency, cmdInfo.level, research.colonization || 0);
  const deutPerHour = cfg.getMineProductionPerHour('deut_refinery', buildings.deut_refinery || 0, pType.deutMod, efficiency, cmdInfo.level, research.colonization || 0);

  const capMetal = cfg.getStorageCapacity(buildings.metal_vault || 0);
  const capCrystal = cfg.getStorageCapacity(buildings.crystal_vault || 0);
  const capDeut = cfg.getStorageCapacity(buildings.deut_tank || 0);
  const bunkerPct = cfg.getBunkerProtectionPct(buildings.shield_bunker || 0);

  return {
    buildings,
    research,
    cmdInfo,
    pType,
    energyProd,
    energyUse,
    efficiency,
    metalPerHour,
    crystalPerHour,
    deutPerHour,
    capMetal,
    capCrystal,
    capDeut,
    bunkerPct,
  };
}

function tickUserResearch(userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user || !user.active_research_json) return user;

  const active = safeParse(user.active_research_json, null);
  if (!active) return user;

  const now = Date.now();
  if (now >= active.finishAt) {
    const research = safeParse(user.research_json, {});
    const newLv = (research[active.researchId] || 0) + 1;
    research[active.researchId] = newLv;
    const xpGain = Math.max(25, Math.floor((active.costTotal || 200) * 0.12));
    db.prepare('UPDATE users SET research_json = ?, active_research_json = NULL, xp = xp + ? WHERE id = ?')
      .run(JSON.stringify(research), xpGain, userId);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  }
  return user;
}

function tickPlanet(planetId) {
  const planet = db.prepare('SELECT * FROM planets WHERE id = ?').get(planetId);
  if (!planet || !planet.owner_id) return planet;

  const user = tickUserResearch(planet.owner_id);
  const now = Date.now();
  let changed = false;

  // 1. Update resource generation since last_tick
  const elapsedSec = Math.max(0, (now - planet.last_tick) / 1000);
  let metal = planet.metal;
  let crystal = planet.crystal;
  let deut = planet.deut;

  const stats = getPlanetStats(planet, user);
  if (elapsedSec > 0.2) {
    const addM = (stats.metalPerHour / 3600) * elapsedSec;
    const addC = (stats.crystalPerHour / 3600) * elapsedSec;
    const addD = (stats.deutPerHour / 3600) * elapsedSec;

    if (metal < stats.capMetal) metal = Math.min(stats.capMetal, metal + addM);
    if (crystal < stats.capCrystal) crystal = Math.min(stats.capCrystal, crystal + addC);
    if (deut < stats.capDeut) deut = Math.min(stats.capDeut, deut + addD);
    changed = true;
  }

  // 2. Building queue completion
  let buildings = stats.buildings;
  let buildQueue = safeParse(planet.build_queue_json, null);
  if (buildQueue && now >= buildQueue.finishAt) {
    buildings[buildQueue.buildingId] = (buildings[buildQueue.buildingId] || 0) + 1;
    const xpGain = Math.max(15, Math.floor((buildQueue.costTotal || 120) * 0.10));
    addUserXp(user.id, xpGain);
    buildQueue = null;
    changed = true;
  }

  // 3. Ship queue continuous unit completion (tanpa batas jumlah)
  let ships = safeParse(planet.ships_json, {});
  let shipQueue = safeParse(planet.ship_queue_json, []);
  if (shipQueue.length > 0) {
    const res = processUnitQueue(shipQueue, ships, now, user.id, cfg.SHIPS);
    if (res.changed) {
      shipQueue = res.queue;
      ships = res.units;
      changed = true;
    }
  }

  // 4. Defense queue continuous unit completion
  let defenses = safeParse(planet.defenses_json, {});
  let defQueue = safeParse(planet.defense_queue_json, []);
  if (defQueue.length > 0) {
    const res = processUnitQueue(defQueue, defenses, now, user.id, cfg.DEFENSES);
    if (res.changed) {
      defQueue = res.queue;
      defenses = res.units;
      changed = true;
    }
  }

  if (changed) {
    db.prepare(`
      UPDATE planets
      SET metal = ?, crystal = ?, deut = ?, last_tick = ?,
          buildings_json = ?, ships_json = ?, defenses_json = ?,
          build_queue_json = ?, ship_queue_json = ?, defense_queue_json = ?
      WHERE id = ?
    `).run(
      metal, crystal, deut, now,
      JSON.stringify(buildings), JSON.stringify(ships), JSON.stringify(defenses),
      buildQueue ? JSON.stringify(buildQueue) : null,
      JSON.stringify(shipQueue), JSON.stringify(defQueue),
      planet.id
    );
    return db.prepare('SELECT * FROM planets WHERE id = ?').get(planet.id);
  }
  return planet;
}

function processUnitQueue(queue, unitsMap, now, userId, catalog) {
  let changed = false;
  let totalXp = 0;

  while (queue.length > 0) {
    const item = queue[0];
    const secMs = Math.max(1000, item.secPerUnit * 1000);
    if (now < item.startedAt + secMs) break;

    const elapsedMs = now - item.startedAt;
    const completed = Math.min(item.remaining, Math.floor(elapsedMs / secMs));
    if (completed <= 0) break;

    unitsMap[item.unitId] = (unitsMap[item.unitId] || 0) + completed;
    item.remaining -= completed;
    const uDef = catalog[item.unitId];
    if (uDef) {
      const unitCost = (uDef.cost.metal || 0) + (uDef.cost.crystal || 0) + (uDef.cost.deut || 0);
      totalXp += Math.max(2, Math.floor(unitCost * 0.04)) * completed;
    }
    changed = true;

    if (item.remaining <= 0) {
      const finishedAt = item.startedAt + completed * secMs;
      queue.shift();
      if (queue.length > 0) {
        queue[0].startedAt = finishedAt;
      }
    } else {
      item.startedAt += completed * secMs;
      break;
    }
  }

  if (totalXp > 0) {
    addUserXp(userId, totalXp);
  }

  return { changed, queue, units: unitsMap };
}

function tickAllUserPlanets(userId) {
  tickUserResearch(userId);
  const planets = db.prepare('SELECT id FROM planets WHERE owner_id = ?').all(userId);
  for (const p of planets) {
    tickPlanet(p.id);
  }
}

// ============================================================
// SISTEM PERTEMPURAN ASTRO EMPIRES / ORBITARION (STAT 5-900)
// ============================================================

function createCombatGroups(unitCounts, catalog, techBonus, cmdBonus, extraGridBonus = 1) {
  const groups = [];
  for (const [id, count] of Object.entries(unitCounts)) {
    const qty = Math.floor(Number(count) || 0);
    if (qty <= 0) continue;
    const def = catalog[id];
    if (!def) continue;

    const hull = Math.round(def.hull * (techBonus.hull ?? 1) * cmdBonus * extraGridBonus);
    const shield = Math.round(def.shield * (techBonus.shields ?? techBonus.shield ?? 1) * cmdBonus * extraGridBonus);
    const damage = Math.round(def.damage * (techBonus.weapons ?? 1) * cmdBonus * extraGridBonus);

    groups.push({
      id,
      name: def.name,
      isDefense: catalog === cfg.DEFENSES,
      initial: qty,
      alive: qty,
      hullPerUnit: Math.max(1, hull),
      shieldPerUnit: Math.max(0, shield),
      damagePerUnit: Math.max(1, damage),
      costValue: (def.cost.metal || 0) + (def.cost.crystal || 0) + (def.cost.deut || 0),
    });
  }
  return groups;
}

function applyIncomingFire(targetGroups, totalDamage) {
  const active = targetGroups.filter(g => g.alive > 0);
  if (active.length === 0 || totalDamage <= 0) return { absorbedByShield: 0, hullDamage: 0, lostUnits: 0 };

  // Distribusi tembakan seimbang berdasarkan bobot daya tahan tiap grup
  let totalWeight = 0;
  for (const g of active) {
    g._weight = g.alive * (g.hullPerUnit + g.shieldPerUnit * 0.8 + 10);
    totalWeight += g._weight;
  }

  let absorbedByShield = 0;
  let hullDamage = 0;
  let lostUnits = 0;

  for (const g of active) {
    const share = totalDamage * (g._weight / totalWeight);
    const groupShield = g.alive * g.shieldPerUnit;
    const shieldHit = Math.min(groupShield, share);
    absorbedByShield += shieldHit;

    const bleed = Math.max(0, share - shieldHit);
    hullDamage += bleed;

    if (bleed > 0) {
      const destroyed = Math.min(g.alive, Math.floor(bleed / g.hullPerUnit));
      // Peluang hancur parsial untuk sisa kerusakan
      const rem = bleed - destroyed * g.hullPerUnit;
      const extraKill = (destroyed < g.alive && rem > g.hullPerUnit * 0.55) ? 1 : 0;
      const totalKill = Math.min(g.alive, destroyed + extraKill);
      g.alive -= totalKill;
      lostUnits += totalKill;
    }
  }

  return {
    absorbedByShield: Math.round(absorbedByShield),
    hullDamage: Math.round(hullDamage),
    lostUnits,
  };
}

function resolveCombat(attackerUser, attackerShips, defenderUser, defenderPlanet) {
  const atkRes = safeParse(attackerUser.research_json, {});
  const defRes = safeParse(defenderUser ? defenderUser.research_json : '{}', {});

  const atkCmd = cfg.computeLevelFromXp(attackerUser.xp).level;
  const defCmd = cfg.computeLevelFromXp(defenderUser ? defenderUser.xp : 0).level;

  const atkTech = {
    weapons: 1 + (atkRes.weapons || 0) * 0.05,
    shields: 1 + (atkRes.shields || 0) * 0.05,
    hull: 1 + (atkRes.hull_armor || 0) * 0.05,
  };
  const defTech = {
    weapons: 1 + (defRes.weapons || 0) * 0.05,
    shields: 1 + (defRes.shields || 0) * 0.05,
    hull: 1 + (defRes.hull_armor || 0) * 0.05,
  };

  const atkCmdBonus = 1 + atkCmd * 0.005;
  const defCmdBonus = 1 + defCmd * 0.005;

  const defBuildings = safeParse(defenderPlanet.buildings_json, {});
  const defGridBonus = 1 + (defBuildings.defense_grid || 0) * 0.04;

  const atkGroups = createCombatGroups(attackerShips, cfg.SHIPS, atkTech, atkCmdBonus, 1);
  const defShipGroups = createCombatGroups(safeParse(defenderPlanet.ships_json, {}), cfg.SHIPS, defTech, defCmdBonus, 1);
  const defTurretGroups = createCombatGroups(safeParse(defenderPlanet.defenses_json, {}), cfg.DEFENSES, defTech, defCmdBonus, defGridBonus);
  const defGroups = [...defShipGroups, ...defTurretGroups];

  const rounds = [];
  const MAX_ROUNDS = 6;

  for (let r = 1; r <= MAX_ROUNDS; r++) {
    const atkAlive = atkGroups.some(g => g.alive > 0);
    const defAlive = defGroups.some(g => g.alive > 0);
    if (!atkAlive || !defAlive) break;

    const atkVar = 0.92 + Math.random() * 0.16;
    const defVar = 0.92 + Math.random() * 0.16;

    const atkFire = Math.round(atkGroups.reduce((s, g) => s + g.alive * g.damagePerUnit, 0) * atkVar);
    const defFire = Math.round(defGroups.reduce((s, g) => s + g.alive * g.damagePerUnit, 0) * defVar);

    // Tembakan simultan antar ronde
    const hitOnDef = applyIncomingFire(defGroups, atkFire);
    const hitOnAtk = applyIncomingFire(atkGroups, defFire);

    rounds.push({
      round: r,
      atkFire,
      defFire,
      defShieldAbsorbed: hitOnDef.absorbedByShield,
      defLost: hitOnDef.lostUnits,
      atkShieldAbsorbed: hitOnAtk.absorbedByShield,
      atkLost: hitOnAtk.lostUnits,
    });
  }

  const atkSurvivingCount = atkGroups.reduce((s, g) => s + g.alive, 0);
  const defSurvivingCount = defGroups.reduce((s, g) => s + g.alive, 0);

  let outcome = 'draw';
  if (atkSurvivingCount > 0 && defSurvivingCount === 0) outcome = 'attacker_win';
  else if (atkSurvivingCount === 0 && defSurvivingCount > 0) outcome = 'defender_win';
  else if (atkSurvivingCount === 0 && defSurvivingCount === 0) outcome = 'draw';

  // Konversi hasil hidup kembali ke peta unit
  const survivingAtkShips = {};
  let atkLostValue = 0;
  for (const g of atkGroups) {
    if (g.alive > 0) survivingAtkShips[g.id] = g.alive;
    atkLostValue += (g.initial - g.alive) * g.costValue;
  }

  const survivingDefShips = {};
  const survivingDefTurrets = {};
  let defLostValue = 0;
  for (const g of defGroups) {
    if (g.isDefense) {
      // 35% turret rusak bisa diperbaiki otomatis setelah pertempuran (khas COC/OGame agar tidak terlalu kejam)
      const lost = g.initial - g.alive;
      const repaired = Math.floor(lost * 0.35);
      const finalAlive = g.alive + repaired;
      if (finalAlive > 0) survivingDefTurrets[g.id] = finalAlive;
      g.repaired = repaired;
      defLostValue += lost * g.costValue;
    } else {
      if (g.alive > 0) survivingDefShips[g.id] = g.alive;
      defLostValue += (g.initial - g.alive) * g.costValue;
    }
  }

  // Hitung rampasan (loot) bergaya COC jika penyerang menang
  const loot = { metal: 0, crystal: 0, deut: 0 };
  if (outcome === 'attacker_win') {
    const cargoBonus = 1 + (atkRes.cargo_tech || 0) * 0.10;
    let totalCargo = 0;
    for (const [id, qty] of Object.entries(survivingAtkShips)) {
      totalCargo += (cfg.SHIPS[id]?.cargo || 0) * qty * cargoBonus;
    }
    totalCargo = Math.floor(totalCargo);

    const bunkerPct = cfg.getBunkerProtectionPct(defBuildings.shield_bunker || 0);
    const raidableRatio = (1 - bunkerPct) * 0.50;
    const availM = Math.floor(defenderPlanet.metal * raidableRatio);
    const availC = Math.floor(defenderPlanet.crystal * raidableRatio);
    const availD = Math.floor(defenderPlanet.deut * raidableRatio);
    const totalAvail = availM + availC + availD;

    if (totalAvail > 0 && totalCargo > 0) {
      if (totalCargo >= totalAvail) {
        loot.metal = availM;
        loot.crystal = availC;
        loot.deut = availD;
      } else {
        const ratio = totalCargo / totalAvail;
        loot.metal = Math.floor(availM * ratio);
        loot.crystal = Math.floor(availC * ratio);
        loot.deut = Math.floor(availD * ratio);
      }
    }
  }

  const atkXp = Math.max(15, Math.floor(defLostValue * 0.08 + (loot.metal + loot.crystal + loot.deut) * 0.03));
  const defXp = Math.max(10, Math.floor(atkLostValue * 0.08));

  return {
    outcome,
    rounds,
    atkSummary: atkGroups.map(g => ({ id: g.id, name: g.name, initial: g.initial, lost: g.initial - g.alive, alive: g.alive })),
    defSummary: defGroups.map(g => ({ id: g.id, name: g.name, isDefense: g.isDefense, initial: g.initial, lost: g.initial - g.alive, alive: g.alive, repaired: g.repaired || 0 })),
    survivingAtkShips,
    survivingDefShips,
    survivingDefTurrets,
    loot,
    atkXp,
    defXp,
  };
}

// ============================================================
// PEMROSESAN MISI ARMADA REAL-TIME
// ============================================================

function createReport(userId, type, title, bodyObj) {
  db.prepare(`
    INSERT INTO reports (user_id, report_type, title, body_json, is_read, created_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `).run(userId, type, title, JSON.stringify(bodyObj), Date.now());
}

function addShipsToMap(target, addition) {
  for (const [id, qty] of Object.entries(addition || {})) {
    const n = Math.floor(Number(qty) || 0);
    if (n > 0) target[id] = (target[id] || 0) + n;
  }
  return target;
}

function processMissions() {
  const now = Date.now();

  // 1. Misi tiba di target (outbound -> arrive)
  const arriving = db.prepare(
    "SELECT * FROM missions WHERE status = 'outbound' AND arrive_time <= ? ORDER BY arrive_time ASC"
  ).all(now);

  for (const m of arriving) {
    handleMissionArrival(m);
  }

  // 2. Misi pulang ke planet asal (returning -> done)
  const returning = db.prepare(
    "SELECT * FROM missions WHERE status = 'returning' AND return_time <= ? ORDER BY return_time ASC"
  ).all(now);

  for (const m of returning) {
    handleMissionReturn(m);
  }
}

function handleMissionArrival(m) {
  const attacker = db.prepare('SELECT * FROM users WHERE id = ?').get(m.owner_id);
  const originPlanet = tickPlanet(m.origin_planet_id);
  const targetPlanet = tickPlanet(m.target_planet_id);

  if (!attacker || !targetPlanet) {
    db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
    return;
  }

  const targetSys = db.prepare('SELECT * FROM systems WHERE id = ?').get(targetPlanet.system_id);
  const ships = safeParse(m.ships_json, {});
  const cargo = safeParse(m.cargo_json, { metal: 0, crystal: 0, deut: 0 });
  const targetLabel = `${targetPlanet.name} [${targetSys.coord_x}:${targetSys.coord_y}:${targetPlanet.slot}]`;

  if (m.mission_type === 'deploy') {
    // Pindahkan armada & kargo ke koloni sendiri
    if (targetPlanet.owner_id === m.owner_id) {
      const curShips = safeParse(targetPlanet.ships_json, {});
      addShipsToMap(curShips, ships);
      db.prepare('UPDATE planets SET ships_json = ?, metal = metal + ?, crystal = crystal + ?, deut = deut + ? WHERE id = ?')
        .run(JSON.stringify(curShips), cargo.metal || 0, cargo.crystal || 0, cargo.deut || 0, targetPlanet.id);
      createReport(m.owner_id, 'transport', `Armada Ditempatkan di ${targetLabel}`, {
        message: `Armada dan muatan berhasil ditempatkan di ${targetLabel}.`,
        ships, cargo
      });
      db.prepare("UPDATE missions SET status = 'done' WHERE id = ?").run(m.id);
    } else {
      db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
    }
    return;
  }

  if (m.mission_type === 'transport') {
    if (targetPlanet.owner_id) {
      db.prepare('UPDATE planets SET metal = metal + ?, crystal = crystal + ?, deut = deut + ? WHERE id = ?')
        .run(cargo.metal || 0, cargo.crystal || 0, cargo.deut || 0, targetPlanet.id);
      createReport(m.owner_id, 'transport', `Pengiriman Selesai ke ${targetLabel}`, {
        message: `Sumber daya terkirim ke ${targetLabel}. Armada sedang kembali.`,
        cargo
      });
      if (targetPlanet.owner_id !== m.owner_id) {
        createReport(targetPlanet.owner_id, 'transport', `Kiriman Diterima dari ${attacker.username}`, {
          message: `Planet ${targetLabel} menerima pengiriman sumber daya dari ${attacker.username}.`,
          cargo
        });
      }
      db.prepare("UPDATE missions SET status = 'returning', cargo_json = ? WHERE id = ?")
        .run(JSON.stringify({ metal: 0, crystal: 0, deut: 0 }), m.id);
    } else {
      db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
    }
    return;
  }

  if (m.mission_type === 'colonize') {
    const canColonize = !targetPlanet.owner_id && (ships.colony_ship || 0) >= 1 && targetSys.owner_id === m.owner_id;
    if (canColonize) {
      const remShips = { ...ships };
      remShips.colony_ship -= 1;
      if (remShips.colony_ship <= 0) delete remShips.colony_ship;

      const initBuildings = {
        command_center: 1,
        metal_mine: 1,
        crystal_mine: 1,
        deut_refinery: 1,
        fusion_reactor: 2,
        metal_vault: 0,
        crystal_vault: 0,
        deut_tank: 0,
        shipyard: 1,
        research_lab: 0,
        defense_grid: 1,
        shield_bunker: 0,
      };
      db.prepare(`
        UPDATE planets
        SET owner_id = ?, metal = ?, crystal = ?, deut = ?, last_tick = ?,
            buildings_json = ?, defenses_json = '{}', ships_json = ?
        WHERE id = ?
      `).run(
        m.owner_id,
        500 + (cargo.metal || 0),
        350 + (cargo.crystal || 0),
        150 + (cargo.deut || 0),
        Date.now(),
        JSON.stringify(initBuildings),
        JSON.stringify(remShips),
        targetPlanet.id
      );
      addUserXp(m.owner_id, 180);
      createReport(m.owner_id, 'colonize', `Kolonisasi Berhasil: ${targetLabel}`, {
        message: `Kapal Koloni mendarat dan membangun Pusat Komando Lv.1 di ${targetLabel}! (+180 XP)`,
        planetId: targetPlanet.id,
        planetName: targetPlanet.name,
      });
      db.prepare("UPDATE missions SET status = 'done' WHERE id = ?").run(m.id);
    } else {
      createReport(m.owner_id, 'colonize', `Kolonisasi Gagal: ${targetLabel}`, {
        message: `Planet ${targetLabel} sudah dikolonisasi atau berada di luar sistem bintangmu. Armada kembali.`,
      });
      db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
    }
    return;
  }

  if (m.mission_type === 'spy') {
    const defender = targetPlanet.owner_id
      ? db.prepare('SELECT * FROM users WHERE id = ?').get(targetPlanet.owner_id)
      : null;

    const atkRes = safeParse(attacker.research_json, {});
    const defRes = safeParse(defender ? defender.research_json : '{}', {});
    const probeCount = ships.recon_probe || 1;
    const intelScore = (atkRes.espionage || 0) + Math.floor(Math.log2(probeCount + 1)) - (defRes.espionage || 0);

    const spyData = {
      target: targetLabel,
      owner: defender ? defender.username : 'Tidak Berpenghuni',
      planetType: targetPlanet.planet_type,
      resources: {
        metal: Math.floor(targetPlanet.metal),
        crystal: Math.floor(targetPlanet.crystal),
        deut: Math.floor(targetPlanet.deut),
      },
      ships: intelScore >= 0 ? safeParse(targetPlanet.ships_json, {}) : null,
      defenses: intelScore >= 0 ? safeParse(targetPlanet.defenses_json, {}) : null,
      buildings: intelScore >= 1 ? safeParse(targetPlanet.buildings_json, {}) : null,
      intelNote: intelScore >= 1
        ? 'Intelijen penuh berhasil diperoleh.'
        : (intelScore >= 0 ? 'Data bangunan terenkripsi. Tingkatkan Riset Intelijen atau kirim lebih banyak Probe.' : 'Sinyal lemah: hanya sumber daya yang terdeteksi.'),
    };

    createReport(m.owner_id, 'spy', `Laporan Intai: ${targetLabel}`, spyData);
    if (defender && !defender.is_npc && defender.id !== m.owner_id) {
      createReport(defender.id, 'system', `Peringatan Radar di ${targetLabel}`, {
        message: `Wahana pengintai milik ${attacker.username} terdeteksi memindai orbit ${targetLabel}.`
      });
    }
    addUserXp(m.owner_id, 10);
    db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
    return;
  }

  if (m.mission_type === 'attack') {
    const defender = targetPlanet.owner_id
      ? db.prepare('SELECT * FROM users WHERE id = ?').get(targetPlanet.owner_id)
      : null;

    if (!defender || defender.id === m.owner_id) {
      db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
      return;
    }

    // Cek Perisai Damai COC milik pemain target
    if (!defender.is_npc && targetPlanet.shield_until > Date.now()) {
      createReport(m.owner_id, 'system', `Serangan Dibatalkan: ${targetLabel} Dilindungi Perisai`, {
        message: `Planet ${targetLabel} sedang dalam Perisai Pasca-Raid. Armada berbalik arah.`
      });
      db.prepare("UPDATE missions SET status = 'returning' WHERE id = ?").run(m.id);
      return;
    }

    const result = resolveCombat(attacker, ships, defender, targetPlanet);

    // Perbarui planet bertahan
    const newMetal = Math.max(0, targetPlanet.metal - result.loot.metal);
    const newCrystal = Math.max(0, targetPlanet.crystal - result.loot.crystal);
    const newDeut = Math.max(0, targetPlanet.deut - result.loot.deut);

    // Jika pemain asli dikalahkan, beri Perisai Damai COC selama 15 menit
    const newShieldUntil = (!defender.is_npc && result.outcome === 'attacker_win')
      ? Date.now() + 15 * 60 * 1000
      : targetPlanet.shield_until;

    db.prepare(`
      UPDATE planets
      SET metal = ?, crystal = ?, deut = ?, ships_json = ?, defenses_json = ?, shield_until = ?
      WHERE id = ?
    `).run(
      newMetal, newCrystal, newDeut,
      JSON.stringify(result.survivingDefShips),
      JSON.stringify(result.survivingDefTurrets),
      newShieldUntil,
      targetPlanet.id
    );

    // Jika target adalah NPC dan seluruh armadanya habis, isi ulang garnisun NPC secara bertahap agar galaksi tetap hidup
    if (defender.is_npc && Object.keys(result.survivingDefShips).length === 0) {
      const bld = safeParse(targetPlanet.buildings_json, {});
      const tier = Math.max(1, Math.min(6, bld.command_center || 1));
      db.prepare('UPDATE planets SET ships_json = ?, defenses_json = ? WHERE id = ?')
        .run(JSON.stringify(buildNpcShips(tier)), JSON.stringify(buildNpcDefenses(tier)), targetPlanet.id);
    }

    addUserXp(attacker.id, result.atkXp);
    if (!defender.is_npc) {
      addUserXp(defender.id, result.defXp);
    }

    const reportBody = {
      attacker: attacker.username,
      defender: defender.username,
      target: targetLabel,
      outcome: result.outcome,
      rounds: result.rounds,
      atkSummary: result.atkSummary,
      defSummary: result.defSummary,
      loot: result.loot,
      atkXp: result.atkXp,
      defXp: result.defXp,
    };

    const outcomeLabel = result.outcome === 'attacker_win' ? 'MENANG' : (result.outcome === 'defender_win' ? 'KALAH' : 'SERI');
    createReport(attacker.id, 'combat', `Pertempuran [${outcomeLabel}] di ${targetLabel}`, reportBody);

    if (!defender.is_npc) {
      const defLabel = result.outcome === 'defender_win' ? 'BERTAHAN SUKSES' : (result.outcome === 'attacker_win' ? 'DIJARAH' : 'SERI');
      createReport(defender.id, 'combat', `Pertahanan [${defLabel}] di ${targetLabel}`, reportBody);
    }

    const hasSurvivors = Object.keys(result.survivingAtkShips).length > 0;
    if (hasSurvivors) {
      const totalCargo = {
        metal: (cargo.metal || 0) + result.loot.metal,
        crystal: (cargo.crystal || 0) + result.loot.crystal,
        deut: (cargo.deut || 0) + result.loot.deut,
      };
      db.prepare("UPDATE missions SET status = 'returning', ships_json = ?, cargo_json = ? WHERE id = ?")
        .run(JSON.stringify(result.survivingAtkShips), JSON.stringify(totalCargo), m.id);
    } else {
      db.prepare("UPDATE missions SET status = 'done', ships_json = '{}' WHERE id = ?").run(m.id);
    }
  }
}

function handleMissionReturn(m) {
  const originPlanet = tickPlanet(m.origin_planet_id);
  const ships = safeParse(m.ships_json, {});
  const cargo = safeParse(m.cargo_json, { metal: 0, crystal: 0, deut: 0 });

  if (originPlanet && originPlanet.owner_id === m.owner_id) {
    const curShips = safeParse(originPlanet.ships_json, {});
    addShipsToMap(curShips, ships);
    db.prepare('UPDATE planets SET ships_json = ?, metal = metal + ?, crystal = crystal + ?, deut = deut + ? WHERE id = ?')
      .run(JSON.stringify(curShips), cargo.metal || 0, cargo.crystal || 0, cargo.deut || 0, originPlanet.id);
  }
  db.prepare("UPDATE missions SET status = 'done' WHERE id = ?").run(m.id);
}

function calculateFlightSeconds(originSys, originSlot, targetSys, targetSlot, shipsObj, hyperdriveLv) {
  let minSpeed = 95;
  for (const [id, qty] of Object.entries(shipsObj)) {
    if (qty > 0 && cfg.SHIPS[id]) {
      minSpeed = Math.min(minSpeed, cfg.SHIPS[id].speed);
    }
  }
  const speedMult = 1 + (hyperdriveLv || 0) * 0.08;
  const effSpeed = minSpeed * speedMult;

  let distance;
  if (originSys.id === targetSys.id) {
    distance = 12 + Math.abs(originSlot - targetSlot) * 4;
  } else {
    const dx = originSys.coord_x - targetSys.coord_x;
    const dy = originSys.coord_y - targetSys.coord_y;
    distance = 35 + Math.sqrt(dx * dx + dy * dy) * 18;
  }

  // Waktu perjalanan ringkas & seru untuk web multiplayer (8 - 120 detik)
  const rawSec = Math.round((distance / effSpeed) * 35);
  return Math.max(8, Math.min(180, rawSec));
}

function calculateFuelCost(originSys, targetSys, shipsObj) {
  let totalShips = 0;
  for (const qty of Object.values(shipsObj)) {
    totalShips += Math.max(0, Math.floor(Number(qty) || 0));
  }
  const distFactor = originSys.id === targetSys.id ? 1 : (2 + Math.abs(originSys.coord_x - targetSys.coord_x) * 0.4 + Math.abs(originSys.coord_y - targetSys.coord_y) * 0.4);
  return Math.max(2, Math.floor(totalShips * 1.2 * distFactor));
}

const FREE_ACCOUNT_TTL_MS = 30 * 24 * 3600 * 1000; // 30 hari tidak login

function deleteUserAccount(userId) {
  const user = db.prepare('SELECT id, faction_id, is_npc FROM users WHERE id = ?').get(userId);
  if (!user || user.is_npc) return false;

  const userSystems = db.prepare('SELECT id FROM systems WHERE owner_id = ?').all(userId);
  const sysIds = userSystems.map(s => s.id);
  const planetIds = [];
  for (const sid of sysIds) {
    const pls = db.prepare('SELECT id FROM planets WHERE system_id = ?').all(sid);
    for (const p of pls) planetIds.push(p.id);
  }

  // Kembalikan misi pemain lain yang sedang menuju planet akun yang dihapus agar armadanya tidak hilang
  if (planetIds.length > 0) {
    const placeholders = planetIds.map(() => '?').join(',');
    const otherMissions = db.prepare(
      `SELECT * FROM missions WHERE owner_id != ? AND status = 'outbound' AND target_planet_id IN (${placeholders})`
    ).all(userId, ...planetIds);
    const now = Date.now();
    for (const m of otherMissions) {
      const elapsed = Math.max(2000, now - m.depart_time);
      db.prepare("UPDATE missions SET status = 'returning', return_time = ? WHERE id = ?").run(now + elapsed, m.id);
    }
    db.prepare(`DELETE FROM missions WHERE origin_planet_id IN (${placeholders})`).run(...planetIds);
  }

  db.prepare('DELETE FROM missions WHERE owner_id = ?').run(userId);
  db.prepare('DELETE FROM reports WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM messages WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM conquest_garrisons WHERE user_id = ?').run(userId);

  // Kembalikan titik penaklukan solo milik user ke NPC asalnya
  const soloSectors = db.prepare("SELECT id FROM conquest_sectors WHERE owner_type = 'player' AND owner_user_id = ?").all(userId);
  for (const s of soloSectors) {
    resetConquestSectorToNpc(s.id);
  }

  for (const sid of sysIds) {
    db.prepare('DELETE FROM planets WHERE system_id = ?').run(sid);
    db.prepare('DELETE FROM systems WHERE id = ?').run(sid);
  }

  const fid = user.faction_id;
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);

  if (fid) {
    const rem = db.prepare('SELECT COUNT(*) AS c FROM users WHERE faction_id = ?').get(fid).c;
    if (rem === 0) {
      const facSectors = db.prepare("SELECT id FROM conquest_sectors WHERE owner_type = 'faction' AND owner_faction_id = ?").all(fid);
      for (const s of facSectors) resetConquestSectorToNpc(s.id);
      db.prepare('DELETE FROM factions WHERE id = ?').run(fid);
    }
  }
  return true;
}

function cleanupExpiredFreeAccounts() {
  const cutoff = Date.now() - FREE_ACCOUNT_TTL_MS;
  const expired = db.prepare(
    "SELECT id, username FROM users WHERE is_npc = 0 AND account_type = 'free' AND last_seen < ?"
  ).all(cutoff);
  for (const u of expired) {
    deleteUserAccount(u.id);
  }
  return expired.length;
}

// ============================================================
// CONQUER THE GALAXY — ENGINE PENAKLUKAN, GARNISUN 50K, VOID & BLUEPRINT
// ============================================================

function sumShips(shipsObj) {
  let total = 0;
  for (const qty of Object.values(shipsObj || {})) {
    total += Math.max(0, Math.floor(Number(qty) || 0));
  }
  return total;
}

function buildConquestNpcFleet(npcType, tier) {
  if (npcType === 'pirate') {
    if (tier <= 1) return { fighter_mk1: 8, interceptor: 3 };
    return { fighter_mk1: 24, interceptor: 12, heavy_fighter: 6, corvette: 4 };
  }
  if (npcType === 'empire') {
    if (tier <= 2) return { interceptor: 25, corvette: 10, frigate: 6 };
    if (tier === 3) return { heavy_fighter: 40, frigate: 15, destroyer: 10, ion_cruiser: 5 };
    return { destroyer: 24, heavy_cruiser: 16, battlecruiser: 8, battleship: 4 };
  }
  // Alien The Void (menggunakan 7 kapal baru The Void!)
  if (tier <= 2) return { void_wisp: 10, void_stalker: 4 };
  if (tier === 3) return { void_wisp: 24, void_stalker: 12, void_reaver: 5 };
  if (tier === 4) return { void_stalker: 30, void_reaver: 14, void_phantom: 8, void_harbinger: 3 };
  if (tier === 5) return { void_reaver: 35, void_phantom: 18, void_harbinger: 9, void_eclipse: 4 };
  return { void_phantom: 40, void_harbinger: 20, void_eclipse: 10, void_oblivion_ark: 3 };
}

function resetConquestSectorToNpc(sectorId) {
  const def = cfg.CONQUEST_SECTORS.find(s => s.id === sectorId);
  if (!def) return;
  const npcFleet = buildConquestNpcFleet(def.npc, def.tier);
  db.prepare('DELETE FROM conquest_garrisons WHERE sector_id = ?').run(sectorId);
  db.prepare(`
    UPDATE conquest_sectors
    SET owner_type = 'npc', npc_faction = ?, owner_user_id = NULL, owner_faction_id = NULL,
        npc_ships_json = ?, captured_at = 0
    WHERE id = ?
  `).run(def.npc, JSON.stringify(npcFleet), sectorId);
}

function seedConquestMap() {
  const ins = db.prepare(`
    INSERT OR IGNORE INTO conquest_sectors (id, owner_type, npc_faction, owner_user_id, owner_faction_id, npc_ships_json, captured_at)
    VALUES (?, 'npc', ?, NULL, NULL, ?, 0)
  `);
  const syncNpc = db.prepare(`
    UPDATE conquest_sectors
    SET npc_faction = ?, npc_ships_json = ?
    WHERE id = ? AND owner_type = 'npc' AND npc_faction != ?
  `);
  for (const s of cfg.CONQUEST_SECTORS) {
    const fleetJson = JSON.stringify(buildConquestNpcFleet(s.npc, s.tier));
    ins.run(s.id, s.npc, fleetJson);
    syncNpc.run(s.npc, fleetJson, s.id, s.npc);
  }
}

function getUserControlledSectors(user) {
  if (!user) return [];
  if (user.faction_id) {
    return db.prepare(`
      SELECT id FROM conquest_sectors
      WHERE (owner_type = 'faction' AND owner_faction_id = ?)
         OR (owner_type = 'player' AND owner_user_id = ?)
    `).all(user.faction_id, user.id);
  }
  return db.prepare("SELECT id FROM conquest_sectors WHERE owner_type = 'player' AND owner_user_id = ?").all(user.id);
}

function tickUserConquestIncome(userId) {
  const user = db.prepare('SELECT id, faction_id, credits, antimatter, last_conquest_tick FROM users WHERE id = ?').get(userId);
  if (!user) return { creditsPerDay: 0, antimatterPerDay: 0, controlledCount: 0 };

  const controlled = getUserControlledSectors(user);
  let creditsPerDay = 0;
  let antimatterPerDay = 0;
  for (const row of controlled) {
    const def = cfg.CONQUEST_SECTORS.find(s => s.id === row.id);
    if (def) {
      creditsPerDay += def.creditsPerDay;
      antimatterPerDay += def.antimatterPerDay;
    }
  }

  const now = Date.now();
  const lastTick = user.last_conquest_tick || now;
  const elapsedSec = Math.max(0, (now - lastTick) / 1000);

  if (elapsedSec > 0.5 && (creditsPerDay > 0 || antimatterPerDay > 0)) {
    const addCredits = (creditsPerDay / 86400) * elapsedSec;
    const addAm = (antimatterPerDay / 86400) * elapsedSec;
    // Bisa ditampung sebanyak-banyaknya tanpa batas gudang!
    db.prepare('UPDATE users SET credits = credits + ?, antimatter = antimatter + ?, last_conquest_tick = ? WHERE id = ?')
      .run(addCredits, addAm, now, userId);
  } else if (!user.last_conquest_tick) {
    db.prepare('UPDATE users SET last_conquest_tick = ? WHERE id = ?').run(now, userId);
  }

  return { creditsPerDay, antimatterPerDay, controlledCount: controlled.length };
}

function resolveFleetVsFleet(attackerUser, attackerShips, defenderShips, defenderTechLevel, defenderCmdLevel) {
  const atkRes = safeParse(attackerUser.research_json, {});
  const atkCmd = cfg.computeLevelFromXp(attackerUser.xp).level;

  const atkTech = {
    weapons: 1 + (atkRes.weapons || 0) * 0.05,
    shields: 1 + (atkRes.shields || 0) * 0.05,
    hull: 1 + (atkRes.hull_armor || 0) * 0.05,
  };
  const defTech = {
    weapons: 1 + defenderTechLevel * 0.05,
    shields: 1 + defenderTechLevel * 0.05,
    hull: 1 + defenderTechLevel * 0.05,
  };

  const atkCmdBonus = 1 + atkCmd * 0.005;
  const defCmdBonus = 1 + defenderCmdLevel * 0.005;

  const atkGroups = createCombatGroups(attackerShips, cfg.SHIPS, atkTech, atkCmdBonus, 1);
  const defGroups = createCombatGroups(defenderShips, cfg.SHIPS, defTech, defCmdBonus, 1);

  const rounds = [];
  for (let r = 1; r <= 6; r++) {
    const atkAlive = atkGroups.some(g => g.alive > 0);
    const defAlive = defGroups.some(g => g.alive > 0);
    if (!atkAlive || !defAlive) break;

    const atkFire = Math.round(atkGroups.reduce((s, g) => s + g.alive * g.damagePerUnit, 0) * (0.92 + Math.random() * 0.16));
    const defFire = Math.round(defGroups.reduce((s, g) => s + g.alive * g.damagePerUnit, 0) * (0.92 + Math.random() * 0.16));

    const hitOnDef = applyIncomingFire(defGroups, atkFire);
    const hitOnAtk = applyIncomingFire(atkGroups, defFire);
    rounds.push({
      round: r,
      atkFire, defFire,
      defShieldAbsorbed: hitOnDef.absorbedByShield,
      defLost: hitOnDef.lostUnits,
      atkShieldAbsorbed: hitOnAtk.absorbedByShield,
      atkLost: hitOnAtk.lostUnits,
    });
  }

  const atkSurv = atkGroups.reduce((s, g) => s + g.alive, 0);
  const defSurv = defGroups.reduce((s, g) => s + g.alive, 0);
  let outcome = 'draw';
  if (atkSurv > 0 && defSurv === 0) outcome = 'attacker_win';
  else if (atkSurv === 0 && defSurv > 0) outcome = 'defender_win';

  const survivingAtkShips = {};
  let atkLostVal = 0;
  for (const g of atkGroups) {
    if (g.alive > 0) survivingAtkShips[g.id] = g.alive;
    atkLostVal += (g.initial - g.alive) * g.costValue;
  }

  const survivingDefShips = {};
  let defLostVal = 0;
  for (const g of defGroups) {
    if (g.alive > 0) survivingDefShips[g.id] = g.alive;
    defLostVal += (g.initial - g.alive) * g.costValue;
  }

  return {
    outcome,
    rounds,
    atkSummary: atkGroups.map(g => ({ id: g.id, name: g.name, initial: g.initial, lost: g.initial - g.alive, alive: g.alive })),
    defSummary: defGroups.map(g => ({ id: g.id, name: g.name, isDefense: false, initial: g.initial, lost: g.initial - g.alive, alive: g.alive, repaired: 0 })),
    survivingAtkShips,
    survivingDefShips,
    atkXp: Math.max(25, Math.floor(defLostVal * 0.08)),
    defXp: Math.max(15, Math.floor(atkLostVal * 0.08)),
  };
}

function splitShipsWithCap(shipsMap, maxCap) {
  const stationed = {};
  const overflow = {};
  let used = 0;
  // Prioritaskan kapal terkuat untuk menjaga titik (urutan terbalik atau sesuai daftar)
  for (const [id, rawQty] of Object.entries(shipsMap)) {
    const qty = Math.floor(Number(rawQty) || 0);
    if (qty <= 0) continue;
    const space = Math.max(0, maxCap - used);
    const keep = Math.min(qty, space);
    const extra = qty - keep;
    if (keep > 0) {
      stationed[id] = keep;
      used += keep;
    }
    if (extra > 0) {
      overflow[id] = extra;
    }
  }
  return { stationed, overflow, stationedCount: used };
}

function awardVoidDrops(userId, sectorDef, isFullVictory) {
  if (!sectorDef || sectorDef.npc !== 'void') return { antimatterGain: 0, blueprintDrops: [] };
  const user = db.prepare('SELECT blueprints_json FROM users WHERE id = ?').get(userId);
  const bps = safeParse(user.blueprints_json, {});

  const antimatterGain = isFullVictory
    ? Math.floor(sectorDef.tier * 55 + Math.random() * (sectorDef.tier * 25))
    : Math.floor(sectorDef.tier * 15);

  const drops = [];
  if (isFullVictory && sectorDef.voidDrops && sectorDef.voidDrops.length > 0) {
    const dropCount = sectorDef.tier >= 5 ? 2 : 1;
    for (let i = 0; i < dropCount; i++) {
      const picked = sectorDef.voidDrops[Math.floor(Math.random() * sectorDef.voidDrops.length)];
      bps[picked] = (bps[picked] || 0) + 1;
      drops.push({ id: picked, name: cfg.SHIPS[picked]?.name || picked });
    }
  }

  db.prepare('UPDATE users SET antimatter = antimatter + ?, blueprints_json = ? WHERE id = ?')
    .run(antimatterGain, JSON.stringify(bps), userId);

  return { antimatterGain, blueprintDrops: drops };
}

function attackConquestSector(userId, originPlanetId, sectorId, shipsReq, isVoidRaidOnly = false) {
  const sectorDef = cfg.CONQUEST_SECTORS.find(s => s.id === sectorId);
  if (!sectorDef) throw new Error('Titik sektor galaksi tidak ditemukan.');

  const sectorRow = db.prepare('SELECT * FROM conquest_sectors WHERE id = ?').get(sectorId);
  if (!sectorRow) throw new Error('Data sektor belum tersedia.');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const origin = tickPlanet(originPlanetId);
  if (!origin || origin.owner_id !== userId) throw new Error('Planet asal bukan milikmu.');

  // Cek apakah sudah dikuasai sendiri/aliansi sendiri (kecuali mode Ekspedisi Raid The Void)
  const ownedByMe = (sectorRow.owner_type === 'player' && sectorRow.owner_user_id === userId) ||
                    (sectorRow.owner_type === 'faction' && user.faction_id && sectorRow.owner_faction_id === user.faction_id);

  if (isVoidRaidOnly) {
    if (sectorDef.npc !== 'void') throw new Error('Ekspedisi Antimateri & Blueprint hanya bisa dilakukan di Sektor Alien The Void.');
  } else if (ownedByMe) {
    throw new Error('Titik ini sudah dikuasai olehmu/aliansimu. Gunakan tombol Kirim Pertahanan untuk memperkuat garnisun.');
  }

  // Validasi kapal dari planet asal
  const stationed = safeParse(origin.ships_json, {});
  const sending = {};
  let totalSend = 0;
  for (const [id, rawQty] of Object.entries(shipsReq || {})) {
    const qty = Math.floor(Number(rawQty) || 0);
    if (qty <= 0) continue;
    if (!cfg.SHIPS[id]) throw new Error(`Kapal tidak dikenal: ${id}`);
    if ((stationed[id] || 0) < qty) throw new Error(`Jumlah ${cfg.SHIPS[id].name} di planet tidak cukup.`);
    sending[id] = qty;
    totalSend += qty;
  }
  if (totalSend <= 0) throw new Error('Pilih minimal 1 kapal untuk menyerang titik sektor.');

  // Kurangi kapal dari planet asal
  for (const [id, qty] of Object.entries(sending)) {
    stationed[id] -= qty;
    if (stationed[id] <= 0) delete stationed[id];
  }
  db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(stationed), origin.id);

  // Tentukan armada bertahan
  let defShips = {};
  let defTechLv = Math.max(0, sectorDef.tier - 1);
  let defCmdLv = sectorDef.tier * 2;
  let defenderName = cfg.CONQUEST_NPC_FACTIONS[sectorDef.npc]?.name || 'NPC';
  let garrisonRows = [];

  if (isVoidRaidOnly) {
    // Ekspedisi melawan patroli rift Alien The Void (sedikit lebih ringan dari garnisun penuh inti)
    defShips = buildConquestNpcFleet('void', Math.max(2, sectorDef.tier));
    defenderName = `Patroli Rift Alien The Void (${sectorDef.name})`;
  } else if (sectorRow.owner_type === 'npc') {
    defShips = safeParse(sectorRow.npc_ships_json, {});
    if (sumShips(defShips) === 0) defShips = buildConquestNpcFleet(sectorDef.npc, sectorDef.tier);
  } else {
    garrisonRows = db.prepare('SELECT * FROM conquest_garrisons WHERE sector_id = ?').all(sectorId);
    let maxTech = 0, maxCmd = 1;
    for (const g of garrisonRows) {
      const gShips = safeParse(g.ships_json, {});
      addShipsToMap(defShips, gShips);
      const gu = db.prepare('SELECT xp, research_json FROM users WHERE id = ?').get(g.user_id);
      if (gu) {
        const gr = safeParse(gu.research_json, {});
        maxTech = Math.max(maxTech, Math.round(((gr.weapons || 0) + (gr.shields || 0) + (gr.hull_armor || 0)) / 3));
        maxCmd = Math.max(maxCmd, cfg.computeLevelFromXp(gu.xp).level);
      }
    }
    defTechLv = maxTech;
    defCmdLv = maxCmd;
    if (sectorRow.owner_type === 'faction' && sectorRow.owner_faction_id) {
      const f = db.prepare('SELECT tag, name FROM factions WHERE id = ?').get(sectorRow.owner_faction_id);
      defenderName = f ? `[${f.tag}] ${f.name}` : 'Aliansi';
    } else if (sectorRow.owner_user_id) {
      const u = db.prepare('SELECT username FROM users WHERE id = ?').get(sectorRow.owner_user_id);
      defenderName = u ? u.username : 'Komandan';
    }
  }

  const combat = resolveFleetVsFleet(user, sending, defShips, defTechLv, defCmdLv);
  addUserXp(userId, combat.atkXp);

  let captureCredits = 0;
  let voidReward = { antimatterGain: 0, blueprintDrops: [] };
  let stationedCount = 0;
  let returnedCount = 0;

  if (isVoidRaidOnly) {
    // Kembalikan kapal selamat ke planet asal
    const curOriginShips = safeParse(db.prepare('SELECT ships_json FROM planets WHERE id = ?').get(origin.id).ships_json, {});
    addShipsToMap(curOriginShips, combat.survivingAtkShips);
    db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(curOriginShips), origin.id);
    returnedCount = sumShips(combat.survivingAtkShips);

    if (combat.outcome === 'attacker_win') {
      voidReward = awardVoidDrops(userId, sectorDef, true);
      captureCredits = Math.floor(sectorDef.creditsPerDay * 0.25);
      db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(captureCredits, userId);
    } else if (combat.rounds.some(r => r.defLost > 0)) {
      voidReward = awardVoidDrops(userId, sectorDef, false);
    }
  } else if (combat.outcome === 'attacker_win') {
    // PENAKLUKAN BERHASIL!
    // Beri laporan kekalahan ke pemilik/pembela sebelumnya
    if (sectorRow.owner_type !== 'npc') {
      const notified = new Set();
      for (const g of garrisonRows) {
        addUserXp(g.user_id, Math.max(10, Math.floor(combat.defXp / Math.max(1, garrisonRows.length))));
        if (!notified.has(g.user_id)) {
          notified.add(g.user_id);
          createReport(g.user_id, 'combat', `Titik Galaksi Jatuh: ${sectorDef.name}`, {
            attacker: user.username,
            defender: defenderName,
            target: `Sektor ${sectorDef.name} (${sectorDef.id})`,
            outcome: 'attacker_win',
            rounds: combat.rounds,
            atkSummary: combat.atkSummary,
            defSummary: combat.defSummary,
            loot: { metal: 0, crystal: 0, deut: 0 },
            atkXp: combat.atkXp,
            defXp: combat.defXp,
          });
        }
      }
      if (sectorRow.owner_user_id && !notified.has(sectorRow.owner_user_id)) {
        createReport(sectorRow.owner_user_id, 'system', `Titik Galaksi Direbut: ${sectorDef.name}`, {
          message: `Sektor ${sectorDef.name} (${sectorDef.id}) telah direbut oleh ${user.username}.`
        });
      }
    }

    // Alihkan kepemilikan titik
    const newOwnerType = user.faction_id ? 'faction' : 'player';
    const newFactionId = user.faction_id || null;
    db.prepare('DELETE FROM conquest_garrisons WHERE sector_id = ?').run(sectorId);
    db.prepare(`
      UPDATE conquest_sectors
      SET owner_type = ?, owner_user_id = ?, owner_faction_id = ?, npc_ships_json = '{}', captured_at = ?
      WHERE id = ?
    `).run(newOwnerType, userId, newFactionId, Date.now(), sectorId);

    // Tempatkan kapal selamat sebagai garnisun (MAKS 50.000 per pemain), sisanya kembali ke planet asal
    const split = splitShipsWithCap(combat.survivingAtkShips, cfg.MAX_GARRISON_PER_PLAYER);
    stationedCount = split.stationedCount;
    returnedCount = sumShips(split.overflow);

    if (stationedCount > 0) {
      db.prepare('INSERT INTO conquest_garrisons (sector_id, user_id, ships_json) VALUES (?, ?, ?)')
        .run(sectorId, userId, JSON.stringify(split.stationed));
    }
    if (returnedCount > 0) {
      const curOriginShips = safeParse(db.prepare('SELECT ships_json FROM planets WHERE id = ?').get(origin.id).ships_json, {});
      addShipsToMap(curOriginShips, split.overflow);
      db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(curOriginShips), origin.id);
    }

    // Hadiah instan penaklukan: Kredit + (jika sektor Void: Antimateri & Blueprint Kapal Void!)
    captureCredits = Math.floor(sectorDef.creditsPerDay * 0.50);
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(captureCredits, userId);
    if (sectorDef.npc === 'void') {
      voidReward = awardVoidDrops(userId, sectorDef, true);
    } else {
      const smallAm = Math.floor(sectorDef.antimatterPerDay * 0.35);
      db.prepare('UPDATE users SET antimatter = antimatter + ? WHERE id = ?').run(smallAm, userId);
      voidReward.antimatterGain = smallAm;
    }
  } else {
    // Penyerang gagal merebut titik — kapal penyerang yang selamat kembali ke planet asal
    const curOriginShips = safeParse(db.prepare('SELECT ships_json FROM planets WHERE id = ?').get(origin.id).ships_json, {});
    addShipsToMap(curOriginShips, combat.survivingAtkShips);
    db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(curOriginShips), origin.id);
    returnedCount = sumShips(combat.survivingAtkShips);

    // Perbarui armada bertahan yang tersisa
    if (sectorRow.owner_type === 'npc') {
      db.prepare('UPDATE conquest_sectors SET npc_ships_json = ? WHERE id = ?')
        .run(JSON.stringify(combat.survivingDefShips), sectorId);
    } else {
      // Distribusikan sisa kapal bertahan secara proporsional ke tiap member yang menaruh garnisun
      for (const g of garrisonRows) {
        const origMap = safeParse(g.ships_json, {});
        const newMap = {};
        for (const [sid, qty] of Object.entries(origMap)) {
          const totalInit = defShips[sid] || 1;
          const totalSurv = combat.survivingDefShips[sid] || 0;
          const keep = Math.floor((qty / totalInit) * totalSurv);
          if (keep > 0) newMap[sid] = keep;
        }
        if (sumShips(newMap) > 0) {
          db.prepare('UPDATE conquest_garrisons SET ships_json = ? WHERE sector_id = ? AND user_id = ?')
            .run(JSON.stringify(newMap), sectorId, g.user_id);
        } else {
          db.prepare('DELETE FROM conquest_garrisons WHERE sector_id = ? AND user_id = ?').run(sectorId, g.user_id);
        }
      }
    }
  }

  // Simpan laporan pertempuran penaklukan untuk penyerang
  const labelOut = combat.outcome === 'attacker_win' ? 'MENANG' : (combat.outcome === 'defender_win' ? 'KALAH' : 'SERI');
  const titlePrefix = isVoidRaidOnly ? 'Ekspedisi The Void' : 'Penaklukan Sektor';
  createReport(userId, 'combat', `${titlePrefix} [${labelOut}]: ${sectorDef.name}`, {
    attacker: user.username,
    defender: defenderName,
    target: `Sektor ${sectorDef.name} (${sectorDef.id})`,
    outcome: combat.outcome,
    rounds: combat.rounds,
    atkSummary: combat.atkSummary,
    defSummary: combat.defSummary,
    loot: { metal: 0, crystal: 0, deut: 0 },
    specialReward: {
      credits: captureCredits,
      antimatter: voidReward.antimatterGain,
      blueprints: voidReward.blueprintDrops,
    },
    atkXp: combat.atkXp,
    defXp: combat.defXp,
  });

  return {
    outcome: combat.outcome,
    captureCredits,
    antimatterGain: voidReward.antimatterGain,
    blueprintDrops: voidReward.blueprintDrops,
    stationedCount,
    returnedCount,
    atkXp: combat.atkXp,
    rounds: combat.rounds,
  };
}

function reinforceConquestSector(userId, originPlanetId, sectorId, shipsReq) {
  const sectorDef = cfg.CONQUEST_SECTORS.find(s => s.id === sectorId);
  if (!sectorDef) throw new Error('Sektor tidak ditemukan.');
  const sectorRow = db.prepare('SELECT * FROM conquest_sectors WHERE id = ?').get(sectorId);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const origin = tickPlanet(originPlanetId);
  if (!origin || origin.owner_id !== userId) throw new Error('Planet asal bukan milikmu.');

  const canDefend = (sectorRow.owner_type === 'player' && sectorRow.owner_user_id === userId) ||
                    (sectorRow.owner_type === 'faction' && user.faction_id && sectorRow.owner_faction_id === user.faction_id);
  if (!canDefend) {
    throw new Error('Hanya pemilik titik atau anggota aliansi penguasa yang dapat menempatkan pertahanan di titik ini.');
  }

  const existingRow = db.prepare('SELECT ships_json FROM conquest_garrisons WHERE sector_id = ? AND user_id = ?').get(sectorId, userId);
  const curGarrison = safeParse(existingRow ? existingRow.ships_json : '{}', {});
  const curCount = sumShips(curGarrison);

  const stationed = safeParse(origin.ships_json, {});
  const sending = {};
  let sendCount = 0;
  for (const [id, rawQty] of Object.entries(shipsReq || {})) {
    const qty = Math.floor(Number(rawQty) || 0);
    if (qty <= 0) continue;
    if (!cfg.SHIPS[id]) throw new Error(`Kapal tidak dikenal: ${id}`);
    if ((stationed[id] || 0) < qty) throw new Error(`Jumlah ${cfg.SHIPS[id].name} di planet tidak cukup.`);
    sending[id] = qty;
    sendCount += qty;
  }

  if (sendCount <= 0) throw new Error('Pilih minimal 1 kapal untuk dikirim sebagai pertahanan.');
  if (curCount + sendCount > cfg.MAX_GARRISON_PER_PLAYER) {
    const sisa = Math.max(0, cfg.MAX_GARRISON_PER_PLAYER - curCount);
    throw new Error(`Batas pertahanan per pemain adalah ${cfg.MAX_GARRISON_PER_PLAYER.toLocaleString('id-ID')} kapal per titik. Kuota tersisa untukmu di titik ini: ${sisa.toLocaleString('id-ID')} kapal.`);
  }

  for (const [id, qty] of Object.entries(sending)) {
    stationed[id] -= qty;
    if (stationed[id] <= 0) delete stationed[id];
  }
  addShipsToMap(curGarrison, sending);

  db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(stationed), origin.id);
  db.prepare(`
    INSERT INTO conquest_garrisons (sector_id, user_id, ships_json) VALUES (?, ?, ?)
    ON CONFLICT(sector_id, user_id) DO UPDATE SET ships_json = excluded.ships_json
  `).run(sectorId, userId, JSON.stringify(curGarrison));

  return { sendCount, myTotalGarrison: curCount + sendCount };
}

function withdrawConquestGarrison(userId, targetPlanetId, sectorId) {
  const target = tickPlanet(targetPlanetId);
  if (!target || target.owner_id !== userId) throw new Error('Planet tujuan bukan milikmu.');

  const existingRow = db.prepare('SELECT ships_json FROM conquest_garrisons WHERE sector_id = ? AND user_id = ?').get(sectorId, userId);
  if (!existingRow) throw new Error('Kamu tidak memiliki garnisun kapal di titik ini.');

  const gShips = safeParse(existingRow.ships_json, {});
  const count = sumShips(gShips);
  if (count <= 0) {
    db.prepare('DELETE FROM conquest_garrisons WHERE sector_id = ? AND user_id = ?').run(sectorId, userId);
    throw new Error('Tidak ada kapal yang bisa ditarik.');
  }

  const pShips = safeParse(target.ships_json, {});
  addShipsToMap(pShips, gShips);
  db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(pShips), target.id);
  db.prepare('DELETE FROM conquest_garrisons WHERE sector_id = ? AND user_id = ?').run(sectorId, userId);

  return { withdrawnCount: count };
}

function syncUserSectorsOnFactionChange(userId, newFactionId, oldFactionId) {
  if (newFactionId) {
    // Titik solo milik user otomatis berubah warna & nama menjadi milik aliansi barunya
    db.prepare(`
      UPDATE conquest_sectors
      SET owner_type = 'faction', owner_faction_id = ?
      WHERE owner_type = 'player' AND owner_user_id = ?
    `).run(newFactionId, userId);
  }
  if (oldFactionId && !newFactionId) {
    // Kembalikan garnisun user yang ada di sektor milik aliansi lama ke Ibu Kota user
    const home = db.prepare('SELECT id FROM planets WHERE owner_id = ? ORDER BY is_homeworld DESC, id ASC LIMIT 1').get(userId);
    const oldGarrisons = db.prepare(`
      SELECT g.sector_id, g.ships_json
      FROM conquest_garrisons g
      JOIN conquest_sectors s ON s.id = g.sector_id
      WHERE g.user_id = ? AND s.owner_type = 'faction' AND s.owner_faction_id = ?
    `).all(userId, oldFactionId);
    for (const g of oldGarrisons) {
      if (home) {
        const p = db.prepare('SELECT ships_json FROM planets WHERE id = ?').get(home.id);
        const pShips = safeParse(p.ships_json, {});
        addShipsToMap(pShips, safeParse(g.ships_json, {}));
        db.prepare('UPDATE planets SET ships_json = ? WHERE id = ?').run(JSON.stringify(pShips), home.id);
      }
      db.prepare('DELETE FROM conquest_garrisons WHERE sector_id = ? AND user_id = ?').run(g.sector_id, userId);
    }
  }
}

module.exports = {
  FREE_ACCOUNT_TTL_MS,
  safeParse,
  createSystemForUser,
  seedNpcGalaxy,
  addUserXp,
  getPlanetStats,
  tickUserResearch,
  tickPlanet,
  tickAllUserPlanets,
  processMissions,
  calculateFlightSeconds,
  calculateFuelCost,
  deleteUserAccount,
  cleanupExpiredFreeAccounts,
  sumShips,
  seedConquestMap,
  resetConquestSectorToNpc,
  tickUserConquestIncome,
  attackConquestSector,
  reinforceConquestSector,
  withdrawConquestGarrison,
  syncUserSectorsOnFactionChange,
};

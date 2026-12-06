'use strict';

// ============================================================
// ASTRAFRONT - KONFIGURASI GAME
// Prinsip: Tanpa P2W, Tanpa Rank, Level Tak Terbatas,
// Armada Tak Terbatas, Stat Kapal & Pertahanan 5-900.
// ============================================================

const PLANET_TYPES = [
  { id: 'terran',   name: 'Terran',        metalMod: 1.00, crystalMod: 1.00, deutMod: 1.00, energyMod: 1.05, desc: 'Seimbang untuk ibu kota dan ekonomi umum.' },
  { id: 'metallic', name: 'Metalik',       metalMod: 1.35, crystalMod: 0.90, deutMod: 0.85, energyMod: 1.00, desc: 'Kaya bijih logam, cocok untuk produksi lambung kapal.' },
  { id: 'crystal',  name: 'Kristalin',     metalMod: 0.90, crystalMod: 1.35, deutMod: 0.95, energyMod: 1.05, desc: 'Cadangan kristal padat untuk perisai dan riset.' },
  { id: 'oceanic',  name: 'Samudra',       metalMod: 0.90, crystalMod: 1.05, deutMod: 1.35, energyMod: 0.95, desc: 'Air berat melimpah, produksi Deuterium tinggi.' },
  { id: 'volcanic', name: 'Vulkanik',      metalMod: 1.25, crystalMod: 0.95, deutMod: 0.80, energyMod: 1.35, desc: 'Panas bumi ekstrem, energi dan logam sangat tinggi.' },
  { id: 'arid',     name: 'Gurun Kering',  metalMod: 1.10, crystalMod: 1.15, deutMod: 0.85, energyMod: 1.25, desc: 'Radiasi surya kuat dan mineral kristal bagus.' },
  { id: 'ice',      name: 'Es Beku',       metalMod: 0.85, crystalMod: 1.15, deutMod: 1.40, energyMod: 0.85, desc: 'Es Deuterium melimpah di orbit luar sistem.' },
];

// Semua bangunan dapat ditingkatkan tanpa batas level (Lv 1 -> tak terbatas)
const BUILDINGS = {
  command_center: {
    id: 'command_center',
    name: 'Pusat Komando',
    category: 'infra',
    baseCost: { metal: 120, crystal: 80, deut: 20 },
    costGrowth: 1.32,
    baseTime: 12,
    energyUse: 5,
    desc: 'Inti koloni (seperti Balai Kota). Mempercepat semua konstruksi (-4%/Lv) & membuka bangunan lanjutan.'
  },
  metal_mine: {
    id: 'metal_mine',
    name: 'Tambang Metal',
    category: 'ekonomi',
    baseCost: { metal: 60, crystal: 25, deut: 0 },
    costGrowth: 1.26,
    baseTime: 8,
    energyUse: 8,
    baseProd: 180, // per jam di Lv 1
    desc: 'Menghasilkan Metal secara terus-menerus setiap detik.'
  },
  crystal_mine: {
    id: 'crystal_mine',
    name: 'Ekstraktor Kristal',
    category: 'ekonomi',
    baseCost: { metal: 75, crystal: 40, deut: 0 },
    costGrowth: 1.27,
    baseTime: 10,
    energyUse: 10,
    baseProd: 130,
    desc: 'Menghasilkan Kristal untuk perisai, riset, dan elektronik kapal.'
  },
  deut_refinery: {
    id: 'deut_refinery',
    name: 'Kilang Deuterium',
    category: 'ekonomi',
    baseCost: { metal: 95, crystal: 60, deut: 0 },
    costGrowth: 1.28,
    baseTime: 12,
    energyUse: 14,
    baseProd: 85,
    desc: 'Menghasilkan Deuterium untuk bahan bakar armada dan kapal berat.'
  },
  fusion_reactor: {
    id: 'fusion_reactor',
    name: 'Reaktor Fusi',
    category: 'ekonomi',
    baseCost: { metal: 70, crystal: 45, deut: 0 },
    costGrowth: 1.24,
    baseTime: 9,
    energyUse: 0,
    baseEnergy: 38,
    desc: 'Menyuplai Energi planet. Jika Energi minus, efisiensi tambang turun.'
  },
  metal_vault: {
    id: 'metal_vault',
    name: 'Gudang Metal',
    category: 'gudang',
    baseCost: { metal: 90, crystal: 30, deut: 0 },
    costGrowth: 1.28,
    baseTime: 10,
    energyUse: 0,
    desc: 'Meningkatkan kapasitas simpan maksimum Metal di planet.'
  },
  crystal_vault: {
    id: 'crystal_vault',
    name: 'Gudang Kristal',
    category: 'gudang',
    baseCost: { metal: 80, crystal: 60, deut: 0 },
    costGrowth: 1.28,
    baseTime: 10,
    energyUse: 0,
    desc: 'Meningkatkan kapasitas simpan maksimum Kristal di planet.'
  },
  deut_tank: {
    id: 'deut_tank',
    name: 'Tangki Deuterium',
    category: 'gudang',
    baseCost: { metal: 90, crystal: 50, deut: 25 },
    costGrowth: 1.28,
    baseTime: 10,
    energyUse: 0,
    desc: 'Meningkatkan kapasitas simpan maksimum Deuterium di planet.'
  },
  shipyard: {
    id: 'shipyard',
    name: 'Galangan Kapal',
    category: 'militer',
    baseCost: { metal: 150, crystal: 90, deut: 40 },
    costGrowth: 1.32,
    baseTime: 14,
    energyUse: 10,
    req: { command_center: 1 },
    desc: 'Membangun armada tanpa batas dan mempercepat produksi kapal (-5%/Lv).'
  },
  research_lab: {
    id: 'research_lab',
    name: 'Laboratorium Riset',
    category: 'infra',
    baseCost: { metal: 140, crystal: 130, deut: 50 },
    costGrowth: 1.32,
    baseTime: 14,
    energyUse: 12,
    req: { command_center: 1 },
    desc: 'Membuka & mempercepat riset teknologi global (-5%/Lv).'
  },
  defense_grid: {
    id: 'defense_grid',
    name: 'Jaringan Pertahanan',
    category: 'militer',
    baseCost: { metal: 160, crystal: 110, deut: 45 },
    costGrowth: 1.32,
    baseTime: 14,
    energyUse: 12,
    req: { command_center: 1 },
    desc: 'Memperkuat seluruh turret pertahanan planet (+4% Hull/Shield/Damage per Lv) & membuka turret berat.'
  },
  shield_bunker: {
    id: 'shield_bunker',
    name: 'Bunker Perlindungan',
    category: 'gudang',
    baseCost: { metal: 130, crystal: 90, deut: 35 },
    costGrowth: 1.30,
    baseTime: 12,
    energyUse: 4,
    desc: 'Melindungi persentase sumber daya dari penjarahan (raid) musuh.'
  }
};

// Riset global (berlaku ke semua planet, tanpa batas level)
const RESEARCHES = {
  weapons: {
    id: 'weapons',
    name: 'Teknologi Senjata',
    baseCost: { metal: 180, crystal: 120, deut: 60 },
    costGrowth: 1.34,
    baseTime: 18,
    reqLab: 1,
    desc: '+5% Damage untuk semua kapal dan pertahanan planet per level.'
  },
  shields: {
    id: 'shields',
    name: 'Teknologi Perisai',
    baseCost: { metal: 140, crystal: 190, deut: 60 },
    costGrowth: 1.34,
    baseTime: 18,
    reqLab: 1,
    desc: '+5% Shield untuk semua kapal dan pertahanan planet per level.'
  },
  hull_armor: {
    id: 'hull_armor',
    name: 'Teknologi Lambung',
    baseCost: { metal: 210, crystal: 100, deut: 50 },
    costGrowth: 1.34,
    baseTime: 18,
    reqLab: 1,
    desc: '+5% Hull untuk semua kapal dan pertahanan planet per level.'
  },
  hyperdrive: {
    id: 'hyperdrive',
    name: 'Mesin Hiperruang',
    baseCost: { metal: 160, crystal: 160, deut: 140 },
    costGrowth: 1.35,
    baseTime: 20,
    reqLab: 1,
    desc: '+8% kecepatan tempuh armada per level.'
  },
  cargo_tech: {
    id: 'cargo_tech',
    name: 'Teknologi Kargo',
    baseCost: { metal: 150, crystal: 110, deut: 70 },
    costGrowth: 1.32,
    baseTime: 16,
    reqLab: 1,
    desc: '+10% kapasitas angkut loot & logistik armada per level.'
  },
  colonization: {
    id: 'colonization',
    name: 'Astro-Kolonisasi',
    baseCost: { metal: 200, crystal: 200, deut: 150 },
    costGrowth: 1.38,
    baseTime: 22,
    reqLab: 2,
    desc: 'Membuka Kapal Koloni & +4% output tambang di seluruh koloni per level.'
  },
  espionage: {
    id: 'espionage',
    name: 'Teknologi Intelijen',
    baseCost: { metal: 120, crystal: 180, deut: 80 },
    costGrowth: 1.34,
    baseTime: 15,
    reqLab: 1,
    desc: 'Meningkatkan akurasi pengintaian & pertahanan anti-mata-mata.'
  },
  energy_tech: {
    id: 'energy_tech',
    name: 'Teknologi Energi',
    baseCost: { metal: 130, crystal: 170, deut: 70 },
    costGrowth: 1.33,
    baseTime: 16,
    reqLab: 1,
    desc: '+6% produksi Energi di seluruh planet per level.'
  }
};

// ============================================================
// 18 VERSI KAPAL - STAT HULL, SHIELD, DAMAGE STRICTLY 5 - 900
// Terinspirasi Astro Empires & Orbitarion, tanpa batas jumlah
// ============================================================
const SHIPS = {
  recon_probe: {
    id: 'recon_probe',
    name: 'Probe Pengintai',
    cls: 'Utilitas',
    hull: 5, shield: 5, damage: 5,
    speed: 95, cargo: 10,
    cost: { metal: 25, crystal: 35, deut: 10 },
    buildTime: 3,
    req: { shipyard: 1 },
    desc: 'Wahana intai super cepat untuk memata-matai planet target.'
  },
  fighter_mk1: {
    id: 'fighter_mk1',
    name: 'Fighter Mk.I',
    cls: 'Fighter',
    hull: 10, shield: 5, damage: 8,
    speed: 82, cargo: 25,
    cost: { metal: 45, crystal: 15, deut: 5 },
    buildTime: 4,
    req: { shipyard: 1 },
    desc: 'Pesawat tempur ringan murah, efektif diproduksi massal sebagai tameng.'
  },
  interceptor: {
    id: 'interceptor',
    name: 'Viper Interceptor',
    cls: 'Fighter',
    hull: 16, shield: 12, damage: 18,
    speed: 88, cargo: 30,
    cost: { metal: 75, crystal: 35, deut: 15 },
    buildTime: 5,
    req: { shipyard: 2 },
    desc: 'Pencegat berkecepatan tinggi dengan daya tembak cepat.'
  },
  heavy_fighter: {
    id: 'heavy_fighter',
    name: 'Heavy Fighter',
    cls: 'Fighter',
    hull: 28, shield: 18, damage: 26,
    speed: 74, cargo: 50,
    cost: { metal: 120, crystal: 60, deut: 25 },
    buildTime: 7,
    req: { shipyard: 3 },
    desc: 'Fighter lapis baja tebal untuk pertempuran jarak dekat berkepanjangan.'
  },
  bomber: {
    id: 'bomber',
    name: 'Torpedo Bomber',
    cls: 'Serbu',
    hull: 35, shield: 22, damage: 58,
    speed: 62, cargo: 60,
    cost: { metal: 165, crystal: 95, deut: 55 },
    buildTime: 9,
    req: { shipyard: 4 },
    desc: 'Pengebom torpedo plasma, sangat mematikan terhadap pertahanan dan kapal besar.'
  },
  corvette: {
    id: 'corvette',
    name: 'Strike Corvette',
    cls: 'Escort',
    hull: 55, shield: 40, damage: 46,
    speed: 70, cargo: 140,
    cost: { metal: 220, crystal: 120, deut: 50 },
    buildTime: 10,
    req: { shipyard: 3 },
    desc: 'Kapal pengawal serbaguna yang cepat dan cukup tangguh untuk raid awal.'
  },
  gunship: {
    id: 'gunship',
    name: 'Rail Gunship',
    cls: 'Escort',
    hull: 70, shield: 38, damage: 78,
    speed: 64, cargo: 120,
    cost: { metal: 310, crystal: 150, deut: 80 },
    buildTime: 12,
    req: { shipyard: 5 },
    desc: 'Meriam rel berkecepatan tinggi dengan damage besar di kelas escort.'
  },
  frigate: {
    id: 'frigate',
    name: 'Aegis Frigate',
    cls: 'Escort',
    hull: 110, shield: 95, damage: 72,
    speed: 56, cargo: 280,
    cost: { metal: 420, crystal: 260, deut: 100 },
    buildTime: 15,
    req: { shipyard: 5 },
    desc: 'Frigat berperisai tebal, cocok menahan gempuran garis depan.'
  },
  destroyer: {
    id: 'destroyer',
    name: 'Nova Destroyer',
    cls: 'Destroyer',
    hull: 155, shield: 85, damage: 145,
    speed: 52, cargo: 380,
    cost: { metal: 620, crystal: 340, deut: 170 },
    buildTime: 18,
    req: { shipyard: 6 },
    desc: 'Perusak serbu dengan meriam baterai ganda penghancur armada kecil & sedang.'
  },
  ion_cruiser: {
    id: 'ion_cruiser',
    name: 'Ion Cruiser',
    cls: 'Cruiser',
    hull: 215, shield: 195, damage: 140,
    speed: 46, cargo: 650,
    cost: { metal: 860, crystal: 620, deut: 240 },
    buildTime: 22,
    req: { shipyard: 7 },
    desc: 'Penjelajah berteknologi ion dengan perisai sangat kuat.'
  },
  heavy_cruiser: {
    id: 'heavy_cruiser',
    name: 'Vanguard Cruiser',
    cls: 'Cruiser',
    hull: 285, shield: 165, damage: 215,
    speed: 44, cargo: 850,
    cost: { metal: 1180, crystal: 680, deut: 330 },
    buildTime: 26,
    req: { shipyard: 8 },
    desc: 'Tulang punggung armada menengah dengan keseimbangan lambung dan senjata.'
  },
  battlecruiser: {
    id: 'battlecruiser',
    name: 'Tempest Battlecruiser',
    cls: 'Capital',
    hull: 380, shield: 285, damage: 315,
    speed: 40, cargo: 1250,
    cost: { metal: 1750, crystal: 1150, deut: 540 },
    buildTime: 34,
    req: { shipyard: 9 },
    desc: 'Pemburu kapal kapital cepat dengan daya tembus tinggi.'
  },
  carrier: {
    id: 'carrier',
    name: 'Bastion Carrier',
    cls: 'Capital',
    hull: 485, shield: 365, damage: 225,
    speed: 34, cargo: 3600,
    cost: { metal: 2300, crystal: 1550, deut: 720 },
    buildTime: 40,
    req: { shipyard: 10 },
    desc: 'Kapal induk raksasa berdaya angkut loot besar dan lambung sangat tebal.'
  },
  battleship: {
    id: 'battleship',
    name: 'Sovereign Battleship',
    cls: 'Capital',
    hull: 565, shield: 430, damage: 485,
    speed: 32, cargo: 2100,
    cost: { metal: 3100, crystal: 2050, deut: 1020 },
    buildTime: 48,
    req: { shipyard: 11 },
    desc: 'Kapal tempur garis utama dengan meriam berat penghancur pertahanan.'
  },
  dreadnought: {
    id: 'dreadnought',
    name: 'Oblivion Dreadnought',
    cls: 'Super-Capital',
    hull: 740, shield: 590, damage: 675,
    speed: 26, cargo: 3200,
    cost: { metal: 4900, crystal: 3350, deut: 1750 },
    buildTime: 65,
    req: { shipyard: 13 },
    desc: 'Kapal perang super-berat dengan daya gempur destruktif.'
  },
  titan: {
    id: 'titan',
    name: 'Apex Titan',
    cls: 'Super-Capital',
    hull: 900, shield: 820, damage: 890,
    speed: 20, cargo: 5200,
    cost: { metal: 7800, crystal: 5600, deut: 3100 },
    buildTime: 90,
    req: { shipyard: 15 },
    desc: 'Puncak rekayasa armada luar angkasa (Skala maks 900). Benteng terbang mutlak.'
  },
  cargo_ship: {
    id: 'cargo_ship',
    name: 'Kapal Kargo Berat',
    cls: 'Logistik',
    hull: 60, shield: 45, damage: 5,
    speed: 58, cargo: 6500,
    cost: { metal: 260, crystal: 140, deut: 60 },
    buildTime: 10,
    req: { shipyard: 2 },
    desc: 'Mengangkut ribuan sumber daya antar koloni atau membawa pulang rampasan raid.'
  },
  colony_ship: {
    id: 'colony_ship',
    name: 'Kapal Koloni',
    cls: 'Kolonisasi',
    hull: 120, shield: 80, damage: 5,
    speed: 45, cargo: 1500,
    cost: { metal: 650, crystal: 500, deut: 300 },
    buildTime: 25,
    req: { shipyard: 3, colonization: 1 },
    desc: 'Dipakai untuk mengolonisasi planet kosong di dalam sistem bintangmu.'
  }
};

// ============================================================
// PERTAHANAN PLANET (Gaya COC + Astro Empires, Stat 5 - 900)
// Dapat dibangun tanpa batas jumlah
// ============================================================
const DEFENSES = {
  laser_battery: {
    id: 'laser_battery',
    name: 'Baterai Laser',
    hull: 22, shield: 10, damage: 15,
    cost: { metal: 60, crystal: 25, deut: 0 },
    buildTime: 4,
    req: { defense_grid: 1 },
    desc: 'Turret pertahanan murah untuk menangkis gerombolan Fighter.'
  },
  ion_cannon: {
    id: 'ion_cannon',
    name: 'Meriam Ion',
    hull: 65, shield: 55, damage: 38,
    cost: { metal: 140, crystal: 110, deut: 25 },
    buildTime: 8,
    req: { defense_grid: 2 },
    desc: 'Turret berperisai solid untuk melumpuhkan kapal escort & cruiser.'
  },
  plasma_turret: {
    id: 'plasma_turret',
    name: 'Turret Plasma',
    hull: 160, shield: 95, damage: 120,
    cost: { metal: 360, crystal: 240, deut: 95 },
    buildTime: 14,
    req: { defense_grid: 4 },
    desc: 'Meriam plasma berat dengan daya hancur tinggi terhadap kapal besar.'
  },
  orbital_railgun: {
    id: 'orbital_railgun',
    name: 'Meriam Rel Orbital',
    hull: 390, shield: 220, damage: 310,
    cost: { metal: 950, crystal: 620, deut: 310 },
    buildTime: 24,
    req: { defense_grid: 7 },
    desc: 'Artileri orbital jarak jauh penghancur Battleship dan Dreadnought.'
  },
  shield_dome: {
    id: 'shield_dome',
    name: 'Kubah Perisai Planet',
    hull: 680, shield: 860, damage: 30,
    cost: { metal: 1800, crystal: 1950, deut: 650 },
    buildTime: 35,
    req: { defense_grid: 9 },
    desc: 'Benteng perisai planet raksasa yang menyerap tembakan armada penyerang.'
  }
};

// ============================================================
// FORMULA PERTUMBUHAN LEVEL TAK TERBATAS
// ============================================================

function getBuildingCost(buildingId, currentLevel) {
  const b = BUILDINGS[buildingId];
  const nextLv = currentLevel + 1;
  // Skala halus: base * nextLv * growth^(nextLv - 1) dibatasi agar tetap progresif hingga Lv ratusan
  const mult = Math.pow(b.costGrowth, currentLevel) * (1 + currentLevel * 0.08);
  return {
    metal: Math.floor(b.baseCost.metal * mult),
    crystal: Math.floor(b.baseCost.crystal * mult),
    deut: Math.floor(b.baseCost.deut * mult),
  };
}

function getBuildingTime(buildingId, currentLevel, commandCenterLevel) {
  const b = BUILDINGS[buildingId];
  const raw = b.baseTime * Math.pow(1.20, currentLevel) * (1 + currentLevel * 0.12);
  const speedFactor = 1 / (1 + commandCenterLevel * 0.06);
  return Math.max(3, Math.floor(raw * speedFactor));
}

function getResearchCost(researchId, currentLevel) {
  const r = RESEARCHES[researchId];
  const mult = Math.pow(r.costGrowth, currentLevel) * (1 + currentLevel * 0.10);
  return {
    metal: Math.floor(r.baseCost.metal * mult),
    crystal: Math.floor(r.baseCost.crystal * mult),
    deut: Math.floor(r.baseCost.deut * mult),
  };
}

function getResearchTime(researchId, currentLevel, labLevel) {
  const r = RESEARCHES[researchId];
  const raw = r.baseTime * Math.pow(1.22, currentLevel) * (1 + currentLevel * 0.12);
  const speedFactor = 1 / (1 + Math.max(0, labLevel - 1) * 0.08);
  return Math.max(5, Math.floor(raw * speedFactor));
}

function getShipBuildTime(shipId, shipyardLevel) {
  const s = SHIPS[shipId];
  const speedFactor = 1 / (1 + Math.max(0, shipyardLevel - 1) * 0.07);
  return Math.max(1, Math.floor(s.buildTime * speedFactor));
}

function getDefenseBuildTime(defId, defenseGridLevel) {
  const d = DEFENSES[defId];
  const speedFactor = 1 / (1 + Math.max(0, defenseGridLevel - 1) * 0.07);
  return Math.max(1, Math.floor(d.buildTime * speedFactor));
}

function getStorageCapacity(vaultLevel) {
  // Base 5.000 di Lv 0, naik terus tanpa batas
  return Math.floor(5000 * Math.pow(1.42, vaultLevel) + vaultLevel * 2500);
}

function getBunkerProtectionPct(bunkerLevel) {
  // Melindungi hingga maksimal 70% dari sumber daya (kurva asimtotik halus)
  if (bunkerLevel <= 0) return 0;
  return Math.min(0.70, 1 - (1 / (1 + bunkerLevel * 0.14)));
}

function getEnergyProduction(reactorLevel, planetTypeId, energyTechLevel) {
  const pType = PLANET_TYPES.find(p => p.id === planetTypeId) || PLANET_TYPES[0];
  const base = 40 + (reactorLevel > 0 ? BUILDINGS.fusion_reactor.baseEnergy * reactorLevel * Math.pow(1.14, reactorLevel) : 0);
  return Math.floor(base * pType.energyMod * (1 + energyTechLevel * 0.06));
}

function getEnergyConsumption(buildingsObj) {
  let total = 0;
  for (const [id, lv] of Object.entries(buildingsObj)) {
    const b = BUILDINGS[id];
    if (b && b.energyUse > 0 && lv > 0) {
      total += Math.floor(b.energyUse * lv * Math.pow(1.10, lv - 1));
    }
  }
  return total;
}

function getMineProductionPerHour(buildingId, level, planetMod, efficiency, commanderLevel, colTechLevel) {
  const b = BUILDINGS[buildingId];
  const basePassive = buildingId === 'metal_mine' ? 90 : buildingId === 'crystal_mine' ? 60 : 30;
  if (level <= 0) return Math.floor(basePassive * planetMod);
  const mineOut = b.baseProd * level * Math.pow(1.16, level - 1);
  const cmdBonus = 1 + commanderLevel * 0.01;
  const colBonus = 1 + colTechLevel * 0.04;
  return Math.floor((basePassive + mineOut * efficiency) * planetMod * cmdBonus * colBonus);
}

// Level Komandan tanpa batas: XP naik kuadratik ringan agar terus tumbuh selamanya
function xpRequiredForLevel(level) {
  return Math.floor(100 * Math.pow(level, 1.45));
}

function computeLevelFromXp(totalXp) {
  let lv = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (true) {
    const need = xpRequiredForLevel(lv);
    if (remaining >= need) {
      remaining -= need;
      lv++;
    } else {
      return { level: lv, currentXp: remaining, nextXp: need };
    }
  }
}

module.exports = {
  PLANET_TYPES,
  BUILDINGS,
  RESEARCHES,
  SHIPS,
  DEFENSES,
  getBuildingCost,
  getBuildingTime,
  getResearchCost,
  getResearchTime,
  getShipBuildTime,
  getDefenseBuildTime,
  getStorageCapacity,
  getBunkerProtectionPct,
  getEnergyProduction,
  getEnergyConsumption,
  getMineProductionPerHour,
  xpRequiredForLevel,
  computeLevelFromXp,
};

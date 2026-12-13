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
  },

  // ============================================================
  // 7 KAPAL BARU: ALIEN THE VOID (Harus kumpul Blueprint + Riset Antimateri)
  // Stat tetap pada skala 5 - 900, produksi menggunakan Antimateri
  // ============================================================
  void_wisp: {
    id: 'void_wisp',
    name: 'Void Wisp',
    cls: 'The Void · Interceptor',
    isVoid: true,
    hull: 24, shield: 30, damage: 28,
    speed: 92, cargo: 45,
    cost: { metal: 90, crystal: 80, deut: 30, antimatter: 12 },
    buildTime: 6,
    req: { shipyard: 2 },
    blueprintReq: 2,
    researchAntimatter: 150,
    desc: 'Pencegat fase The Void berkecepatan ekstrem dengan perisai energi gelap.'
  },
  void_stalker: {
    id: 'void_stalker',
    name: 'Void Stalker',
    cls: 'The Void · Strike',
    isVoid: true,
    hull: 62, shield: 70, damage: 78,
    speed: 78, cargo: 110,
    cost: { metal: 240, crystal: 210, deut: 85, antimatter: 28 },
    buildTime: 11,
    req: { shipyard: 4 },
    blueprintReq: 3,
    researchAntimatter: 300,
    desc: 'Pemburu senyap The Void dengan daya serang tajam terhadap kapal escort.'
  },
  void_reaver: {
    id: 'void_reaver',
    name: 'Void Reaver',
    cls: 'The Void · Destroyer',
    isVoid: true,
    hull: 165, shield: 185, damage: 195,
    speed: 58, cargo: 450,
    cost: { metal: 680, crystal: 540, deut: 220, antimatter: 65 },
    buildTime: 19,
    req: { shipyard: 6 },
    blueprintReq: 4,
    researchAntimatter: 550,
    desc: 'Perusak dimensi dengan meriam antimateri penghancur barisan depan.'
  },
  void_phantom: {
    id: 'void_phantom',
    name: 'Void Phantom',
    cls: 'The Void · Cruiser',
    isVoid: true,
    hull: 310, shield: 360, damage: 290,
    speed: 48, cargo: 980,
    cost: { metal: 1350, crystal: 1150, deut: 460, antimatter: 130 },
    buildTime: 28,
    req: { shipyard: 8 },
    blueprintReq: 5,
    researchAntimatter: 900,
    desc: 'Penjelajah cincin fase The Void dengan perisai sangat tebal.'
  },
  void_harbinger: {
    id: 'void_harbinger',
    name: 'Void Harbinger',
    cls: 'The Void · Battlecruiser',
    isVoid: true,
    hull: 470, shield: 520, damage: 495,
    speed: 38, cargo: 1850,
    cost: { metal: 2400, crystal: 1950, deut: 880, antimatter: 240 },
    buildTime: 40,
    req: { shipyard: 10 },
    blueprintReq: 6,
    researchAntimatter: 1400,
    desc: 'Kapal perang kapital The Void pembawa pancaran sinar singularitas.'
  },
  void_eclipse: {
    id: 'void_eclipse',
    name: 'Void Eclipse',
    cls: 'The Void · Dreadnought',
    isVoid: true,
    hull: 710, shield: 760, damage: 745,
    speed: 28, cargo: 3500,
    cost: { metal: 4600, crystal: 3800, deut: 1800, antimatter: 480 },
    buildTime: 62,
    req: { shipyard: 12 },
    blueprintReq: 8,
    researchAntimatter: 2200,
    desc: 'Dreadnought gerhana kosmik yang mampu meremukkan armada besar.'
  },
  void_oblivion_ark: {
    id: 'void_oblivion_ark',
    name: 'Void Sovereign',
    cls: 'The Void · Apex',
    isVoid: true,
    hull: 900, shield: 900, damage: 900,
    speed: 24, cargo: 6000,
    cost: { metal: 7500, crystal: 6400, deut: 3200, antimatter: 850 },
    buildTime: 85,
    req: { shipyard: 14 },
    blueprintReq: 10,
    researchAntimatter: 3500,
    desc: 'Entitas perang puncak The Void (900/900/900). Puncak teknologi antimateri galaksi.'
  }
};

const VOID_SHIP_IDS = [
  'void_wisp', 'void_stalker', 'void_reaver', 'void_phantom',
  'void_harbinger', 'void_eclipse', 'void_oblivion_ark'
];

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

// ============================================================
// CONQUER THE GALAXY — PETA PENAKLUKAN GALAKSI (ALA STARFRONT)
// Awalan semua titik dikuasai NPC: Pirate, Imperium Biasa, & Alien The Void
// ============================================================
const MAX_GARRISON_PER_PLAYER = 50000;

const CONQUEST_NPC_FACTIONS = {
  empire: {
    id: 'empire',
    name: 'Imperium Galaksi',
    rgb: [68, 165, 240],
    desc: 'Kekaisaran bintang reguler dengan armada disiplin di sektor utara.'
  },
  pirate: {
    id: 'pirate',
    name: 'Pirate Syndicate',
    rgb: [224, 92, 118],
    desc: 'Koalisi bajak laut sektor barat daya. Cocok sebagai target penaklukan awal.'
  },
  void: {
    id: 'void',
    name: 'Alien The Void',
    rgb: [158, 102, 245],
    desc: 'Entitas alien The Void di sektor tenggara. Sumber utama Antimateri & Blueprint Kapal Void.'
  }
};

const CONQUEST_MAP_META = {
  width: 1300,
  height: 860,
  bubbleRadius: 78,
};

// 60 Titik Strategis tak beraturan pada kanvas 1300x860 (klaster rapat, jalur sedang, & celah organik)
const CONQUEST_SECTORS = [
  // Wilayah Utara — Imperium Galaksi (21 titik: S01 - S21)
  { id: 'S01', name: 'Orion Gate',         x: 195, y: 205, npc: 'empire', tier: 2, creditsPerDay: 160, antimatterPerDay: 22, voidDrops: [] },
  { id: 'S02', name: 'Orion Twin-A',       x: 238, y: 174, npc: 'empire', tier: 2, creditsPerDay: 165, antimatterPerDay: 24, voidDrops: [] },
  { id: 'S03', name: 'Orion Prime',        x: 298, y: 145, npc: 'empire', tier: 3, creditsPerDay: 230, antimatterPerDay: 38, voidDrops: [] },
  { id: 'S04', name: 'Lyra Watch',         x: 288, y: 235, npc: 'empire', tier: 2, creditsPerDay: 185, antimatterPerDay: 28, voidDrops: [] },
  { id: 'S05', name: 'Aquila Drift',       x: 385, y: 112, npc: 'empire', tier: 3, creditsPerDay: 225, antimatterPerDay: 36, voidDrops: [] },
  { id: 'S06', name: 'Aquila Beacon',      x: 424, y: 146, npc: 'empire', tier: 3, creditsPerDay: 235, antimatterPerDay: 38, voidDrops: [] },
  { id: 'S07', name: 'Cygnus Relay',       x: 472, y: 198, npc: 'empire', tier: 3, creditsPerDay: 250, antimatterPerDay: 42, voidDrops: [] },
  { id: 'S08', name: 'Arcturus Hub',       x: 378, y: 256, npc: 'empire', tier: 2, creditsPerDay: 195, antimatterPerDay: 30, voidDrops: [] },
  { id: 'S09', name: 'Aegis Nexus',        x: 476, y: 292, npc: 'empire', tier: 3, creditsPerDay: 270, antimatterPerDay: 48, voidDrops: [] },
  { id: 'S10', name: 'Helios Bastion',     x: 562, y: 115, npc: 'empire', tier: 4, creditsPerDay: 315, antimatterPerDay: 55, voidDrops: [] },
  { id: 'S11', name: 'Helios Spire',       x: 610, y: 150, npc: 'empire', tier: 4, creditsPerDay: 325, antimatterPerDay: 58, voidDrops: [] },
  { id: 'S12', name: 'Solari Core',        x: 598, y: 238, npc: 'empire', tier: 3, creditsPerDay: 280, antimatterPerDay: 48, voidDrops: [] },
  { id: 'S13', name: 'Vanguard Point',     x: 558, y: 348, npc: 'empire', tier: 3, creditsPerDay: 265, antimatterPerDay: 45, voidDrops: [] },
  { id: 'S14', name: 'Polaris Gate',       x: 735, y: 128, npc: 'empire', tier: 4, creditsPerDay: 330, antimatterPerDay: 60, voidDrops: [] },
  { id: 'S15', name: 'Polaris Citadel',    x: 778, y: 162, npc: 'empire', tier: 4, creditsPerDay: 360, antimatterPerDay: 68, voidDrops: [] },
  { id: 'S16', name: 'Regulus Vault',      x: 718, y: 248, npc: 'empire', tier: 3, creditsPerDay: 275, antimatterPerDay: 48, voidDrops: [] },
  { id: 'S17', name: 'Cassiopeia Reach',   x: 888, y: 132, npc: 'empire', tier: 4, creditsPerDay: 340, antimatterPerDay: 62, voidDrops: [] },
  { id: 'S18', name: 'Centauri Bastion',   x: 978, y: 185, npc: 'empire', tier: 4, creditsPerDay: 350, antimatterPerDay: 65, voidDrops: [] },
  { id: 'S19', name: 'Dawn Frontier',      x: 858, y: 236, npc: 'empire', tier: 3, creditsPerDay: 260, antimatterPerDay: 44, voidDrops: [] },
  { id: 'S20', name: 'Hyperion Crown',     x: 1055, y: 125, npc: 'empire', tier: 4, creditsPerDay: 375, antimatterPerDay: 72, voidDrops: [] },
  { id: 'S21', name: 'North Star Outpost', x: 662, y: 82,  npc: 'empire', tier: 3, creditsPerDay: 260, antimatterPerDay: 44, voidDrops: [] },

  // Wilayah Barat Daya — Pirate Syndicate (20 titik: S22 - S41, ramah pemula)
  { id: 'S22', name: 'Vega Outpost',       x: 158, y: 315, npc: 'pirate', tier: 1, creditsPerDay: 115, antimatterPerDay: 16, voidDrops: [] },
  { id: 'S23', name: 'Korsair Den',        x: 205, y: 336, npc: 'pirate', tier: 1, creditsPerDay: 125, antimatterPerDay: 18, voidDrops: [] },
  { id: 'S24', name: 'Scrapyard Belt',     x: 115, y: 402, npc: 'pirate', tier: 1, creditsPerDay: 120, antimatterPerDay: 18, voidDrops: [] },
  { id: 'S25', name: 'Red Nebula',         x: 312, y: 332, npc: 'pirate', tier: 2, creditsPerDay: 170, antimatterPerDay: 26, voidDrops: [] },
  { id: 'S26', name: 'Raider Cross',       x: 398, y: 354, npc: 'pirate', tier: 2, creditsPerDay: 180, antimatterPerDay: 28, voidDrops: [] },
  { id: 'S27', name: 'Rust Haven',         x: 168, y: 486, npc: 'pirate', tier: 1, creditsPerDay: 130, antimatterPerDay: 20, voidDrops: [] },
  { id: 'S28', name: 'Iron Shoal',         x: 122, y: 562, npc: 'pirate', tier: 1, creditsPerDay: 125, antimatterPerDay: 18, voidDrops: [] },
  { id: 'S29', name: 'Crimson Spur',       x: 458, y: 418, npc: 'pirate', tier: 2, creditsPerDay: 195, antimatterPerDay: 32, voidDrops: [] },
  { id: 'S30', name: 'Bloodwake',          x: 422, y: 492, npc: 'pirate', tier: 2, creditsPerDay: 205, antimatterPerDay: 34, voidDrops: [] },
  { id: 'S31', name: 'Smuggler Rift',      x: 208, y: 625, npc: 'pirate', tier: 1, creditsPerDay: 135, antimatterPerDay: 20, voidDrops: [] },
  { id: 'S32', name: 'Vega Union Hub',     x: 286, y: 598, npc: 'pirate', tier: 2, creditsPerDay: 210, antimatterPerDay: 34, voidDrops: [] },
  { id: 'S33', name: 'Deadman Anchor',     x: 348, y: 572, npc: 'pirate', tier: 2, creditsPerDay: 190, antimatterPerDay: 30, voidDrops: [] },
  { id: 'S34', name: 'Shadow Dock',        x: 508, y: 522, npc: 'pirate', tier: 2, creditsPerDay: 215, antimatterPerDay: 36, voidDrops: [] },
  { id: 'S35', name: 'Dusk Haven',         x: 172, y: 722, npc: 'pirate', tier: 1, creditsPerDay: 130, antimatterPerDay: 20, voidDrops: [] },
  { id: 'S36', name: 'Corsair Reef',       x: 256, y: 745, npc: 'pirate', tier: 2, creditsPerDay: 175, antimatterPerDay: 26, voidDrops: [] },
  { id: 'S37', name: 'Black Market',       x: 348, y: 695, npc: 'pirate', tier: 2, creditsPerDay: 225, antimatterPerDay: 36, voidDrops: [] },
  { id: 'S38', name: 'Outlaw Crown',       x: 432, y: 735, npc: 'pirate', tier: 2, creditsPerDay: 210, antimatterPerDay: 34, voidDrops: [] },
  { id: 'S39', name: 'Asher Rim',          x: 518, y: 645, npc: 'pirate', tier: 2, creditsPerDay: 200, antimatterPerDay: 32, voidDrops: [] },
  { id: 'S40', name: 'Freebooter Drift',   x: 225, y: 678, npc: 'pirate', tier: 1, creditsPerDay: 140, antimatterPerDay: 22, voidDrops: [] },
  { id: 'S41', name: 'Scarlet Fringe',     x: 92,  y: 668, npc: 'pirate', tier: 1, creditsPerDay: 135, antimatterPerDay: 20, voidDrops: [] },

  // Wilayah Tenggara — Alien The Void (19 titik: S42 - S60, penghasil Antimateri & Blueprint 7 Kapal Void)
  { id: 'S42', name: 'Void Fringe',        x: 645, y: 382, npc: 'void',   tier: 2, creditsPerDay: 200, antimatterPerDay: 90,  voidDrops: ['void_wisp', 'void_stalker'] },
  { id: 'S43', name: 'Rift Threshold',     x: 728, y: 352, npc: 'void',   tier: 2, creditsPerDay: 215, antimatterPerDay: 105, voidDrops: ['void_wisp', 'void_stalker'] },
  { id: 'S44', name: 'Whisper Rift',       x: 825, y: 332, npc: 'void',   tier: 3, creditsPerDay: 245, antimatterPerDay: 120, voidDrops: ['void_wisp', 'void_stalker', 'void_reaver'] },
  { id: 'S45', name: 'Shadow Spire',       x: 958, y: 298, npc: 'void',   tier: 3, creditsPerDay: 265, antimatterPerDay: 135, voidDrops: ['void_stalker', 'void_reaver'] },
  { id: 'S46', name: 'Umbra Reach',        x: 1042, y: 272, npc: 'void',  tier: 3, creditsPerDay: 280, antimatterPerDay: 145, voidDrops: ['void_stalker', 'void_reaver', 'void_phantom'] },
  { id: 'S47', name: 'Altair Gate',        x: 622, y: 478, npc: 'void',   tier: 3, creditsPerDay: 255, antimatterPerDay: 130, voidDrops: ['void_wisp', 'void_reaver'] },
  { id: 'S48', name: 'Nether Spire',       x: 702, y: 455, npc: 'void',   tier: 3, creditsPerDay: 270, antimatterPerDay: 145, voidDrops: ['void_stalker', 'void_reaver', 'void_phantom'] },
  { id: 'S49', name: 'Phantom Veil',       x: 765, y: 496, npc: 'void',   tier: 4, creditsPerDay: 300, antimatterPerDay: 165, voidDrops: ['void_reaver', 'void_phantom'] },
  { id: 'S50', name: 'Dark Conduit',       x: 1012, y: 378, npc: 'void',  tier: 4, creditsPerDay: 315, antimatterPerDay: 175, voidDrops: ['void_reaver', 'void_phantom', 'void_harbinger'] },
  { id: 'S51', name: 'Obsidian Rift',      x: 1112, y: 405, npc: 'void',  tier: 4, creditsPerDay: 335, antimatterPerDay: 190, voidDrops: ['void_phantom', 'void_harbinger'] },
  { id: 'S52', name: 'Altair Abyss',       x: 642, y: 595, npc: 'void',   tier: 4, creditsPerDay: 320, antimatterPerDay: 180, voidDrops: ['void_reaver', 'void_phantom', 'void_harbinger'] },
  { id: 'S53', name: 'Eclipse Maw',        x: 742, y: 612, npc: 'void',   tier: 4, creditsPerDay: 350, antimatterPerDay: 205, voidDrops: ['void_phantom', 'void_harbinger', 'void_eclipse'] },
  { id: 'S54', name: 'Singularity Rim',    x: 878, y: 562, npc: 'void',   tier: 5, creditsPerDay: 385, antimatterPerDay: 225, voidDrops: ['void_harbinger', 'void_eclipse'] },
  { id: 'S55', name: 'Null Horizon',       x: 1015, y: 515, npc: 'void',  tier: 5, creditsPerDay: 410, antimatterPerDay: 245, voidDrops: ['void_harbinger', 'void_eclipse', 'void_oblivion_ark'] },
  { id: 'S56', name: 'Abyssal Throne',     x: 705, y: 728, npc: 'void',   tier: 5, creditsPerDay: 420, antimatterPerDay: 255, voidDrops: ['void_harbinger', 'void_eclipse', 'void_oblivion_ark'] },
  { id: 'S57', name: 'Event Horizon',      x: 832, y: 715, npc: 'void',   tier: 5, creditsPerDay: 445, antimatterPerDay: 275, voidDrops: ['void_eclipse', 'void_oblivion_ark'] },
  { id: 'S58', name: 'The Void Core',      x: 942, y: 668, npc: 'void',   tier: 6, creditsPerDay: 520, antimatterPerDay: 340, voidDrops: ['void_eclipse', 'void_oblivion_ark'] },
  { id: 'S59', name: 'Rift Singularity',   x: 1095, y: 585, npc: 'void',  tier: 5, creditsPerDay: 430, antimatterPerDay: 265, voidDrops: ['void_eclipse', 'void_oblivion_ark'] },
  { id: 'S60', name: 'Outer Anomaly',      x: 1175, y: 315, npc: 'void',  tier: 4, creditsPerDay: 345, antimatterPerDay: 195, voidDrops: ['void_phantom', 'void_harbinger'] },
];

// Jalur konstelasi bintang planar (Gabriel Graph, bersih tanpa garis silang kusut)
const CONQUEST_EDGES = (() => {
  const out = [];
  for (let i = 0; i < CONQUEST_SECTORS.length; i++) {
    for (let j = i + 1; j < CONQUEST_SECTORS.length; j++) {
      const a = CONQUEST_SECTORS[i];
      const b = CONQUEST_SECTORS[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 190) continue;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const r2 = (d * 0.5) * (d * 0.5);
      let ok = true;
      for (let k = 0; k < CONQUEST_SECTORS.length; k++) {
        if (k === i || k === j) continue;
        const c = CONQUEST_SECTORS[k];
        if ((c.x - mx) * (c.x - mx) + (c.y - my) * (c.y - my) < r2 - 1) {
          ok = false;
          break;
        }
      }
      if (ok) out.push([a.id, b.id]);
    }
  }
  return out;
})();

// ============================================================
// TOKO CEPAT (SHOP) MENGGUNAKAN KREDIT — INSTAN TANPA WAKTU
// 100% NON-P2W: Kredit hanya didapat dari penaklukan galaksi!
// ============================================================
const SHOP_MATERIAL_PACKS = [
  { id: 'metal_s',   name: 'Kontainer Metal Kecil',    credits: 20,  metal: 2500,   crystal: 0,      deut: 0 },
  { id: 'metal_m',   name: 'Kargo Metal Besar',        credits: 150, metal: 25000,  crystal: 0,      deut: 0 },
  { id: 'crystal_s', name: 'Kontainer Kristal Kecil',  credits: 25,  metal: 0,      crystal: 2000,   deut: 0 },
  { id: 'crystal_m', name: 'Kargo Kristal Besar',      credits: 180, metal: 0,      crystal: 20000,  deut: 0 },
  { id: 'deut_s',    name: 'Tangki Deuterium Kecil',   credits: 25,  metal: 0,      crystal: 0,      deut: 1500 },
  { id: 'deut_m',    name: 'Tangki Deuterium Besar',   credits: 180, metal: 0,      crystal: 0,      deut: 15000 },
  { id: 'combo_s',   name: 'Paket Logistik Koloni',    credits: 60,  metal: 3000,   crystal: 2200,   deut: 1200 },
  { id: 'combo_l',   name: 'Konvoi Suplai Armada',     credits: 450, metal: 30000,  crystal: 22000,  deut: 12000 },
];

function getShipCreditPrice(shipId) {
  const s = SHIPS[shipId];
  if (!s || s.isVoid) return null; // Kapal Void hanya dibuat dengan Antimateri di Galangan setelah riset blueprint
  const totalRes = (s.cost.metal || 0) + (s.cost.crystal || 0) * 1.3 + (s.cost.deut || 0) * 1.8;
  return Math.max(2, Math.ceil(totalRes / 70));
}

const BANNER_OPTIONS = {
  shapes: [
    { id: 'shield',  name: 'Perisai' },
    { id: 'hexagon', name: 'Heksagon' },
    { id: 'diamond', name: 'Berlian' },
    { id: 'crest',   name: 'Panji' },
  ],
  patterns: [
    { id: 'solid',   name: 'Polos' },
    { id: 'stripe',  name: 'Garis Tengah' },
    { id: 'split',   name: 'Belah Dua' },
    { id: 'cross',   name: 'Salib' },
    { id: 'chevron', name: 'Chevron' },
  ],
  emblems: [
    { id: 'star',    name: 'Bintang' },
    { id: 'sword',   name: 'Pedang' },
    { id: 'crown',   name: 'Mahkota' },
    { id: 'planet',  name: 'Planet' },
    { id: 'skull',   name: 'Tengkorak' },
    { id: 'void',    name: 'Cincin Void' },
    { id: 'wing',    name: 'Sayap' },
  ],
};

module.exports = {
  PLANET_TYPES,
  BUILDINGS,
  RESEARCHES,
  SHIPS,
  VOID_SHIP_IDS,
  DEFENSES,
  MAX_GARRISON_PER_PLAYER,
  CONQUEST_MAP_META,
  CONQUEST_NPC_FACTIONS,
  CONQUEST_SECTORS,
  CONQUEST_EDGES,
  SHOP_MATERIAL_PACKS,
  BANNER_OPTIONS,
  getShipCreditPrice,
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

import { FormationId } from './formations';
import type { CrestData, KitData, PlayerData, PlayerPosition, TeamData } from './teams';

export type TeamRegion =
  | 'Clássicos MT'
  | 'Cuiabá'
  | 'Várzea Grande'
  | 'Interior'
  | 'Índice Técnico';

export const TEAM_REGIONS: TeamRegion[] = [
  'Clássicos MT',
  'Cuiabá',
  'Várzea Grande',
  'Interior',
  'Índice Técnico',
];

export const REGION_POLO_SUMMARY: Record<Exclude<TeamRegion, 'Clássicos MT'>, string> = {
  Cuiabá: '24 polos regionais / de bairro (384–448 equipes no Peladão) • 56 classificadas Fase 128',
  'Várzea Grande': '14 polos locais (224 equipes no Peladão) • 20 classificadas Fase 128',
  Interior: 'Baixada Cuiabana, Nortão, Oeste e Araguaia • 34 classificadas por município',
  'Índice Técnico': 'Melhores campanhas gerais da fase anterior • 18 classificadas',
};

interface SeedEntry {
  name: string;
  region: Exclude<TeamRegion, 'Clássicos MT'>;
  municipality: string;
  polo?: string;
}

const RAW_PELADAO_128: SeedEntry[] = [
  // INTERIOR — Lucas do Rio Verde
  { name: 'ESPORTE CLUBE REAL NEGADOS', region: 'Interior', municipality: 'Lucas do Rio Verde', polo: 'Nortão' },
  // Sorriso
  { name: 'VILA REAL FUTEBOL CLUBE', region: 'Interior', municipality: 'Sorriso', polo: 'Nortão' },
  { name: 'MEIA BOCA JRS / ABAM FUTEBOL CLUBE', region: 'Interior', municipality: 'Sorriso', polo: 'Nortão' },
  // Tapurah
  { name: 'IMPÉRIO FUTEBOL CLUBE', region: 'Interior', municipality: 'Tapurah', polo: 'Nortão' },
  // Cáceres / Mirassol do Oeste
  { name: 'TW/RICCO', region: 'Interior', municipality: 'Cáceres / Mirassol do Oeste', polo: 'Oeste' },
  { name: 'MIRASSOL FC', region: 'Interior', municipality: 'Cáceres / Mirassol do Oeste', polo: 'Oeste' },
  // Santo Antônio de Leverger / Agrovila / Barão
  { name: 'COHAB CITY “A”', region: 'Interior', municipality: 'Santo Antônio de Leverger / Agrovila/Barão', polo: 'Baixada Cuiabana' },
  { name: 'COHAB CITY “B”', region: 'Interior', municipality: 'Santo Antônio de Leverger / Agrovila/Barão', polo: 'Baixada Cuiabana' },
  { name: 'FÊNIX', region: 'Interior', municipality: 'Santo Antônio de Leverger / Agrovila/Barão', polo: 'Baixada Cuiabana' },
  { name: 'NOVA JUVENTUDE/CABRÃO', region: 'Interior', municipality: 'Santo Antônio de Leverger / Agrovila/Barão', polo: 'Baixada Cuiabana' },
  { name: 'UNIDOS DO TAQUARAL', region: 'Interior', municipality: 'Santo Antônio de Leverger / Agrovila/Barão', polo: 'Baixada Cuiabana' },
  { name: 'OS PARENTES', region: 'Interior', municipality: 'Santo Antônio de Leverger / Agrovila/Barão', polo: 'Baixada Cuiabana' },
  // Nossa Senhora do Livramento / Poconé
  { name: 'MORRO FC', region: 'Interior', municipality: 'Nossa Senhora do Livramento / Poconé', polo: 'Baixada Cuiabana' },
  { name: 'SB DISTRIBUIDORA/FSR', region: 'Interior', municipality: 'Nossa Senhora do Livramento / Poconé', polo: 'Baixada Cuiabana' },
  { name: 'PEPE', region: 'Interior', municipality: 'Nossa Senhora do Livramento / Poconé', polo: 'Baixada Cuiabana' },
  { name: 'TROPA DO FIGUEIRAL', region: 'Interior', municipality: 'Nossa Senhora do Livramento / Poconé', polo: 'Baixada Cuiabana' },
  // Acorizal / Jangada
  { name: 'UNIDOS DE ACORIZAL', region: 'Interior', municipality: 'Acorizal / Jangada', polo: 'Baixada Cuiabana' },
  { name: 'UNIDOS DA TENDA - JANGADA', region: 'Interior', municipality: 'Acorizal / Jangada', polo: 'Baixada Cuiabana' },
  // São José do Rio Claro
  { name: 'PALMEIRINHA', region: 'Interior', municipality: 'São José do Rio Claro', polo: 'Nortão' },
  { name: 'SÊNIOR', region: 'Interior', municipality: 'São José do Rio Claro', polo: 'Nortão' },
  // Chapada dos Guimarães
  { name: 'PRIMOS IRMÃOS – CHAPADA', region: 'Interior', municipality: 'Chapada dos Guimarães', polo: 'Baixada Cuiabana' },
  { name: 'SANTA RITA – CHAPADA', region: 'Interior', municipality: 'Chapada dos Guimarães', polo: 'Baixada Cuiabana' },
  // Rosário Oeste / Nobres
  { name: 'MÁQUINA QUENTE – ROSÁRIO', region: 'Interior', municipality: 'Rosário Oeste / Nobres', polo: 'Baixada Cuiabana' },
  { name: 'PLANTÃO GELADO – ROSÁRIO', region: 'Interior', municipality: 'Rosário Oeste / Nobres', polo: 'Baixada Cuiabana' },
  { name: 'UNIDOS DA CACHOEIRINHA FC – ROSÁRIO', region: 'Interior', municipality: 'Rosário Oeste / Nobres', polo: 'Baixada Cuiabana' },
  { name: 'UNIÃO FC – NOBRES', region: 'Interior', municipality: 'Rosário Oeste / Nobres', polo: 'Baixada Cuiabana' },
  // Barra do Bugres / Tangará
  { name: 'UMUTINA', region: 'Interior', municipality: 'Barra do Bugres / Tangará', polo: 'Oeste' },
  { name: 'SANTANA BBU', region: 'Interior', municipality: 'Barra do Bugres / Tangará', polo: 'Oeste' },
  // Vale do São Lourenço
  { name: 'DINAMAKINA', region: 'Interior', municipality: 'Vale do São Lourenço', polo: 'Sul' },
  { name: 'JUSCIMEIRA - RL TRANSPORTE', region: 'Interior', municipality: 'Vale do São Lourenço', polo: 'Sul' },
  // Araguaia
  { name: 'FAMÍLIA LOPES – BOM JESUS DO ARAGUAIA', region: 'Interior', municipality: 'Araguaia', polo: 'Araguaia' },
  { name: 'INTER MT – CONFRESA', region: 'Interior', municipality: 'Araguaia', polo: 'Araguaia' },
  { name: 'RED BULL MARANHÃO – CONFRESA', region: 'Interior', municipality: 'Araguaia', polo: 'Araguaia' },
  { name: 'SCHALKE 04 – CONFRESA', region: 'Interior', municipality: 'Araguaia', polo: 'Araguaia' },

  // CUIABÁ — 56 equipes classificadas
  ...[
    'AJAX FC',
    'AMIGOS DO JOJO MANGABEIRA',
    'AMIGOS DO MÃO DE ONÇA F. C',
    'AMIGOS DO MIRO',
    'AMIGOS DO RUAM',
    'AMIGOS DO SÃO LUIZ AREÃO A',
    'AMIGOS DO TCHÊ B',
    'AMIGOS DO TODDY B',
    'AMIGOS WT',
    'AMIGOS/FAMILIA TIUI F.C',
    'ANZOL F.C/BARBEARIA D10',
    'AREÃO F.C',
    'ARENA PLANALTO',
    'ASS. ATLETICA VILA NOVA B',
    'BFC',
    'C. A. MILIONARIO',
    'COMPRADES F.C',
    'DISTR. MAGNATAS',
    'DISTRIBUIDORA ARAUJO',
    'FAMILIA 608/UNIDOS DA 27',
    'FAMILIA DF',
    'FAMILIA FN',
    'FAMILIA LIXEIRA',
    'FAMILIA SETOR 5 B',
    'GALO DA PONTE/ABV',
    'GUARANI E.C',
    'IBIS F.C',
    'JARDIM MARIANA A',
    'JORDÃO F.C',
    'LARANJA MECANICA',
    'LIGA DA JUSTIÇA A',
    'LIGA DA JUSTIÇA B',
    'MIZUNO F.C',
    'MOURADA DO OURO E.C',
    'PALMEIRINHAS BU',
    'PAU NO GATO/RACHÃO F.C',
    'PAX NACIONAL/UNIDOS DO LEBLON A',
    'PAX NACIONAL/UNIDOS DO LEBLON B',
    'SOBERANO DF',
    'TIJUCAL F.C',
    'TIME VERDE',
    'TROPA DA FAMILIA',
    'TROPA DO DOM KAKO',
    'TROPA DO SG',
    'TROPA DO SG B',
    'UNIDOS DA 206',
    'UNIDOS DA FN',
    'UNIDOS DA SEGUNDA RP',
    'UNIDOS DO AREÃO F.C',
    'UNIDOS DO BEIRA RIO A',
    'UNIDOS DO DEL REY A',
    'UNIDOS USA UDS A',
    'UNIDOS USA UDS B',
    'WCAR E.C',
    'ZOIÃO F.C TROPA',
    'PRIMOS AMIGOS/3 D CADA F.C',
  ].map((name, idx) => ({
    name,
    region: 'Cuiabá' as const,
    municipality: 'Cuiabá',
    polo: `Polo ${(idx % 24) + 1}`,
  })),

  // VÁRZEA GRANDE — 20 equipes classificadas
  ...[
    'ABV',
    'AMIGOS APOSTA GANHA',
    'AMIGOS DA RECICLAGEM',
    'AMIGOS DO NIXO FC',
    'ATLÉTICO MANAÍRA',
    'DISTRI. MARCELINHO/BARCELONA S. SIMÃO',
    'DISTRIBUIDORA SB',
    'INDEPENDENTE E.C',
    'INDEPENDENTE F.C',
    'LIGA VG B',
    'OS GURI F.C',
    'P10 F.C',
    'PEIXARIA DO BOLA E ATL. SOUZA LIMA',
    'PORTO FIGUEIRINHA',
    'SB DISTRIBUIDORA',
    'TROPA SD A',
    'UNIDOS DA VG CHAPADÃO ARARAUNA',
    'VILA NOVA E.C',
    'VITÓRIA E.C A',
    'VITÓRIA E.C B',
  ].map((name, idx) => ({
    name,
    region: 'Várzea Grande' as const,
    municipality: 'Várzea Grande',
    polo: `Polo ${(idx % 14) + 1}`,
  })),

  // ÍNDICE TÉCNICO — 18 equipes classificadas
  ...[
    'AMIGOS DO ITAPAJÉ',
    'GS EVENTOS',
    'REAL MADRUGA FC',
    'DISTRI 24',
    '3 D CADA FC',
    'UNIDOS DO SÃO BENEDITO',
    'UNIDOS DA 59',
    'TROPA DA MAGUEIRA B',
    'AMIGOS DO BARRETO',
    'GALACTICOS FC',
    'DISTRIBUIDORA FLA',
    'AMIGOS DA RECICLAGEM',
    'PESADELO FC',
    'SÃO SEBASTIÃO FC',
    'LAMPIÃO FC',
    'ANDREÁ GOURMET',
    'PARIS FC',
    'FAMILIA PRADO E.C B',
  ].map((name) => ({
    name,
    region: 'Índice Técnico' as const,
    municipality: 'Índice Técnico',
    polo: 'Repescagem / Índice',
  })),
];

const PALETTES: Array<[string, string, string]> = [
  ['#dc2626', '#facc15', '#111827'],
  ['#1d4ed8', '#ffffff', '#0f172a'],
  ['#15803d', '#facc15', '#ffffff'],
  ['#f97316', '#0f172a', '#ffffff'],
  ['#7c3aed', '#facc15', '#1e1b4b'],
  ['#0f172a', '#38bdf8', '#facc15'],
  ['#b91c1c', '#ffffff', '#0f172a'],
  ['#0284c7', '#ffffff', '#0f172a'],
  ['#eab308', '#09090b', '#ffffff'],
  ['#059669', '#ffffff', '#064e3b'],
  ['#db2777', '#0f172a', '#ffffff'],
  ['#334155', '#f8fafc', '#facc15'],
];

const FORMATIONS_POOL: FormationId[] = ['4-4-2', '4-3-3', '3-5-2', '4-2-3-1'];
const CREST_SHAPES: CrestData['shape'][] = ['shield', 'circle', 'diamond', 'banner'];
const CREST_PATTERNS: CrestData['pattern'][] = ['stripes', 'halves', 'sash', 'cross'];
const KIT_PATTERNS: KitData['pattern'][] = ['solid', 'stripes', 'hoops', 'sash'];
const SKIN_TONES = ['#f3c6a5', '#d99b72', '#a86b42', '#6f4228', '#e5b28a'];
const HAIR_COLORS = ['#1c1917', '#3f2e21', '#713f12', '#d97706', '#09090b'];

const FIRST_NAMES = [
  'Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Tiago', 'Diego', 'Bruno', 'Gustavo',
  'Felipe', 'Vitor', 'Caio', 'Igor', 'André', 'Jeferson', 'Wesley', 'Ruan',
  'Claudinho', 'Beto', 'Zeca', 'Juninho', 'Dudu', 'Neném', 'Tchuca', 'Peixe',
];

const SURNAMES = [
  'Silva', 'Souza', 'Santos', 'Oliveira', 'Costa', 'Lima', 'Almeida', 'Ferreira',
  'Gomes', 'Ribeiro', 'Cuiabá', 'Pantanal', 'Araújo', 'Rocha', 'Dias', 'Mendes',
];

const STADIUM_BY_REGION: Record<Exclude<TeamRegion, 'Clássicos MT'>, string[]> = {
  Cuiabá: ['Arena Coxipó da Ponte', 'Miniestádio do CPA II', 'Terrão da Pedra', 'Beira Rio Cuiabá', 'Arena Pantanal Raiz'],
  'Várzea Grande': ['Estádio Cristo Rei', 'Campo do Mapim', 'Arena Pantanal Raiz'],
  Interior: ['Gigante do Norte', 'Caldeirão do Luthero', 'Arena Pantanal Raiz', 'Beira Rio Cuiabá'],
  'Índice Técnico': ['Arena Pantanal Raiz', 'Arena Coxipó da Ponte', 'Estádio Cristo Rei'],
};

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function slugify(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildShortName(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => !['DE', 'DO', 'DA', 'FC', 'EC', 'C', 'F', 'E', 'A'].includes(w.toUpperCase()));

  if (cleaned.length >= 3) {
    return `${cleaned[0][0]}${cleaned[1][0]}${cleaned[2][0]}`.toUpperCase();
  }
  if (cleaned.length === 2) {
    return `${cleaned[0].slice(0, 2)}${cleaned[1][0]}`.toUpperCase();
  }
  const single = (cleaned[0] || name.replace(/[^A-Za-z0-9]/g, '') || 'MT').toUpperCase();
  return single.slice(0, 3).padEnd(3, 'X');
}

function makeAutoSquad(teamId: string, seed: number, baseOvr: number): PlayerData[] {
  const positions: PlayerPosition[] = [
    'GOL',
    'DEF', 'DEF', 'DEF', 'DEF',
    'MEI', 'MEI', 'MEI', 'MEI',
    'ATA', 'ATA',
    'GOL', 'DEF', 'MEI', 'MEI', 'ATA',
  ];
  const numbers = [1, 6, 3, 4, 2, 5, 8, 10, 7, 9, 11, 12, 14, 15, 17, 19];

  return positions.map((pos, i) => {
    const h = (seed + i * 2654435761) >>> 0;
    const isStarter = i < 11;
    const jitter = (h % 7) - 3;
    const ovr = Math.min(89, Math.max(66, baseOvr + (isStarter ? 2 : -4) + jitter));
    const first = FIRST_NAMES[h % FIRST_NAMES.length];
    const last = SURNAMES[(h >>> 5) % SURNAMES.length];
    const label = i === 0 || i === 11 ? `${first} G.` : `${first} ${last}`;
    return {
      id: `${teamId}-p${i + 1}`,
      name: label,
      number: numbers[i],
      position: pos,
      ovr,
      speed: Math.min(94, pos === 'ATA' || pos === 'MEI' ? ovr + 4 : ovr - 2),
      shooting: Math.min(94, pos === 'ATA' ? ovr + 5 : pos === 'MEI' ? ovr : ovr - 10),
      passing: Math.min(94, pos === 'MEI' ? ovr + 5 : ovr - 2),
      defending: Math.min(
        94,
        pos === 'DEF' ? ovr + 5 : pos === 'GOL' ? ovr + 2 : pos === 'MEI' ? ovr - 2 : ovr - 10
      ),
      skinTone: SKIN_TONES[(h >>> 9) % SKIN_TONES.length],
      hairColor: HAIR_COLORS[(h >>> 12) % HAIR_COLORS.length],
    };
  });
}

function buildPeladaoTeams(): TeamData[] {
  const seenIds = new Set<string>();
  return RAW_PELADAO_128.map((entry, idx) => {
    const baseId = `p128-${slugify(entry.region)}-${slugify(entry.name)}`.slice(0, 48);
    let id = baseId;
    if (seenIds.has(id)) {
      id = `${baseId}-${idx}`;
    }
    seenIds.add(id);

    const seed = hashStr(`${entry.region}:${entry.municipality}:${entry.name}`);
    const [primary, secondary, accent] = PALETTES[seed % PALETTES.length];
    const stadiumList = STADIUM_BY_REGION[entry.region];
    const baseOvr = 72 + (seed % 9); // 72..80 competitive Peladão range
    const toStars = (offset: number) =>
      Math.max(3, Math.min(5, Math.round((((baseOvr + offset) - 60) / 7)) / 2 + 2));

    const kits: [KitData, KitData, KitData] = [
      {
        id: 0,
        name: 'Titular',
        shirt: primary,
        shirtSecondary: secondary,
        shorts: accent,
        socks: primary,
        pattern: KIT_PATTERNS[seed % KIT_PATTERNS.length],
        gkShirt: primary === '#eab308' || primary === '#f97316' ? '#16a34a' : '#eab308',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva',
        shirt: '#f8fafc',
        shirtSecondary: primary,
        shorts: primary,
        socks: '#f8fafc',
        pattern: 'solid',
        gkShirt: '#06b6d4',
        gkShorts: '#0f172a',
      },
      {
        id: 2,
        name: 'Alternativo',
        shirt: '#0f172a',
        shirtSecondary: secondary,
        shorts: '#0f172a',
        socks: secondary,
        pattern: 'hoops',
        gkShirt: '#ec4899',
        gkShorts: '#0f172a',
      },
    ];

    return {
      id,
      name: entry.name,
      shortName: buildShortName(entry.name),
      city: entry.municipality,
      region: entry.region,
      municipality: entry.municipality,
      polo: entry.polo,
      stadium: stadiumList[seed % stadiumList.length],
      founded: 1995 + (seed % 29),
      motto: `Fase 128 Peladão MT • ${entry.municipality}`,
      defaultFormation: FORMATIONS_POOL[seed % FORMATIONS_POOL.length],
      stars: {
        attack: toStars((seed % 5) - 2),
        midfield: toStars(((seed >>> 3) % 5) - 2),
        defense: toStars(((seed >>> 6) % 5) - 2),
      },
      crest: {
        shape: CREST_SHAPES[seed % CREST_SHAPES.length],
        primary,
        secondary,
        accent,
        pattern: CREST_PATTERNS[(seed >>> 2) % CREST_PATTERNS.length],
      },
      kits,
      players: makeAutoSquad(id, seed, baseOvr),
    };
  });
}

export const PELADAO_128_TEAMS: TeamData[] = buildPeladaoTeams();

export const INTERIOR_MUNICIPALITIES: string[] = Array.from(
  new Set(
    RAW_PELADAO_128.filter((e) => e.region === 'Interior').map((e) => e.municipality)
  )
);

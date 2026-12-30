import { FormationId } from './formations';
import { PELADAO_128_TEAMS, TEAM_REGIONS, INTERIOR_MUNICIPALITIES, REGION_POLO_SUMMARY } from './peladaoTeams';
import type { TeamRegion } from './peladaoTeams';

export type { TeamRegion };
export { TEAM_REGIONS, INTERIOR_MUNICIPALITIES, REGION_POLO_SUMMARY };

export type PlayerPosition = 'GOL' | 'DEF' | 'MEI' | 'ATA';

export interface PlayerData {
  id: string;
  name: string;
  number: number;
  position: PlayerPosition;
  ovr: number;
  speed: number; // 60-99
  shooting: number; // 50-99
  passing: number; // 55-99
  defending: number; // 50-99
  skinTone: string;
  hairColor: string;
}

export interface KitData {
  id: number;
  name: string;
  shirt: string;
  shirtSecondary: string;
  shorts: string;
  socks: string;
  pattern: 'solid' | 'stripes' | 'hoops' | 'sash';
  gkShirt: string;
  gkShorts: string;
}

export interface CrestData {
  shape: 'shield' | 'circle' | 'diamond' | 'banner';
  primary: string;
  secondary: string;
  accent: string;
  pattern: 'stripes' | 'halves' | 'sash' | 'cross';
}

export interface TeamData {
  id: string;
  name: string;
  shortName: string;
  city: string;
  region?: TeamRegion;
  municipality?: string;
  polo?: string;
  stadium: string;
  founded: number;
  motto: string;
  defaultFormation: FormationId;
  stars: {
    attack: number;
    midfield: number;
    defense: number;
  };
  crest: CrestData;
  kits: [KitData, KitData, KitData];
  players: PlayerData[];
}

const SKIN_TONES = ['#f3c6a5', '#d99b72', '#a86b42', '#6f4228', '#e5b28a'];
const HAIR_COLORS = ['#1c1917', '#3f2e21', '#713f12', '#d97706', '#09090b'];

function makeSquad(
  teamId: string,
  names: string[],
  baseOvr: number
): PlayerData[] {
  const positions: PlayerPosition[] = [
    'GOL',
    'DEF', 'DEF', 'DEF', 'DEF',
    'MEI', 'MEI', 'MEI', 'MEI',
    'ATA', 'ATA',
    // Reserves
    'GOL', 'DEF', 'MEI', 'MEI', 'ATA',
  ];
  const numbers = [1, 6, 3, 4, 2, 5, 8, 10, 7, 9, 11, 12, 14, 15, 17, 19];

  return names.map((name, i) => {
    const pos = positions[i] ?? 'MEI';
    const isStarter = i < 11;
    const jitter = ((i * 7 + teamId.charCodeAt(0)) % 7) - 3;
    const ovr = Math.min(92, Math.max(66, baseOvr + (isStarter ? 2 : -4) + jitter));
    return {
      id: `${teamId}-p${i + 1}`,
      name,
      number: numbers[i] ?? i + 20,
      position: pos,
      ovr,
      speed: Math.min(96, pos === 'ATA' || pos === 'MEI' ? ovr + 4 : ovr - 2),
      shooting: Math.min(96, pos === 'ATA' ? ovr + 6 : pos === 'MEI' ? ovr : ovr - 10),
      passing: Math.min(96, pos === 'MEI' ? ovr + 5 : ovr - 2),
      defending: Math.min(
        96,
        pos === 'DEF' ? ovr + 5 : pos === 'GOL' ? ovr + 2 : pos === 'MEI' ? ovr - 2 : ovr - 10
      ),
      skinTone: SKIN_TONES[(i + teamId.length) % SKIN_TONES.length],
      hairColor: HAIR_COLORS[(i * 3 + teamId.charCodeAt(1)) % HAIR_COLORS.length],
    };
  });
}

export const CLASSIC_MT_TEAMS: TeamData[] = [
  {
    id: 'coxipo',
    name: 'Coxipó FC',
    shortName: 'COX',
    city: 'Cuiabá',
    stadium: 'Arena Coxipó da Ponte',
    founded: 1994,
    motto: 'A Raça da Baixada Cuiabana',
    defaultFormation: '4-3-3',
    stars: { attack: 4.5, midfield: 4, defense: 4 },
    crest: {
      shape: 'shield',
      primary: '#dc2626',
      secondary: '#facc15',
      accent: '#ffffff',
      pattern: 'stripes',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Rubro-Ouro)',
        shirt: '#dc2626',
        shirtSecondary: '#facc15',
        shorts: '#111827',
        socks: '#dc2626',
        pattern: 'stripes',
        gkShirt: '#0ea5e9',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva (Branco Imperial)',
        shirt: '#f8fafc',
        shirtSecondary: '#dc2626',
        shorts: '#dc2626',
        socks: '#f8fafc',
        pattern: 'sash',
        gkShirt: '#10b981',
        gkShorts: '#064e3b',
      },
      {
        id: 2,
        name: 'Alternativo (Preto Pantanal)',
        shirt: '#111827',
        shirtSecondary: '#facc15',
        shorts: '#111827',
        socks: '#facc15',
        pattern: 'hoops',
        gkShirt: '#f97316',
        gkShorts: '#1e293b',
      },
    ],
    players: makeSquad('coxipo', [
      'Dida do Coxipó',
      'Zé Pequeno', 'Marquinhos Pedra', 'Cleitinho', 'Nando Lateral',
      'Juninho Volante', 'Cuiabano', 'Thiaguinho 10', 'Beto Bala',
      'Roni Gol', 'Léo Peixe',
      'Muralha MT', 'Gordinho Zaga', 'Paulinho', 'Neto Show', 'Vitor Furacão',
    ], 79),
  },
  {
    id: 'vg-united',
    name: 'Várzea Grande United',
    shortName: 'VGU',
    city: 'Várzea Grande',
    stadium: 'Estádio Cristo Rei',
    founded: 2001,
    motto: 'Força e União da Cidade Industrial',
    defaultFormation: '4-4-2',
    stars: { attack: 4, midfield: 4.5, defense: 4 },
    crest: {
      shape: 'circle',
      primary: '#1d4ed8',
      secondary: '#f8fafc',
      accent: '#facc15',
      pattern: 'halves',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Azul Real)',
        shirt: '#1d4ed8',
        shirtSecondary: '#f8fafc',
        shorts: '#f8fafc',
        socks: '#1d4ed8',
        pattern: 'solid',
        gkShirt: '#eab308',
        gkShorts: '#1e293b',
      },
      {
        id: 1,
        name: 'Reserva (Ouro Industrial)',
        shirt: '#facc15',
        shirtSecondary: '#1d4ed8',
        shorts: '#1d4ed8',
        socks: '#facc15',
        pattern: 'stripes',
        gkShirt: '#dc2626',
        gkShorts: '#111827',
      },
      {
        id: 2,
        name: 'Alternativo (Celeste VG)',
        shirt: '#0284c7',
        shirtSecondary: '#0f172a',
        shorts: '#0f172a',
        socks: '#0284c7',
        pattern: 'hoops',
        gkShirt: '#22c55e',
        gkShorts: '#0f172a',
      },
    ],
    players: makeSquad('vg-united', [
      'Júlio César VG',
      'Fábio Canela', 'Robson Torre', 'Magrão', 'Danilo Cristo',
      'Welington', 'Bruno Maranhão', 'Lucas Maestro', 'Rafinha',
      'Anderson Tanque', 'Gabriel Flash',
      'Cássio Jr', 'Tico Zaga', 'Emerson', 'Kaio', 'Duduzinho',
    ], 80),
  },
  {
    id: 'operario-amador',
    name: 'Operário Amador',
    shortName: 'OPA',
    city: 'Várzea Grande',
    stadium: 'Campo do Mapim',
    founded: 1988,
    motto: 'Tradição Chicote da Fronteira',
    defaultFormation: '4-2-3-1',
    stars: { attack: 4, midfield: 4, defense: 4.5 },
    crest: {
      shape: 'shield',
      primary: '#16a34a',
      secondary: '#dc2626',
      accent: '#ffffff',
      pattern: 'sash',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Tricolor Mapim)',
        shirt: '#16a34a',
        shirtSecondary: '#dc2626',
        shorts: '#ffffff',
        socks: '#16a34a',
        pattern: 'stripes',
        gkShirt: '#3b82f6',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva (Branco Chicote)',
        shirt: '#ffffff',
        shirtSecondary: '#16a34a',
        shorts: '#16a34a',
        socks: '#ffffff',
        pattern: 'sash',
        gkShirt: '#f59e0b',
        gkShorts: '#111827',
      },
      {
        id: 2,
        name: 'Alternativo (Vermelho Sangue)',
        shirt: '#b91c1c',
        shirtSecondary: '#16a34a',
        shorts: '#111827',
        socks: '#b91c1c',
        pattern: 'solid',
        gkShirt: '#06b6d4',
        gkShorts: '#0f172a',
      },
    ],
    players: makeSquad('operario-amador', [
      'Rogério Mapim',
      'Edinho', 'Valdirão', 'Sérgio Duro', 'Claudinho',
      'Piauí', 'Renato Motor', 'Jean Carlo', 'Diego Bala',
      'Tigrão', 'Matheus Pé',
      'Alisson MT', 'Borracha', 'Evandro', 'Luan', 'Igor',
    ], 78),
  },
  {
    id: 'cpa-ec',
    name: 'CPA Esporte Clube',
    shortName: 'CPA',
    city: 'Cuiabá',
    stadium: 'Miniestádio do CPA II',
    founded: 1991,
    motto: 'O Gigante da Morada da Serra',
    defaultFormation: '4-3-3',
    stars: { attack: 4.5, midfield: 3.5, defense: 3.5 },
    crest: {
      shape: 'diamond',
      primary: '#7c3aed',
      secondary: '#facc15',
      accent: '#ffffff',
      pattern: 'cross',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Roxo da Serra)',
        shirt: '#7c3aed',
        shirtSecondary: '#facc15',
        shorts: '#1e1b4b',
        socks: '#7c3aed',
        pattern: 'solid',
        gkShirt: '#22c55e',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva (Amarelo Sol)',
        shirt: '#facc15',
        shirtSecondary: '#7c3aed',
        shorts: '#7c3aed',
        socks: '#facc15',
        pattern: 'hoops',
        gkShirt: '#ef4444',
        gkShorts: '#111827',
      },
      {
        id: 2,
        name: 'Alternativo (Branco Roxo)',
        shirt: '#f8fafc',
        shirtSecondary: '#7c3aed',
        shorts: '#f8fafc',
        socks: '#7c3aed',
        pattern: 'sash',
        gkShirt: '#0284c7',
        gkShorts: '#0f172a',
      },
    ],
    players: makeSquad('cpa-ec', [
      'Gato Félix',
      'Kléber', 'Jeferson', 'Breno', 'Tiago Serra',
      'Maicon', 'Gustavo', 'Alê 10', 'Vinícius',
      'Caio Morada', 'Wesley',
      'Pedro', 'Ruan', 'Davi', 'Samuel', 'Yuri',
    ], 77),
  },
  {
    id: 'rondonopolis-raiz',
    name: 'Rondonópolis Raiz',
    shortName: 'RND',
    city: 'Rondonópolis',
    stadium: 'Caldeirão do Luthero',
    founded: 1997,
    motto: 'Orgulho do Sul Matogrossense',
    defaultFormation: '3-5-2',
    stars: { attack: 4, midfield: 4, defense: 4.5 },
    crest: {
      shape: 'banner',
      primary: '#ea580c',
      secondary: '#111827',
      accent: '#facc15',
      pattern: 'stripes',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Laranja Brasa)',
        shirt: '#ea580c',
        shirtSecondary: '#111827',
        shorts: '#111827',
        socks: '#ea580c',
        pattern: 'stripes',
        gkShirt: '#2563eb',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva (Preto Carvão)',
        shirt: '#111827',
        shirtSecondary: '#ea580c',
        shorts: '#ea580c',
        socks: '#111827',
        pattern: 'sash',
        gkShirt: '#eab308',
        gkShorts: '#1e293b',
      },
      {
        id: 2,
        name: 'Alternativo (Branco Luthero)',
        shirt: '#f8fafc',
        shirtSecondary: '#ea580c',
        shorts: '#111827',
        socks: '#f8fafc',
        pattern: 'solid',
        gkShirt: '#16a34a',
        gkShorts: '#0f172a',
      },
    ],
    players: makeSquad('rondonopolis-raiz', [
      'Aranha Sul',
      'Ceará', 'Marcos Rocha MT', 'Everton', 'Índio',
      'Zé Carlos', 'Fernando', 'Douglas 10', 'Adriano',
      'Leandro Boi', 'Chico Raiz',
      'Marcelo', 'Hugo', 'Rodrigo', 'Felipe', 'Murilo',
    ], 79),
  },
  {
    id: 'sinop-atletico',
    name: 'Sinop Atlético',
    shortName: 'SNP',
    city: 'Sinop',
    stadium: 'Gigante do Norte',
    founded: 1986,
    motto: 'O Galo do Nortão',
    defaultFormation: '4-4-2',
    stars: { attack: 4.5, midfield: 4, defense: 4 },
    crest: {
      shape: 'shield',
      primary: '#0f766e',
      secondary: '#facc15',
      accent: '#ffffff',
      pattern: 'halves',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Verde Nortão)',
        shirt: '#0f766e',
        shirtSecondary: '#facc15',
        shorts: '#ffffff',
        socks: '#0f766e',
        pattern: 'solid',
        gkShirt: '#dc2626',
        gkShorts: '#111827',
      },
      {
        id: 1,
        name: 'Reserva (Branco Galo)',
        shirt: '#ffffff',
        shirtSecondary: '#0f766e',
        shorts: '#0f766e',
        socks: '#ffffff',
        pattern: 'hoops',
        gkShirt: '#7c3aed',
        gkShorts: '#0f172a',
      },
      {
        id: 2,
        name: 'Alternativo (Dourado Soja)',
        shirt: '#eab308',
        shirtSecondary: '#0f766e',
        shorts: '#0f766e',
        socks: '#eab308',
        pattern: 'stripes',
        gkShirt: '#1d4ed8',
        gkShorts: '#0f172a',
      },
    ],
    players: makeSquad('sinop-atletico', [
      'Taffarel do Norte',
      'Gaúcho', 'Alemão', 'Ricardo', 'Bira',
      'Fabinho', 'Cristiano', 'Moisés', 'Ramon',
      'Júnior Nortão', 'Kauan',
      'Weverton', 'Jonas', 'Elias', 'Alan', 'Breno Jr',
    ], 80),
  },
  {
    id: 'pedra-90',
    name: 'Pedra 90 FC',
    shortName: 'P90',
    city: 'Cuiabá',
    stadium: 'Terrão da Pedra',
    founded: 1999,
    motto: 'Garra, Suor e Futebol Arte',
    defaultFormation: '4-3-3',
    stars: { attack: 4, midfield: 3.5, defense: 3.5 },
    crest: {
      shape: 'circle',
      primary: '#eab308',
      secondary: '#09090b',
      accent: '#dc2626',
      pattern: 'cross',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Aurinegro)',
        shirt: '#eab308',
        shirtSecondary: '#09090b',
        shorts: '#09090b',
        socks: '#eab308',
        pattern: 'stripes',
        gkShirt: '#0ea5e9',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva (Preto Terrão)',
        shirt: '#09090b',
        shirtSecondary: '#eab308',
        shorts: '#eab308',
        socks: '#09090b',
        pattern: 'sash',
        gkShirt: '#22c55e',
        gkShorts: '#0f172a',
      },
      {
        id: 2,
        name: 'Alternativo (Cinza Asfalto)',
        shirt: '#475569',
        shirtSecondary: '#eab308',
        shorts: '#09090b',
        socks: '#475569',
        pattern: 'solid',
        gkShirt: '#f43f5e',
        gkShorts: '#0f172a',
      },
    ],
    players: makeSquad('pedra-90', [
      'Neneca',
      'Willian', 'Sabino', 'Cadu', 'Léo 90',
      'Romário', 'Vanderson', 'Denílson', 'Patrik',
      'Biel', 'Thalles',
      'Igor', 'Mateus', 'Cauã', 'Luquinhas', 'Sandro',
    ], 76),
  },
  {
    id: 'porto-fc',
    name: 'Porto FC',
    shortName: 'POR',
    city: 'Cuiabá',
    stadium: 'Beira Rio Cuiabá',
    founded: 1982,
    motto: 'Tradição às Margens do Rio Cuiabá',
    defaultFormation: '4-4-2',
    stars: { attack: 3.5, midfield: 4, defense: 4 },
    crest: {
      shape: 'banner',
      primary: '#0284c7',
      secondary: '#ffffff',
      accent: '#facc15',
      pattern: 'stripes',
    },
    kits: [
      {
        id: 0,
        name: 'Titular (Azul Rio)',
        shirt: '#0284c7',
        shirtSecondary: '#ffffff',
        shorts: '#ffffff',
        socks: '#0284c7',
        pattern: 'stripes',
        gkShirt: '#f97316',
        gkShorts: '#0f172a',
      },
      {
        id: 1,
        name: 'Reserva (Branco Peixe)',
        shirt: '#ffffff',
        shirtSecondary: '#0284c7',
        shorts: '#0284c7',
        socks: '#ffffff',
        pattern: 'solid',
        gkShirt: '#16a34a',
        gkShorts: '#0f172a',
      },
      {
        id: 2,
        name: 'Alternativo (Marinho Noturno)',
        shirt: '#0f172a',
        shirtSecondary: '#38bdf8',
        shorts: '#0f172a',
        socks: '#38bdf8',
        pattern: 'hoops',
        gkShirt: '#eab308',
        gkShorts: '#1e293b',
      },
    ],
    players: makeSquad('porto-fc', [
      'Pacu Gol',
      'Pintado', 'Dourado', 'Jau', 'Pirara',
      'Bagre', 'Cascudo', 'Lambari 10', 'Curimba',
      'Matrinxã', 'Tucunaré',
      'Robalo', 'Piau', 'Traíra', 'Piava', 'Cachara',
    ], 77),
  },
];

export const MT_TEAMS: TeamData[] = [
  ...CLASSIC_MT_TEAMS.map((t) => ({
    ...t,
    region: t.region ?? ('Clássicos MT' as TeamRegion),
    municipality: t.municipality ?? t.city,
  })),
  ...PELADAO_128_TEAMS,
];

export function getTeamsByRegion(region: TeamRegion | 'ALL', municipality?: string): TeamData[] {
  if (region === 'ALL') return MT_TEAMS;
  return MT_TEAMS.filter((t) => {
    if ((t.region ?? 'Clássicos MT') !== region) return false;
    if (municipality && municipality !== 'ALL' && t.municipality !== municipality) return false;
    return true;
  });
}

export function getTeamById(id: string): TeamData {
  return MT_TEAMS.find((t) => t.id === id) ?? MT_TEAMS[0];
}

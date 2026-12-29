export interface StadiumSponsor {
  text: string;
  bg: string;
  fg: string;
}

export interface StadiumTheme {
  id: string;
  name: string;
  groundColor: string;
  standEvenColor: string;
  standOddColor: string;
  towerColor: string;
  flagColor: string;
  poleColor: string;
  goalPostColor: string;
  goalNetColor: string;
  ballTint: string;
  ballTrailColor: string;
  sponsors: StadiumSponsor[];
}

const DEFAULT_SPONSORS: StadiumSponsor[] = [
  { text: 'PEIXARIA DO PORTO', bg: '#0284c7', fg: '#ffffff' },
  { text: 'GUARANÁ PANTANAL', bg: '#16a34a', fg: '#facc15' },
  { text: 'AGRO MT FORTE', bg: '#facc15', fg: '#0f172a' },
  { text: 'CHURRASCARIA CUIABANA', bg: '#dc2626', fg: '#ffffff' },
  { text: 'SUPERMERCADO COXIPÓ', bg: '#7c3aed', fg: '#facc15' },
  { text: 'COPA VÁRZEA MT', bg: '#0f172a', fg: '#facc15' },
];

export const STADIUM_THEMES: Record<string, StadiumTheme> = {
  'Arena Pantanal Raiz': {
    id: 'pantanal',
    name: 'Arena Pantanal Raiz',
    groundColor: '#1e293b',
    standEvenColor: '#334155',
    standOddColor: '#475569',
    towerColor: '#475569',
    flagColor: '#ef4444',
    poleColor: '#facc15',
    goalPostColor: '#f8fafc',
    goalNetColor: '#e2e8f0',
    ballTint: '#ffffff',
    ballTrailColor: '#fef08a',
    sponsors: DEFAULT_SPONSORS,
  },
  'Arena Coxipó da Ponte': {
    id: 'coxipo',
    name: 'Arena Coxipó da Ponte',
    groundColor: '#271717',
    standEvenColor: '#451a1a',
    standOddColor: '#7f1d1d',
    towerColor: '#52525b',
    flagColor: '#facc15',
    poleColor: '#dc2626',
    goalPostColor: '#fef3c7',
    goalNetColor: '#fde68a',
    ballTint: '#fffbeb',
    ballTrailColor: '#f87171',
    sponsors: [
      { text: 'SUPERMERCADO COXIPÓ', bg: '#991b1b', fg: '#facc15' },
      { text: 'PONTE NOVA AUTO PEÇAS', bg: '#facc15', fg: '#1e293b' },
      { text: 'ESPETINHO DA PONTE', bg: '#18181b', fg: '#f8fafc' },
      { text: 'AÇAÍ DO CUIABÁ', bg: '#581c87', fg: '#facc15' },
      { text: 'COPA VÁRZEA MT', bg: '#dc2626', fg: '#ffffff' },
      { text: 'MERCADO DO PORTO', bg: '#0f172a', fg: '#facc15' },
    ],
  },
  'Estádio Cristo Rei': {
    id: 'cristo-rei',
    name: 'Estádio Cristo Rei',
    groundColor: '#172554',
    standEvenColor: '#1e3a8a',
    standOddColor: '#1d4ed8',
    towerColor: '#64748b',
    flagColor: '#38bdf8',
    poleColor: '#ffffff',
    goalPostColor: '#e0f2fe',
    goalNetColor: '#bae6fd',
    ballTint: '#f0f9ff',
    ballTrailColor: '#38bdf8',
    sponsors: [
      { text: 'VÁRZEA GRANDE MOTOS', bg: '#1d4ed8', fg: '#ffffff' },
      { text: 'AEROPORTO EXPRESS', bg: '#0284c7', fg: '#facc15' },
      { text: 'CERVEJARIA CRISTO REI', bg: '#facc15', fg: '#0f172a' },
      { text: 'FARMÁCIA AVENIDA', bg: '#16a34a', fg: '#ffffff' },
      { text: 'CASA DO TERERÉ VG', bg: '#0f172a', fg: '#38bdf8' },
      { text: 'SUPERBALL MT', bg: '#1e40af', fg: '#facc15' },
    ],
  },
  'Campo do Mapim': {
    id: 'mapim',
    name: 'Campo do Mapim',
    groundColor: '#1c1917',
    standEvenColor: '#44403c',
    standOddColor: '#57534e',
    towerColor: '#78716c',
    flagColor: '#dc2626',
    poleColor: '#f8fafc',
    goalPostColor: '#f1f5f9',
    goalNetColor: '#cbd5e1',
    ballTint: '#fef2f2',
    ballTrailColor: '#fb7185',
    sponsors: [
      { text: 'TRICOLOR DO MAPIM', bg: '#b91c1c', fg: '#ffffff' },
      { text: 'PADARIA SÃO JOSÉ', bg: '#0f172a', fg: '#f8fafc' },
      { text: 'DISTRIBUIDORA MAPIM', bg: '#16a34a', fg: '#ffffff' },
      { text: 'BORRACHARIA 24H', bg: '#eab308', fg: '#0f172a' },
      { text: 'AÇOUGUE BOI GORDO', bg: '#7f1d1d', fg: '#fef08a' },
      { text: 'LIGA AMADORA VG', bg: '#1e293b', fg: '#f8fafc' },
    ],
  },
  'Miniestádio do CPA II': {
    id: 'cpa',
    name: 'Miniestádio do CPA II',
    groundColor: '#1e1b4b',
    standEvenColor: '#312e81',
    standOddColor: '#4338ca',
    towerColor: '#6366f1',
    flagColor: '#a855f7',
    poleColor: '#facc15',
    goalPostColor: '#fae8ff',
    goalNetColor: '#e9d5ff',
    ballTint: '#faf5ff',
    ballTrailColor: '#c084fc',
    sponsors: [
      { text: 'FEIRINHA DO CPA', bg: '#6b21a8', fg: '#facc15' },
      { text: 'ÓTICA MORADA DO OURO', bg: '#facc15', fg: '#1e1b4b' },
      { text: 'PIZZARIA DA SERRA', bg: '#dc2626', fg: '#ffffff' },
      { text: 'ACADEMIA CPA FIT', bg: '#0f172a', fg: '#c084fc' },
      { text: 'TELECOM CUIABÁ', bg: '#4f46e5', fg: '#ffffff' },
      { text: 'SUPERBALL MT', bg: '#581c87', fg: '#ffffff' },
    ],
  },
  'Caldeirão do Luthero': {
    id: 'luthero',
    name: 'Caldeirão do Luthero',
    groundColor: '#291509',
    standEvenColor: '#7c2d12',
    standOddColor: '#9a3412',
    towerColor: '#57534e',
    flagColor: '#f97316',
    poleColor: '#0f172a',
    goalPostColor: '#ffedd5',
    goalNetColor: '#fed7aa',
    ballTint: '#fff7ed',
    ballTrailColor: '#fb923c',
    sponsors: [
      { text: 'AGRO RONDONÓPOLIS', bg: '#ea580c', fg: '#ffffff' },
      { text: 'TRANSPORTADORA BR-364', bg: '#0f172a', fg: '#fb923c' },
      { text: 'CALDEIRÃO GRILL', bg: '#9a3412', fg: '#facc15' },
      { text: 'SEMENTES DO SUL MT', bg: '#15803d', fg: '#ffffff' },
      { text: 'RAIZ ESPORTES', bg: '#facc15', fg: '#0f172a' },
      { text: 'COPA MATO GROSSO', bg: '#1c1917', fg: '#fdba74' },
    ],
  },
  'Gigante do Norte': {
    id: 'sinop',
    name: 'Gigante do Norte',
    groundColor: '#052e16',
    standEvenColor: '#14532d',
    standOddColor: '#166534',
    towerColor: '#475569',
    flagColor: '#22c55e',
    poleColor: '#facc15',
    goalPostColor: '#f0fdf4',
    goalNetColor: '#bbf7d0',
    ballTint: '#f0fdf4',
    ballTrailColor: '#4ade80',
    sponsors: [
      { text: 'SOJA NORTÃO MT', bg: '#15803d', fg: '#facc15' },
      { text: 'MADEIREIRA SINOP', bg: '#78350f', fg: '#fef3c7' },
      { text: 'COOPERATIVA NORTE', bg: '#facc15', fg: '#052e16' },
      { text: 'GALO SUPERMERCADOS', bg: '#166534', fg: '#ffffff' },
      { text: 'TRATORES BR-163', bg: '#0f172a', fg: '#4ade80' },
      { text: 'SUPERBALL MT', bg: '#14532d', fg: '#ffffff' },
    ],
  },
  'Terrão da Pedra': {
    id: 'pedra90',
    name: 'Terrão da Pedra',
    groundColor: '#2e2112',
    standEvenColor: '#42301a',
    standOddColor: '#5c4324',
    towerColor: '#78716c',
    flagColor: '#facc15',
    poleColor: '#18181b',
    goalPostColor: '#e2e8f0',
    goalNetColor: '#fef08a',
    ballTint: '#fef9c3',
    ballTrailColor: '#facc15',
    sponsors: [
      { text: 'LIGA DO PEDRA 90', bg: '#eab308', fg: '#09090b' },
      { text: 'LANCHONETE DO ZÉ', bg: '#18181b', fg: '#facc15' },
      { text: 'MATERIAIS PEDRA FORTE', bg: '#78350f', fg: '#ffffff' },
      { text: 'BARBEARIA VÁRZEA', bg: '#0f172a', fg: '#f8fafc' },
      { text: 'AÇAÍ DO BAIRRO', bg: '#581c87', fg: '#ffffff' },
      { text: 'TERRÃO RAIZ MT', bg: '#ca8a04', fg: '#09090b' },
    ],
  },
  'Beira Rio Cuiabá': {
    id: 'porto',
    name: 'Beira Rio Cuiabá',
    groundColor: '#0c1e2e',
    standEvenColor: '#164e63',
    standOddColor: '#0e7490',
    towerColor: '#475569',
    flagColor: '#06b6d4',
    poleColor: '#ffffff',
    goalPostColor: '#ecfeff',
    goalNetColor: '#a5f3fc',
    ballTint: '#ecfeff',
    ballTrailColor: '#22d3ee',
    sponsors: [
      { text: 'PEIXARIA BEIRA RIO', bg: '#0891b2', fg: '#ffffff' },
      { text: 'MERCADO DO PORTO', bg: '#0f172a', fg: '#22d3ee' },
      { text: 'PINTADO ASSADO MT', bg: '#155e75', fg: '#facc15' },
      { text: 'GUARANÁ DA ORLA', bg: '#16a34a', fg: '#ffffff' },
      { text: 'PASSEIO PANTANAL', bg: '#facc15', fg: '#0c1e2e' },
      { text: 'COPA CUIABÁ', bg: '#0284c7', fg: '#ffffff' },
    ],
  },
};

export function getStadiumTheme(stadiumName: string): StadiumTheme {
  return STADIUM_THEMES[stadiumName] ?? STADIUM_THEMES['Arena Pantanal Raiz'];
}

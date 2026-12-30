export type TrainingDrillType =
  | 'free'
  | 'free_kick'
  | 'corner'
  | 'penalty'
  | 'passing'
  | 'dribbling';

export type TrainingCategory = 'free' | 'drill' | 'career';

export interface TrainingDrillInfo {
  id: TrainingDrillType;
  title: string;
  description: string;
  badge: string;
}

export interface TrainingChallenge {
  id: string;
  stage: number;
  title: string;
  objective: string;
  drill: TrainingDrillType;
  goalMetric: 'goals' | 'passes';
  targetCount: number;
  maxAttempts: number | null;
  pressureDefenders?: number;
}

export const TRAINING_DRILLS: TrainingDrillInfo[] = [
  {
    id: 'free_kick',
    title: 'Faltas',
    description: 'Cobranças na entrada da área com barreira e goleiro.',
    badge: 'BOLA PARADA',
  },
  {
    id: 'corner',
    title: 'Escanteio',
    description: 'Cruzamentos da bandeirinha com atacantes invadindo a área.',
    badge: 'CRUZAMENTO',
  },
  {
    id: 'penalty',
    title: 'Pênaltis',
    description: 'Cobranças da marca da cal mirando nos cantos e no ângulo.',
    badge: 'DECISÃO',
  },
  {
    id: 'passing',
    title: 'Toques & Tabelinha',
    description: 'Sequência de passes rápidos e tabelinhas no meio-campo.',
    badge: 'PRECISÃO',
  },
  {
    id: 'dribbling',
    title: 'Dribles & Finalização',
    description: 'Passe pelos marcadores usando fintas e finalize no gol.',
    badge: '1x1',
  },
];

export const CAREER_STAGES: TrainingChallenge[] = [
  {
    id: 'career-1',
    stage: 1,
    title: 'Fase 1 • Toque Rápido',
    objective: 'Acerte 4 passes seguidos entre seus jogadores',
    drill: 'passing',
    goalMetric: 'passes',
    targetCount: 4,
    maxAttempts: null,
    pressureDefenders: 0,
  },
  {
    id: 'career-2',
    stage: 2,
    title: 'Fase 2 • Drible de Várzea',
    objective: 'Passe pelos marcadores e faça 1 gol',
    drill: 'dribbling',
    goalMetric: 'goals',
    targetCount: 1,
    maxAttempts: 4,
    pressureDefenders: 2,
  },
  {
    id: 'career-3',
    stage: 3,
    title: 'Fase 3 • Cobrança de Falta',
    objective: 'Marque 1 gol de falta em até 5 tentativas',
    drill: 'free_kick',
    goalMetric: 'goals',
    targetCount: 1,
    maxAttempts: 5,
  },
  {
    id: 'career-4',
    stage: 4,
    title: 'Fase 4 • Escanteio na Área',
    objective: 'Marque 1 gol após cobrança de escanteio em até 5 tentativas',
    drill: 'corner',
    goalMetric: 'goals',
    targetCount: 1,
    maxAttempts: 5,
  },
  {
    id: 'career-5',
    stage: 5,
    title: 'Fase 5 • Pênalti Decisivo',
    objective: 'Converta 3 pênaltis em até 5 cobranças',
    drill: 'penalty',
    goalMetric: 'goals',
    targetCount: 3,
    maxAttempts: 5,
  },
  {
    id: 'career-6',
    stage: 6,
    title: 'Fase 6 • Tiki-Taka Pantaneiro',
    objective: 'Acerte 7 passes seguidos com pressão de marcadores',
    drill: 'passing',
    goalMetric: 'passes',
    targetCount: 7,
    maxAttempts: 4,
    pressureDefenders: 2,
  },
  {
    id: 'career-7',
    stage: 7,
    title: 'Fase 7 • Mestre das Faltas',
    objective: 'Marque 2 gols de falta em até 5 tentativas',
    drill: 'free_kick',
    goalMetric: 'goals',
    targetCount: 2,
    maxAttempts: 5,
  },
  {
    id: 'career-8',
    stage: 8,
    title: 'Fase 8 • Final da Várzea',
    objective: 'Converta 4 pênaltis em até 5 cobranças',
    drill: 'penalty',
    goalMetric: 'goals',
    targetCount: 4,
    maxAttempts: 5,
  },
];

export function getTrainingChallengeById(id: string | null): TrainingChallenge | null {
  if (!id) return null;
  return CAREER_STAGES.find((c) => c.id === id) ?? null;
}

export function getTrainingDrillLabel(drill: TrainingDrillType): string {
  if (drill === 'free') return 'TREINO LIVRE';
  return TRAINING_DRILLS.find((d) => d.id === drill)?.title.toUpperCase() ?? 'TREINO';
}

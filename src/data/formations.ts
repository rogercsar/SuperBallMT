export type FormationId = '4-4-2' | '4-3-3' | '3-5-2' | '4-2-3-1';

export type RoleTag = 'GOL' | 'ZAG' | 'LE' | 'LD' | 'VOL' | 'MC' | 'ME' | 'MD' | 'MEI' | 'PE' | 'PD' | 'ATA';

export interface FormationSlot {
  index: number;
  role: RoleTag;
  category: 'GOL' | 'DEF' | 'MEI' | 'ATA';
  /** Normalized X across pitch width (-1 = left touchline, +1 = right touchline) */
  x: number;
  /** Normalized Z along pitch length (-0.92 = own goal, +0.92 = opponent goal) */
  z: number;
}

export interface FormationDef {
  id: FormationId;
  name: string;
  description: string;
  slots: FormationSlot[];
}

export const FORMATIONS: Record<FormationId, FormationDef> = {
  '4-4-2': {
    id: '4-4-2',
    name: '4-4-2 Clássico',
    description: 'Equilíbrio total entre defesa sólida e dupla de ataque letal.',
    slots: [
      { index: 0, role: 'GOL', category: 'GOL', x: 0, z: -0.92 },
      { index: 1, role: 'LE', category: 'DEF', x: -0.68, z: -0.58 },
      { index: 2, role: 'ZAG', category: 'DEF', x: -0.24, z: -0.64 },
      { index: 3, role: 'ZAG', category: 'DEF', x: 0.24, z: -0.64 },
      { index: 4, role: 'LD', category: 'DEF', x: 0.68, z: -0.58 },
      { index: 5, role: 'ME', category: 'MEI', x: -0.66, z: -0.14 },
      { index: 6, role: 'MC', category: 'MEI', x: -0.22, z: -0.20 },
      { index: 7, role: 'MC', category: 'MEI', x: 0.22, z: -0.20 },
      { index: 8, role: 'MD', category: 'MEI', x: 0.66, z: -0.14 },
      { index: 9, role: 'ATA', category: 'ATA', x: -0.24, z: 0.36 },
      { index: 10, role: 'ATA', category: 'ATA', x: 0.24, z: 0.36 },
    ],
  },
  '4-3-3': {
    id: '4-3-3',
    name: '4-3-3 Ofensivo',
    description: 'Pontas abertos em velocidade e pressão alta na saída de bola.',
    slots: [
      { index: 0, role: 'GOL', category: 'GOL', x: 0, z: -0.92 },
      { index: 1, role: 'LE', category: 'DEF', x: -0.68, z: -0.58 },
      { index: 2, role: 'ZAG', category: 'DEF', x: -0.24, z: -0.65 },
      { index: 3, role: 'ZAG', category: 'DEF', x: 0.24, z: -0.65 },
      { index: 4, role: 'LD', category: 'DEF', x: 0.68, z: -0.58 },
      { index: 5, role: 'VOL', category: 'MEI', x: 0, z: -0.32 },
      { index: 6, role: 'MC', category: 'MEI', x: -0.36, z: -0.08 },
      { index: 7, role: 'MC', category: 'MEI', x: 0.36, z: -0.08 },
      { index: 8, role: 'PE', category: 'ATA', x: -0.65, z: 0.34 },
      { index: 9, role: 'ATA', category: 'ATA', x: 0, z: 0.44 },
      { index: 10, role: 'PD', category: 'ATA', x: 0.65, z: 0.34 },
    ],
  },
  '3-5-2': {
    id: '3-5-2',
    name: '3-5-2 Várzea Raiz',
    description: 'Domínio do meio-campo com alas incisivos e três zagueiros firmes.',
    slots: [
      { index: 0, role: 'GOL', category: 'GOL', x: 0, z: -0.92 },
      { index: 1, role: 'ZAG', category: 'DEF', x: -0.46, z: -0.64 },
      { index: 2, role: 'ZAG', category: 'DEF', x: 0, z: -0.68 },
      { index: 3, role: 'ZAG', category: 'DEF', x: 0.46, z: -0.64 },
      { index: 4, role: 'ME', category: 'MEI', x: -0.72, z: -0.10 },
      { index: 5, role: 'VOL', category: 'MEI', x: -0.24, z: -0.28 },
      { index: 6, role: 'VOL', category: 'MEI', x: 0.24, z: -0.28 },
      { index: 7, role: 'MEI', category: 'MEI', x: 0, z: 0.06 },
      { index: 8, role: 'MD', category: 'MEI', x: 0.72, z: -0.10 },
      { index: 9, role: 'ATA', category: 'ATA', x: -0.25, z: 0.40 },
      { index: 10, role: 'ATA', category: 'ATA', x: 0.25, z: 0.40 },
    ],
  },
  '4-2-3-1': {
    id: '4-2-3-1',
    name: '4-2-3-1 Moderno',
    description: 'Dois volantes protetores e um armador clássico municiando o centroavante.',
    slots: [
      { index: 0, role: 'GOL', category: 'GOL', x: 0, z: -0.92 },
      { index: 1, role: 'LE', category: 'DEF', x: -0.68, z: -0.58 },
      { index: 2, role: 'ZAG', category: 'DEF', x: -0.24, z: -0.65 },
      { index: 3, role: 'ZAG', category: 'DEF', x: 0.24, z: -0.65 },
      { index: 4, role: 'LD', category: 'DEF', x: 0.68, z: -0.58 },
      { index: 5, role: 'VOL', category: 'MEI', x: -0.25, z: -0.32 },
      { index: 6, role: 'VOL', category: 'MEI', x: 0.25, z: -0.32 },
      { index: 7, role: 'PE', category: 'MEI', x: -0.58, z: 0.12 },
      { index: 8, role: 'MEI', category: 'MEI', x: 0, z: 0.14 },
      { index: 9, role: 'PD', category: 'MEI', x: 0.58, z: 0.12 },
      { index: 10, role: 'ATA', category: 'ATA', x: 0, z: 0.46 },
    ],
  },
};

export const FORMATION_LIST: FormationDef[] = Object.values(FORMATIONS);

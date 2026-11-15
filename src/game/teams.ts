export type F1TeamId =
  | 'MCLAREN'
  | 'MERCEDES'
  | 'FERRARI'
  | 'REDBULL'
  | 'ASTON'
  | 'WILLIAMS'
  | 'ALPINE'
  | 'HAAS'
  | 'VCARB'
  | 'AUDI'
  | 'CADILLAC';

export interface F1DriverInfo {
  id: string;
  driverName: string;
  driverCode: string;
  carNumber: string;
  helmetColor: string;
  paceOffset: number;
}

export interface F1TeamSpec {
  id: F1TeamId;
  shortCode: string;
  name: string;
  constructorName: string;
  driverName: string;
  driverCode: string;
  carNumber: string;
  primaryColor: string;
  accentColor: string;
  helmetColor: string;
  paceRating: number;
  titleSponsor: string;
  secondarySponsor: string;
  rearWingSponsor: string;
  drivers: [F1DriverInfo, F1DriverInfo];
}

export interface F1GridEntry {
  driverId: string;
  teamId: F1TeamId;
  teamShortCode: string;
  teamName: string;
  constructorName: string;
  driverName: string;
  driverCode: string;
  carNumber: string;
  primaryColor: string;
  accentColor: string;
  helmetColor: string;
  paceRating: number;
  titleSponsor: string;
  secondarySponsor: string;
  rearWingSponsor: string;
  slotIndex: 0 | 1;
}

export const F1_TEAMS: F1TeamSpec[] = [
  {
    id: 'MCLAREN',
    shortCode: 'MCL',
    name: 'MCLAREN',
    constructorName: 'McLaren Mercedes',
    driverName: 'L. NORRIS',
    driverCode: 'NOR',
    carNumber: '1',
    primaryColor: '#f97316',
    accentColor: '#0f172a',
    helmetColor: '#a3e635',
    paceRating: 1.022,
    titleSponsor: 'OKX',
    secondarySponsor: 'CHROME',
    rearWingSponsor: 'OKX',
    drivers: [
      { id: 'norris', driverName: 'L. NORRIS', driverCode: 'NOR', carNumber: '1', helmetColor: '#a3e635', paceOffset: 0.004 },
      { id: 'piastri', driverName: 'O. PIASTRI', driverCode: 'PIA', carNumber: '81', helmetColor: '#f97316', paceOffset: 0.001 },
    ],
  },
  {
    id: 'FERRARI',
    shortCode: 'FER',
    name: 'FERRARI',
    constructorName: 'Scuderia Ferrari HP',
    driverName: 'L. HAMILTON',
    driverCode: 'HAM',
    carNumber: '44',
    primaryColor: '#dc2626',
    accentColor: '#facc15',
    helmetColor: '#facc15',
    paceRating: 1.019,
    titleSponsor: 'HP',
    secondarySponsor: 'Shell',
    rearWingSponsor: 'HP',
    drivers: [
      { id: 'leclerc', driverName: 'C. LECLERC', driverCode: 'LEC', carNumber: '16', helmetColor: '#ef4444', paceOffset: 0.003 },
      { id: 'hamilton', driverName: 'L. HAMILTON', driverCode: 'HAM', carNumber: '44', helmetColor: '#facc15', paceOffset: 0.002 },
    ],
  },
  {
    id: 'REDBULL',
    shortCode: 'RBR',
    name: 'RED BULL',
    constructorName: 'Oracle Red Bull Ford',
    driverName: 'M. VERSTAPPEN',
    driverCode: 'VER',
    carNumber: '3',
    primaryColor: '#172554',
    accentColor: '#ef4444',
    helmetColor: '#f8fafc',
    paceRating: 1.018,
    titleSponsor: 'ORACLE',
    secondarySponsor: 'Red Bull',
    rearWingSponsor: 'ORACLE',
    drivers: [
      { id: 'verstappen', driverName: 'M. VERSTAPPEN', driverCode: 'VER', carNumber: '3', helmetColor: '#f8fafc', paceOffset: 0.006 },
      { id: 'hadjar', driverName: 'I. HADJAR', driverCode: 'HAD', carNumber: '6', helmetColor: '#fbbf24', paceOffset: -0.006 },
    ],
  },
  {
    id: 'MERCEDES',
    shortCode: 'MER',
    name: 'MERCEDES',
    constructorName: 'Mercedes-AMG Petronas',
    driverName: 'G. RUSSELL',
    driverCode: 'RUS',
    carNumber: '63',
    primaryColor: '#1e293b',
    accentColor: '#14b8a6',
    helmetColor: '#38bdf8',
    paceRating: 1.012,
    titleSponsor: 'PETRONAS',
    secondarySponsor: 'INEOS',
    rearWingSponsor: 'PETRONAS',
    drivers: [
      { id: 'russell', driverName: 'G. RUSSELL', driverCode: 'RUS', carNumber: '63', helmetColor: '#38bdf8', paceOffset: 0.002 },
      { id: 'antonelli', driverName: 'K. ANTONELLI', driverCode: 'ANT', carNumber: '12', helmetColor: '#14b8a6', paceOffset: -0.003 },
    ],
  },
  {
    id: 'ASTON',
    shortCode: 'AST',
    name: 'ASTON MARTIN',
    constructorName: 'Aston Martin Honda',
    driverName: 'F. ALONSO',
    driverCode: 'ALO',
    carNumber: '14',
    primaryColor: '#065f46',
    accentColor: '#a3e635',
    helmetColor: '#3b82f6',
    paceRating: 0.996,
    titleSponsor: 'aramco',
    secondarySponsor: 'cognizant',
    rearWingSponsor: 'aramco',
    drivers: [
      { id: 'alonso', driverName: 'F. ALONSO', driverCode: 'ALO', carNumber: '14', helmetColor: '#3b82f6', paceOffset: 0.004 },
      { id: 'stroll', driverName: 'L. STROLL', driverCode: 'STR', carNumber: '18', helmetColor: '#22c55e', paceOffset: -0.007 },
    ],
  },
  {
    id: 'WILLIAMS',
    shortCode: 'WIL',
    name: 'WILLIAMS',
    constructorName: 'Atlassian Williams Racing',
    driverName: 'C. SAINZ',
    driverCode: 'SAI',
    carNumber: '55',
    primaryColor: '#1d4ed8',
    accentColor: '#38bdf8',
    helmetColor: '#ef4444',
    paceRating: 0.993,
    titleSponsor: 'ATLASSIAN',
    secondarySponsor: 'GULF',
    rearWingSponsor: 'DURACELL',
    drivers: [
      { id: 'sainz', driverName: 'C. SAINZ', driverCode: 'SAI', carNumber: '55', helmetColor: '#ef4444', paceOffset: 0.002 },
      { id: 'albon', driverName: 'A. ALBON', driverCode: 'ALB', carNumber: '23', helmetColor: '#38bdf8', paceOffset: 0.0 },
    ],
  },
  {
    id: 'ALPINE',
    shortCode: 'ALP',
    name: 'ALPINE',
    constructorName: 'BWT Alpine Mercedes',
    driverName: 'P. GASLY',
    driverCode: 'GAS',
    carNumber: '10',
    primaryColor: '#0f172a',
    accentColor: '#ec4899',
    helmetColor: '#f472b6',
    paceRating: 0.985,
    titleSponsor: 'BWT',
    secondarySponsor: 'eni',
    rearWingSponsor: 'BWT',
    drivers: [
      { id: 'gasly', driverName: 'P. GASLY', driverCode: 'GAS', carNumber: '10', helmetColor: '#f472b6', paceOffset: 0.002 },
      { id: 'colapinto', driverName: 'F. COLAPINTO', driverCode: 'COL', carNumber: '43', helmetColor: '#60a5fa', paceOffset: -0.004 },
    ],
  },
  {
    id: 'HAAS',
    shortCode: 'HAA',
    name: 'HAAS',
    constructorName: 'MoneyGram Haas Ferrari',
    driverName: 'E. OCON',
    driverCode: 'OCO',
    carNumber: '31',
    primaryColor: '#27272a',
    accentColor: '#ef4444',
    helmetColor: '#ef4444',
    paceRating: 0.982,
    titleSponsor: 'MoneyGram',
    secondarySponsor: 'TOYOTA',
    rearWingSponsor: 'HAAS',
    drivers: [
      { id: 'ocon', driverName: 'E. OCON', driverCode: 'OCO', carNumber: '31', helmetColor: '#ef4444', paceOffset: 0.001 },
      { id: 'bearman', driverName: 'O. BEARMAN', driverCode: 'BEA', carNumber: '87', helmetColor: '#f8fafc', paceOffset: -0.002 },
    ],
  },
  {
    id: 'VCARB',
    shortCode: 'VCB',
    name: 'RACING BULLS',
    constructorName: 'Visa Cash App RB Ford',
    driverName: 'L. LAWSON',
    driverCode: 'LAW',
    carNumber: '30',
    primaryColor: '#2563eb',
    accentColor: '#f8fafc',
    helmetColor: '#f97316',
    paceRating: 0.979,
    titleSponsor: 'VISA',
    secondarySponsor: 'Cash App',
    rearWingSponsor: 'VISA',
    drivers: [
      { id: 'lawson', driverName: 'L. LAWSON', driverCode: 'LAW', carNumber: '30', helmetColor: '#f97316', paceOffset: 0.002 },
      { id: 'lindblad', driverName: 'A. LINDBLAD', driverCode: 'LIN', carNumber: '41', helmetColor: '#38bdf8', paceOffset: -0.005 },
    ],
  },
  {
    id: 'AUDI',
    shortCode: 'AUD',
    name: 'AUDI F1',
    constructorName: 'Audi Revolut F1 Team',
    driverName: 'N. HULKENBERG',
    driverCode: 'HUL',
    carNumber: '27',
    primaryColor: '#09090b',
    accentColor: '#dc2626',
    helmetColor: '#22c55e',
    paceRating: 0.973,
    titleSponsor: 'Revolut',
    secondarySponsor: 'AUDI',
    rearWingSponsor: 'Revolut',
    drivers: [
      { id: 'hulkenberg', driverName: 'N. HULKENBERG', driverCode: 'HUL', carNumber: '27', helmetColor: '#22c55e', paceOffset: 0.002 },
      { id: 'bortoleto', driverName: 'G. BORTOLETO', driverCode: 'BOR', carNumber: '5', helmetColor: '#facc15', paceOffset: -0.003 },
    ],
  },
  {
    id: 'CADILLAC',
    shortCode: 'CAD',
    name: 'CADILLAC F1',
    constructorName: 'Cadillac Formula 1 Team',
    driverName: 'S. PEREZ',
    driverCode: 'PER',
    carNumber: '11',
    primaryColor: '#991b1b',
    accentColor: '#f8fafc',
    helmetColor: '#38bdf8',
    paceRating: 0.968,
    titleSponsor: 'CADILLAC',
    secondarySponsor: 'TWG',
    rearWingSponsor: 'GAINBRIDGE',
    drivers: [
      { id: 'perez', driverName: 'S. PEREZ', driverCode: 'PER', carNumber: '11', helmetColor: '#38bdf8', paceOffset: 0.002 },
      { id: 'bottas', driverName: 'V. BOTTAS', driverCode: 'BOT', carNumber: '77', helmetColor: '#60a5fa', paceOffset: 0.001 },
    ],
  },
];

export const F1_TEAM_MAP: Record<F1TeamId, F1TeamSpec> = F1_TEAMS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<F1TeamId, F1TeamSpec>,
);

export const ALL_2026_DRIVERS: F1GridEntry[] = F1_TEAMS.flatMap((team) =>
  team.drivers.map((drv, slotIdx) => ({
    driverId: drv.id,
    teamId: team.id,
    teamShortCode: team.shortCode,
    teamName: team.name,
    constructorName: team.constructorName,
    driverName: drv.driverName,
    driverCode: drv.driverCode,
    carNumber: drv.carNumber,
    primaryColor: team.primaryColor,
    accentColor: team.accentColor,
    helmetColor: drv.helmetColor,
    paceRating: team.paceRating + drv.paceOffset,
    titleSponsor: team.titleSponsor,
    secondarySponsor: team.secondarySponsor,
    rearWingSponsor: team.rearWingSponsor,
    slotIndex: slotIdx as 0 | 1,
  })),
);

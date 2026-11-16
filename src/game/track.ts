import * as THREE from 'three';
import type { SurfaceType, TrackId, TrackMetadata } from './types';

export interface TrackSample {
  t: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  nz: number;
  curvature: number;
  distance: number;
}

export interface PitSample {
  t: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
}

export interface DrsZone {
  name: string;
  startT: number;
  endT: number;
}

export interface TrackDefinition {
  meta: TrackMetadata;
  controlPoints: Array<[number, number, number]>;
  pitEntryT: number;
  pitExitT: number;
  drsZones: DrsZone[];
  brakingZoneTs: number[];
  overpassCrossover?: {
    x: number;
    yTop: number;
    z: number;
    upperHeading: number;
    lowerHeading: number;
  };
}

export const TRACK_HALF_WIDTH = 8.8; // 17.6m wide FIA Grade 1 track
export const KERB_WIDTH = 1.45;
export const RUNOFF_HALF_WIDTH = 17.0;
export const PIT_HALF_WIDTH = 4.6;

export const TRACK_DEFINITIONS: Record<TrackId, TrackDefinition> = {
  MONZA: {
    meta: {
      id: 'MONZA',
      name: 'MONZA',
      circuitName: 'Autodromo Nazionale Monza',
      country: 'ITALY',
      laps: 3,
      corners: 11,
      topSpeedKmh: 355,
      characteristics: 'Temple of Speed · Rettifilo, Curva Grande, Roggia, Lesmos, Ascari & Parabolica',
      kerbPrimary: '#dc2626',
      kerbSecondary: '#16a34a',
      grassBase: '#274824',
      grassAlt: '#31572c',
      skyTurbidity: 3.4,
      sunElevationDeg: 32,
      sunAzimuthDeg: 138,
    },
    controlPoints: [
      [0.0, 0.0, 0.0], [0.0, 0.17, 334.73], [-1.89, 0.4, 480.95], [-10.46, 0.41, 485.76],
      [-27.64, 0.44, 486.44], [-33.92, 0.46, 497.56], [-7.11, 0.58, 575.9], [0.16, 0.64, 614.94],
      [1.4, 0.82, 735.12], [-2.39, 0.86, 766.95], [-18.74, 0.94, 819.45], [-40.36, 0.99, 856.44],
      [-72.5, 1.06, 893.19], [-112.25, 1.12, 923.91], [-159.72, 1.18, 948.86], [-216.4, 1.25, 966.79],
      [-526.88, 1.56, 1016.45], [-534.88, 1.56, 1023.73], [-538.33, 1.58, 1041.64], [-543.37, 1.59, 1050.22],
      [-590.98, 1.62, 1064.86], [-757.67, 1.72, 1136.75], [-780.99, 1.73, 1141.59], [-800.3, 1.74, 1137.94],
      [-815.74, 1.75, 1129.8], [-831.14, 1.76, 1113.57], [-835.49, 1.76, 1104.49], [-871.51, 1.8, 905.08],
      [-867.91, 1.8, 892.45], [-855.54, 1.8, 881.59], [-631.52, 1.75, 731.67], [-590.71, 1.73, 696.26],
      [-266.66, 1.39, 358.62], [-254.16, 1.37, 340.81], [-261.28, 1.32, 287.0], [-258.72, 1.3, 270.03],
      [-249.2, 1.27, 247.09], [-217.77, 1.22, 211.27], [-212.72, 1.19, 190.01], [-196.71, 0.13, -550.93],
      [-190.93, 0.1, -571.47], [-184.81, 0.08, -580.23], [-167.19, 0.05, -596.4], [-141.75, 0.0, -605.59],
      [-118.64, 0.0, -604.26], [-92.43, 0.0, -595.82], [-70.78, 0.0, -582.55], [-57.17, 0.0, -570.17],
      [-39.0, 0.0, -546.38], [-23.76, 0.0, -514.96], [-9.79, 0.0, -460.52], [6.05, 0.0, -295.76],
      [2.75, 0.0, -72.53],
    ],
    pitEntryT: 0.948,
    pitExitT: 0.058,
    drsZones: [
      { name: 'RETTIFILO DRS', startT: 0.90, endT: 0.10 },
      { name: 'SERRAGLIO BACK STRAIGHT DRS', startT: 0.67, endT: 0.80 },
    ],
    brakingZoneTs: [0.107, 0.324, 0.629, 0.855],
  },

  SILVERSTONE: {
    meta: {
      id: 'SILVERSTONE',
      name: 'SILVERSTONE',
      circuitName: 'Silverstone Grand Prix Circuit',
      country: 'UNITED KINGDOM',
      laps: 3,
      corners: 18,
      topSpeedKmh: 336,
      characteristics: 'High-Speed Airfield · Abbey, Wellington, Luffield, Copse, Maggotts–Becketts & Stowe',
      kerbPrimary: '#dc2626',
      kerbSecondary: '#f8fafc',
      grassBase: '#294b2a',
      grassAlt: '#335d34',
      skyTurbidity: 6.0,
      sunElevationDeg: 28,
      sunAzimuthDeg: 156,
    },
    controlPoints: [
      [0.0, 0.0, 0.0], [0.0, 0.0, 146.53], [-3.81, 0.0, 172.23], [-12.13, 0.56, 191.54],
      [-21.84, 0.63, 203.74], [-41.13, 0.73, 217.63], [-88.87, 0.94, 231.25], [-177.43, 1.3, 246.14],
      [-255.5, 1.58, 248.85], [-414.31, 2.06, 242.98], [-489.21, 2.24, 270.5], [-518.29, 2.3, 264.42],
      [-581.17, 2.42, 234.2], [-607.22, 2.45, 230.32], [-626.27, 2.47, 232.47], [-679.0, 2.53, 261.28],
      [-695.1, 2.54, 265.57], [-713.54, 2.55, 264.61], [-729.91, 2.56, 259.05], [-747.0, 2.57, 242.64],
      [-781.83, 2.57, 174.16], [-794.46, 2.56, 158.72], [-1188.37, 1.91, -102.79], [-1294.33, 1.63, -187.02],
      [-1304.97, 1.59, -201.26], [-1314.1, 1.52, -233.84], [-1306.44, 1.46, -264.64], [-1288.3, 1.4, -289.42],
      [-1197.51, 1.21, -328.88], [-1153.91, 1.13, -357.19], [-1108.29, 1.04, -393.59], [-1035.09, 0.92, -444.73],
      [-1029.4, 0.91, -457.92], [-1052.03, 0.87, -491.95], [-1054.18, 0.86, -500.4], [-1049.13, 0.85, -515.21],
      [-1038.92, 0.84, -524.2], [-1009.06, 0.82, -545.12], [-989.86, 0.81, -552.95], [-940.09, 0.79, -561.67],
      [-931.65, 0.79, -559.32], [-906.87, 0.78, -541.0], [-648.01, 1.02, -303.6], [-631.14, 1.06, -279.58],
      [-629.33, 1.11, -248.28], [-651.45, 1.28, -140.57], [-647.2, 1.35, -100.14], [-639.23, 1.39, -82.32],
      [-560.64, 1.64, 36.41], [-552.68, 1.67, 53.32], [-552.6, 1.69, 62.51], [-561.99, 1.71, 75.06],
      [-636.71, 1.84, 91.43], [-652.97, 1.87, 103.65], [-654.2, 1.88, 112.78], [-650.57, 1.9, 123.3],
      [-634.75, 1.93, 135.15], [-613.76, 1.96, 144.92], [-561.01, 2.02, 163.15], [-523.42, 2.06, 166.74],
      [-514.5, 2.07, 163.71], [-142.75, 1.87, -176.4], [-127.63, 1.81, -198.6], [-123.75, 1.78, -215.07],
      [-124.23, 1.74, -232.61], [-131.28, 1.69, -251.0], [-149.59, 1.64, -263.44], [-208.6, 1.47, -275.88],
      [-220.47, 1.44, -281.04], [-229.59, 1.4, -290.7], [-234.93, 1.35, -304.53], [-235.75, 1.31, -319.21],
      [-230.19, 1.25, -334.94], [-211.87, 1.17, -351.76], [-200.82, 0.0, -356.22], [-177.18, 0.0, -352.88],
      [-70.06, 0.0, -287.98], [-53.75, 0.0, -271.58], [-13.75, 0.0, -215.37], [-2.15, 0.0, -173.99],
      [-0.64, 0.0, -134.12],
    ],
    pitEntryT: 0.970,
    pitExitT: 0.026,
    drsZones: [
      { name: 'WELLINGTON DRS', startT: 0.23, endT: 0.33 },
      { name: 'HANGAR STRAIGHT DRS', startT: 0.73, endT: 0.84 },
    ],
    brakingZoneTs: [0.10, 0.335, 0.67, 0.85],
  },

  SPA: {
    meta: {
      id: 'SPA',
      name: 'SPA-FRANCORCHAMPS',
      circuitName: 'Circuit de Spa-Francorchamps',
      country: 'BELGIUM',
      laps: 3,
      corners: 19,
      topSpeedKmh: 344,
      characteristics: 'Ardennes Mountains · La Source, Eau Rouge–Raidillon (+39m Climb), Kemmel & Pouhon',
      kerbPrimary: '#dc2626',
      kerbSecondary: '#facc15',
      grassBase: '#1d3c22',
      grassAlt: '#264b2b',
      skyTurbidity: 6.4,
      sunElevationDeg: 24,
      sunAzimuthDeg: 122,
    },
    controlPoints: [
      [-0.0, 0.0, 0.0], [0.0, 0.41, 178.3], [-2.63, 0.43, 184.8], [-9.11, 0.44, 188.2],
      [-17.63, 0.46, 186.62], [-24.3, 0.47, 179.9], [-86.86, -0.46, 88.07], [-123.69, -2.48, 12.67],
      [-138.04, -3.27, -26.17], [-146.26, -3.59, -62.49], [-183.54, 1.62, -269.63], [-212.37, 12.05, -329.95],
      [-217.99, 13.75, -367.58], [-211.5, 17.04, -402.09], [-193.24, 22.66, -454.37], [-200.95, 25.5, -676.21],
      [-195.75, 26.59, -724.16], [-72.76, 32.18, -1229.2], [-50.84, 30.42, -1307.71], [-43.03, 30.12, -1317.35],
      [-32.49, 29.83, -1322.62], [3.3, 28.95, -1327.15], [21.17, 28.4, -1340.54], [48.86, 26.47, -1423.25],
      [63.4, 26.03, -1442.74], [77.38, 25.78, -1449.35], [316.76, 23.71, -1470.85], [329.44, 23.5, -1469.3],
      [348.83, 23.07, -1454.4], [354.98, 22.6, -1430.17], [347.1, 22.15, -1409.17], [338.67, 21.92, -1401.68],
      [327.53, 21.66, -1395.35], [315.43, 21.41, -1393.37], [219.65, 19.49, -1390.15], [198.77, 19.09, -1381.28],
      [186.13, 18.7, -1361.2], [166.21, 17.58, -1258.44], [155.18, 17.5, -1218.13], [88.54, 16.19, -1029.84],
      [83.33, 15.9, -1003.6], [89.38, 15.58, -974.63], [106.12, 15.24, -948.53], [158.73, 14.56, -911.83],
      [175.94, 14.38, -904.38], [211.84, 14.07, -897.94], [228.78, 13.94, -899.15], [250.5, 13.79, -904.14],
      [267.07, 13.69, -912.06], [287.8, 13.58, -925.21], [472.09, 11.84, -1071.19], [502.26, 11.33, -1085.04],
      [518.8, 11.06, -1084.98], [545.19, 10.6, -1075.08], [555.43, 10.37, -1065.92], [581.3, 9.58, -1024.7],
      [593.15, 9.34, -1015.12], [621.18, 8.9, -1006.08], [635.51, 8.7, -1007.39], [660.96, 8.35, -1018.24],
      [785.55, 7.49, -1083.72], [805.96, 7.45, -1085.74], [816.82, 7.41, -1082.33], [827.23, 7.35, -1075.47],
      [834.13, 7.28, -1065.82], [875.15, 6.4, -974.01], [877.72, 6.1, -947.53], [872.11, 5.81, -921.92],
      [855.49, 5.46, -896.11], [806.04, 4.8, -854.57], [744.63, 4.32, -821.77], [636.22, 4.11, -790.46],
      [600.03, 3.99, -785.26], [429.16, 3.01, -790.59], [364.34, 2.58, -781.45], [324.66, 2.33, -765.44],
      [294.25, 2.14, -746.62], [192.86, 1.8, -671.57], [171.17, 1.76, -641.56], [164.85, 1.72, -623.96],
      [137.2, 0.75, -447.78], [121.1, 0.45, -395.26], [101.43, 0.26, -348.98], [50.41, 0.18, -248.01],
      [37.77, 0.18, -247.64], [11.31, 0.16, -262.78], [-0.43, 0.15, -255.39], [0.34, 0.08, -169.1],
    ],
    pitEntryT: 0.970,
    pitExitT: 0.027,
    drsZones: [
      { name: 'KEMMEL STRAIGHT DRS', startT: 0.18, endT: 0.31 },
      { name: 'MAIN STRAIGHT DRS', startT: 0.96, endT: 0.03 },
    ],
    brakingZoneTs: [0.034, 0.33, 0.56, 0.94],
  },

  SUZUKA: {
    meta: {
      id: 'SUZUKA',
      name: 'SUZUKA',
      circuitName: 'Suzuka International Racing Course',
      country: 'JAPAN',
      laps: 3,
      corners: 18,
      topSpeedKmh: 332,
      characteristics: 'Figure-Eight Overpass · Esses Snake, Degner, Spoon, 130R & Casio Chicane',
      kerbPrimary: '#dc2626',
      kerbSecondary: '#f8fafc',
      grassBase: '#264d2b',
      grassAlt: '#315f35',
      skyTurbidity: 3.6,
      sunElevationDeg: 26,
      sunAzimuthDeg: 210,
    },
    controlPoints: [
      [0.0, 0.0, 0.0], [0.0, 0.0, 146.63], [-1.52, 0.0, 319.99], [-2.88, 0.0, 337.33],
      [-8.05, 0.0, 352.29], [-22.88, 0.2, 374.33], [-65.66, 0.69, 403.27], [-76.93, 0.81, 407.33],
      [-97.14, 0.99, 406.22], [-118.58, 1.23, 392.11], [-125.99, 1.36, 380.13], [-129.28, 1.5, 364.63],
      [-113.1, 2.61, 224.17], [-115.84, 2.71, 208.34], [-132.27, 2.88, 186.75], [-157.81, 3.06, 165.19],
      [-167.67, 3.15, 150.74], [-171.46, 3.21, 136.73], [-167.81, 3.31, 111.66], [-142.86, 3.5, 58.07],
      [-138.34, 3.53, 42.79], [-138.03, 3.56, 26.71], [-148.46, 3.59, -1.99], [-199.33, 3.57, -53.21],
      [-208.56, 3.53, -81.25], [-202.48, 3.46, -112.13], [-187.93, 3.38, -133.51], [-122.25, 3.05, -174.42],
      [-108.64, 2.92, -193.23], [-102.47, 2.76, -220.23], [-123.66, 2.34, -276.9], [-133.0, 2.2, -294.18],
      [-153.66, 1.93, -320.4], [-183.61, 1.61, -344.84], [-196.96, 1.48, -351.0], [-248.94, 0.99, -364.07],
      [-276.96, 0.73, -364.29], [-417.6, 1.21, -338.85], [-518.79, 7.11, -408.36], [-521.2, 7.59, -416.63],
      [-518.2, 8.05, -424.77], [-490.68, 9.8, -480.32], [-485.36, 9.73, -491.07], [-412.22, 2.69, -618.48],
      [-387.87, 1.42, -644.03], [-321.24, 0.24, -679.12], [-318.01, 0.17, -689.98], [-319.82, 0.14, -696.3],
      [-328.35, 0.1, -705.4], [-336.64, 0.08, -706.24], [-450.1, 0.63, -668.53], [-498.79, 1.07, -666.1],
      [-534.23, 1.38, -677.07], [-583.57, 1.86, -710.68], [-599.27, 2.02, -725.84], [-632.32, 2.4, -771.1],
      [-658.68, 2.71, -820.53], [-670.19, 2.89, -859.64], [-674.65, 3.06, -908.91], [-672.73, 3.11, -929.58],
      [-668.83, 3.15, -950.75], [-635.94, 3.17, -1052.82], [-635.29, 3.12, -1079.7], [-641.33, 3.09, -1092.11],
      [-651.09, 3.06, -1103.92], [-679.6, 2.94, -1123.9], [-710.87, 2.81, -1136.68], [-727.2, 2.73, -1137.37],
      [-741.27, 2.65, -1132.71], [-751.47, 2.59, -1125.18], [-760.67, 2.5, -1112.67], [-768.79, 2.35, -1089.3],
      [-765.24, 2.1, -1052.44], [-747.85, 1.4, -963.45], [-725.83, 0.74, -891.98], [-695.37, 0.05, -823.7],
      [-619.14, 0.0, -691.08], [-490.68, 0.0, -480.32], [-473.35, 0.0, -451.88], [-462.7, 0.0, -442.48],
      [-435.47, 0.0, -428.81], [-408.71, 0.0, -419.78], [-358.62, 0.0, -410.3], [-331.97, 0.0, -409.43],
      [-204.54, 0.0, -416.85], [-152.51, 0.0, -413.24], [-146.92, 0.0, -406.37], [-142.44, 0.0, -379.03],
      [-138.27, 0.0, -372.88], [-122.84, 0.0, -368.56], [-87.33, 0.0, -368.06], [-70.38, 0.0, -362.93],
      [-40.31, 0.0, -338.85], [-27.79, 0.0, -323.18], [-9.86, 0.0, -287.92], [-2.85, 0.0, -263.63],
      [1.52, 0.0, -209.29],
    ],
    pitEntryT: 0.955,
    pitExitT: 0.056,
    drsZones: [
      { name: 'MAIN STRAIGHT DRS', startT: 0.93, endT: 0.07 },
      { name: 'BACK STRAIGHT 130R DRS', startT: 0.75, endT: 0.84 },
    ],
    brakingZoneTs: [0.08, 0.455, 0.67, 0.885],
    overpassCrossover: {
      x: -490.68,
      yTop: 9.8,
      z: -480.32,
      upperHeading: 2.682,
      lowerHeading: 0.547,
    },
  },

  MONACO: {
    meta: {
      id: 'MONACO',
      name: 'MONACO',
      circuitName: 'Circuit de Monaco',
      country: 'MONACO',
      laps: 3,
      corners: 19,
      topSpeedKmh: 295,
      characteristics: 'Monte Carlo Streets · Sainte-Dévote, Casino Square, Grand Hotel Hairpin, Tunnel & Rascasse',
      kerbPrimary: '#dc2626',
      kerbSecondary: '#f8fafc',
      grassBase: '#27303f',
      grassAlt: '#334155',
      skyTurbidity: 2.8,
      sunElevationDeg: 42,
      sunAzimuthDeg: 160,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 0.5, 215.0],
      [-10.0, 2.2, 272.0],       // Sainte-Devote entry
      [-36.0, 5.2, 304.0],       // Sainte-Devote apex
      [-58.0, 8.8, 362.0],       // Beau Rivage climb
      [-96.0, 16.5, 485.0],
      [-128.0, 24.5, 602.0],     // Massenet sweeping left
      [-126.0, 28.0, 680.0],
      [-158.0, 31.0, 745.0],     // Casino Square
      [-212.0, 30.0, 738.0],
      [-262.0, 25.0, 688.0],     // Mirabeau Haute
      [-298.0, 20.5, 642.0],
      [-336.0, 17.0, 616.0],     // Grand Hotel Hairpin approach
      [-378.0, 15.0, 636.0],     // Fairmont Hairpin outer apex (smooth sweep)
      [-374.0, 13.5, 686.0],     // Fairmont Hairpin exit
      [-342.0, 11.2, 728.0],
      [-398.0, 8.0, 764.0],      // Mirabeau Bas wide chicane
      [-482.0, 4.5, 746.0],      // Portier
      [-546.0, 2.4, 684.0],
      [-572.0, 1.8, 598.0],      // Tunnel entry
      [-552.0, 1.5, 435.0],      // Under the Loews Tunnel
      [-496.0, 1.4, 268.0],
      [-426.0, 1.4, 140.0],      // Harbor exit
      [-360.0, 1.4, 54.0],       // Nouvelle Chicane entry
      [-326.0, 1.4, 20.0],
      [-340.0, 1.4, -24.0],      // Nouvelle exit
      [-302.0, 1.4, -76.0],
      [-262.0, 1.4, -172.0],     // Tabac fast left
      [-218.0, 1.4, -234.0],
      [-188.0, 1.4, -310.0],     // Swimming Pool entry
      [-152.0, 1.4, -330.0],     // Swimming Pool apex 1
      [-148.0, 1.4, -392.0],     // Swimming Pool exit
      [-116.0, 1.2, -438.0],
      [-118.0, 0.8, -508.0],     // La Rascasse entry
      [-88.0, 0.5, -538.0],      // Rascasse hairpin
      [-49.0, 0.3, -508.0],      // Antony Noghes entry
      [-27.0, 0.1, -440.0],      // Antony Noghes exit
      [-4.0, 0.0, -345.0],
      [0.0, 0.0, -215.0],
    ],
    pitEntryT: 0.925,
    pitExitT: 0.052,
    drsZones: [{ name: 'BOULEVARD ALBERT 1ER DRS', startT: 0.92, endT: 0.06 }],
    brakingZoneTs: [0.075, 0.33, 0.61, 0.89],
  },

  INTERLAGOS: {
    meta: {
      id: 'INTERLAGOS',
      name: 'INTERLAGOS',
      circuitName: 'Autódromo José Carlos Pace',
      country: 'BRAZIL',
      laps: 3,
      corners: 15,
      topSpeedKmh: 338,
      characteristics: 'São Paulo Amphitheatre · Senna S, Curva do Sol, Reta Oposta, Ferradura & Junção',
      kerbPrimary: '#16a34a',
      kerbSecondary: '#facc15',
      grassBase: '#1e4626',
      grassAlt: '#275931',
      skyTurbidity: 4.2,
      sunElevationDeg: 36,
      sunAzimuthDeg: 110,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, -1.2, 235.0],        // Pit Straight braking
      [-32.0, -4.5, 305.0],      // Senna S left-right reversed cleanly clockwise around -X? Wait: real Interlagos clockwise-projected for pit corridor:
      [-76.0, -7.8, 322.0],      // Curva do Sol sweep
      [-115.0, -11.5, 388.0],
      [-104.0, -13.5, 468.0],    // Exit onto Reta Oposta
      [-160.0, -14.2, 575.0],    // Reta Oposta Back Straight (DRS)
      [-380.0, -12.8, 795.0],
      [-590.0, -10.5, 960.0],
      [-765.0, -9.0, 1020.0],    // Descida do Lago entry
      [-835.0, -11.5, 965.0],    // Descida do Lago apex
      [-810.0, -14.0, 865.0],
      [-695.0, -13.0, 680.0],    // Straight to Ferradura
      [-635.0, -10.5, 535.0],    // Ferradura
      [-685.0, -8.5, 455.0],
      [-635.0, -6.5, 365.0],     // Laranjinha
      [-515.0, -5.0, 315.0],     // Pinheirinho S-infield
      [-455.0, -6.2, 235.0],
      [-515.0, -8.5, 165.0],     // Bico de Pato hairpin
      [-480.0, -11.5, 88.0],
      [-375.0, -13.8, 28.0],     // Mergulho
      [-325.0, -15.5, -68.0],
      [-322.0, -16.8, -195.0],   // Juncao approach
      [-265.0, -16.2, -262.0],   // Juncao apex
      [-165.0, -13.0, -305.0],   // Subida dos Boxes climb
      [-62.0, -6.5, -295.0],
      [-12.0, -1.8, -225.0],
      [0.0, -0.4, -140.0],
    ],
    pitEntryT: 0.925,
    pitExitT: 0.054,
    drsZones: [
      { name: 'RETA OPOSTA DRS', startT: 0.16, endT: 0.31 },
      { name: 'MAIN STRAIGHT DRS', startT: 0.89, endT: 0.05 },
    ],
    brakingZoneTs: [0.068, 0.34, 0.62, 0.81],
  },

  REDBULLRING: {
    meta: {
      id: 'REDBULLRING',
      name: 'RED BULL RING',
      circuitName: 'Red Bull Ring Spielberg',
      country: 'AUSTRIA',
      laps: 3,
      corners: 10,
      topSpeedKmh: 332,
      characteristics: 'Styrian Alps · +48m Alpine Climb, Niki Lauda, Remus Hairpin, Rauch & Rindt',
      kerbPrimary: '#dc2626',
      kerbSecondary: '#f8fafc',
      grassBase: '#214526',
      grassAlt: '#2a5630',
      skyTurbidity: 3.1,
      sunElevationDeg: 38,
      sunAzimuthDeg: 145,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 7.5, 365.0],         // Uphill Pit Straight
      [-30.0, 14.5, 458.0],      // T1 Niki Lauda Kurve
      [-108.0, 20.0, 515.0],
      [-356.0, 34.0, 700.0],     // Steep uphill climb T1->T3
      [-575.0, 45.5, 868.0],
      [-682.0, 48.0, 918.0],     // T3 Remus Hairpin entry
      [-732.0, 47.5, 882.0],     // Remus apex
      [-706.0, 44.5, 794.0],
      [-538.0, 33.5, 525.0],     // Long DRS descent toward T4
      [-400.0, 25.0, 294.0],
      [-425.0, 22.0, 198.0],     // T4 Rauch braking
      [-522.0, 20.5, 165.0],     // T4 exit
      [-612.0, 18.0, 94.0],      // T5-T6 Würth-Kurve
      [-668.0, 15.0, -44.0],     // T7 sweeping downhill
      [-618.0, 12.0, -182.0],
      [-506.0, 9.0, -262.0],     // T8 infield fast flick
      [-400.0, 6.5, -356.0],
      [-256.0, 3.8, -450.0],     // T9 Rindt approach
      [-135.0, 1.8, -465.0],     // T10 final corner
      [-42.0, 0.6, -400.0],
      [-5.0, 0.1, -262.0],
    ],
    pitEntryT: 0.945,
    pitExitT: 0.052,
    drsZones: [
      { name: 'UPHILL STRAIGHT DRS', startT: 0.08, endT: 0.21 },
      { name: 'SCHLOSSGOLD DESCENT DRS', startT: 0.30, endT: 0.43 },
      { name: 'MAIN STRAIGHT DRS', startT: 0.92, endT: 0.05 },
    ],
    brakingZoneTs: [0.068, 0.24, 0.45, 0.87],
  },

  MELBOURNE: {
    meta: {
      id: 'MELBOURNE',
      name: 'ALBERT PARK',
      circuitName: 'Albert Park Circuit Melbourne',
      country: 'AUSTRALIA',
      laps: 3,
      corners: 14,
      topSpeedKmh: 334,
      characteristics: 'Lakeside Park · Jones Chicane, Sports Centre, Lakeside Sweep & Ascari',
      kerbPrimary: '#0284c7',
      kerbSecondary: '#facc15',
      grassBase: '#1e402a',
      grassAlt: '#275238',
      skyTurbidity: 3.8,
      sunElevationDeg: 34,
      sunAzimuthDeg: 130,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 0.0, 265.0],         // Main Pit Straight
      [-30.0, 0.0, 345.0],       // Turn 1 Jones
      [-85.0, 0.2, 365.0],       // Turn 2 Brabham
      [-112.0, 0.4, 430.0],
      [-125.0, 0.6, 680.0],      // Straight into T3
      [-175.0, 0.8, 765.0],      // Turn 3-4 Sports Centre
      [-245.0, 1.0, 745.0],
      [-310.0, 1.2, 815.0],      // Turn 5 fast right
      [-430.0, 1.4, 835.0],
      [-525.0, 1.4, 765.0],      // Turn 6-7 chicane
      [-655.0, 1.4, 650.0],      // Blistering Lakeside Drive sweep
      [-790.0, 1.4, 465.0],
      [-860.0, 1.4, 245.0],      // Fast Turn 9-10 sweeping chicane
      [-825.0, 1.3, 65.0],
      [-865.0, 1.1, -95.0],
      [-815.0, 0.9, -225.0],     // Turn 11-12 Waite-Clark
      [-705.0, 0.7, -305.0],
      [-555.0, 0.5, -370.0],     // Turn 13 braking
      [-445.0, 0.4, -395.0],
      [-365.0, 0.3, -455.0],     // Turn 14 Ascari
      [-235.0, 0.2, -460.0],
      [-120.0, 0.1, -395.0],     // Prost–Stewart final complex
      [-55.0, 0.0, -335.0],
      [-8.0, 0.0, -240.0],
      [0.0, 0.0, -140.0],
    ],
    pitEntryT: 0.945,
    pitExitT: 0.052,
    drsZones: [
      { name: 'SPORTS CENTRE DRS', startT: 0.11, endT: 0.20 },
      { name: 'LAKESIDE DRIVE DRS', startT: 0.40, endT: 0.56 },
      { name: 'MAIN STRAIGHT DRS', startT: 0.92, endT: 0.05 },
    ],
    brakingZoneTs: [0.065, 0.22, 0.62, 0.87],
  },

  MONTREAL: {
    meta: {
      id: 'MONTREAL',
      name: 'MONTREAL',
      circuitName: 'Circuit Gilles Villeneuve',
      country: 'CANADA',
      laps: 3,
      corners: 14,
      topSpeedKmh: 342,
      characteristics: 'Île Notre-Dame · Senna S, Casino Hairpin & Wall of Champions Chicane',
      kerbPrimary: '#e11d48',
      kerbSecondary: '#f8fafc',
      grassBase: '#224229',
      grassAlt: '#2c5435',
      skyTurbidity: 4.0,
      sunElevationDeg: 30,
      sunAzimuthDeg: 140,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 0.0, 215.0],         // Main Pit Straight
      [-28.0, 0.2, 295.0],       // Senna Curve T1-T2
      [-86.0, 0.4, 305.0],
      [-115.0, 0.6, 375.0],
      [-145.0, 0.8, 520.0],      // Run down to T3-T4
      [-190.0, 1.0, 585.0],      // T3-T4 chicane
      [-172.0, 1.1, 645.0],
      [-225.0, 1.2, 745.0],      // Sweeping T5 onto T6
      [-205.0, 1.2, 875.0],      // T6-T7 chicane
      [-155.0, 1.2, 925.0],
      [-185.0, 1.2, 1085.0],     // T8-T9 chicane
      [-225.0, 1.2, 1145.0],
      [-205.0, 1.2, 1275.0],     // Approach L'Epingle Hairpin
      [-245.0, 1.2, 1345.0],     // L'Epingle (T10) hairpin apex
      [-310.0, 1.1, 1320.0],
      [-318.0, 1.0, 1190.0],     // Exit onto massive Casino Straight
      [-295.0, 0.8, 780.0],
      [-240.0, 0.6, 360.0],
      [-165.0, 0.4, -40.0],
      [-125.0, 0.2, -195.0],     // Wall of Champions chicane entry
      [-72.0, 0.1, -245.0],      // Chicane apex 1
      [-48.0, 0.0, -210.0],      // Wall of Champions exit
      [-10.0, 0.0, -175.0],
    ],
    pitEntryT: 0.94,
    pitExitT: 0.052,
    drsZones: [
      { name: 'CASINO BACK STRAIGHT DRS', startT: 0.57, endT: 0.78 },
      { name: 'MAIN STRAIGHT DRS', startT: 0.91, endT: 0.05 },
    ],
    brakingZoneTs: [0.062, 0.47, 0.82],
  },

  SINGAPORE: {
    meta: {
      id: 'SINGAPORE',
      name: 'MARINA BAY',
      circuitName: 'Marina Bay Street Circuit',
      country: 'SINGAPORE',
      laps: 3,
      corners: 19,
      topSpeedKmh: 312,
      characteristics: 'Night Race · Sheares Corner, Raffles Blvd, Padang & Anderson Bridge',
      kerbPrimary: '#f59e0b',
      kerbSecondary: '#3b82f6',
      grassBase: '#1a2433',
      grassAlt: '#243247',
      skyTurbidity: 2.2,
      sunElevationDeg: 2,
      sunAzimuthDeg: 90,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 0.0, 312.0],         // Pit Straight under floodlights
      [-42.0, 0.2, 410.0],       // Sheares T1-T2-T3 chicane
      [-102.0, 0.3, 396.0],
      [-132.0, 0.4, 488.0],
      [-166.0, 0.5, 728.0],      // Raffles Boulevard (DRS)
      [-215.0, 0.6, 962.0],
      [-306.0, 0.8, 1034.0],     // Memorial T7 heavy braking
      [-404.0, 0.8, 982.0],      // T8-T9 right-left
      [-462.0, 0.7, 878.0],
      [-558.0, 0.6, 812.0],      // Singapore Sling / Nicoll Hwy
      [-670.0, 0.5, 734.0],
      [-748.0, 0.4, 592.0],      // Anderson Bridge hairpin
      [-786.0, 0.3, 435.0],
      [-708.0, 0.2, 306.0],      // Fullerton Waterfront Straight
      [-610.0, 0.2, 144.0],
      [-540.0, 0.2, -39.0],      // Esplanade Drive
      [-448.0, 0.2, -215.0],     // Marina Promontory
      [-332.0, 0.1, -318.0],     // Bayfront sweeping right-lefts
      [-215.0, 0.1, -370.0],
      [-110.0, 0.0, -402.0],     // Final double-right onto straight
      [-32.0, 0.0, -345.0],
      [0.0, 0.0, -220.0],
    ],
    pitEntryT: 0.935,
    pitExitT: 0.055,
    drsZones: [
      { name: 'RAFFLES BOULEVARD DRS', startT: 0.14, endT: 0.25 },
      { name: 'ESPLANADE WATERFRONT DRS', startT: 0.58, endT: 0.71 },
      { name: 'PIT STRAIGHT DRS', startT: 0.91, endT: 0.05 },
    ],
    brakingZoneTs: [0.068, 0.27, 0.50, 0.85],
  },

  ABUDHABI: {
    meta: {
      id: 'ABUDHABI',
      name: 'YAS MARINA',
      circuitName: 'Yas Marina Circuit Abu Dhabi',
      country: 'ABU DHABI',
      laps: 3,
      corners: 16,
      topSpeedKmh: 336,
      characteristics: 'Twilight Finale · North Hairpin, Twin Back Straights, Marsa Corner & Yas Hotel',
      kerbPrimary: '#eab308',
      kerbSecondary: '#0284c7',
      grassBase: '#332e24',
      grassAlt: '#403a2d',
      skyTurbidity: 3.0,
      sunElevationDeg: 14,
      sunAzimuthDeg: 245,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 0.2, 300.0],         // Main Start Straight
      [-44.0, 0.6, 410.0],       // Turn 1 braking
      [-120.0, 1.5, 448.0],
      [-215.0, 3.0, 578.0],      // T2-T3 sweeping hill climb
      [-306.0, 3.6, 734.0],
      [-396.0, 3.0, 812.0],      // T5 North Hairpin approach
      [-462.0, 2.2, 845.0],      // North Hairpin apex
      [-514.0, 1.5, 800.0],
      [-728.0, 1.2, 702.0],      // 1.2km Twin Back Straight 1
      [-1078.0, 1.0, 578.0],
      [-1208.0, 0.8, 508.0],     // T6-T7 Chicane braking
      [-1202.0, 0.8, 430.0],
      [-1118.0, 0.8, 325.0],     // Twin Back Straight 2
      [-832.0, 0.8, 58.0],
      [-624.0, 0.8, -143.0],     // T9 Marsa banked hairpin
      [-592.0, 0.8, -240.0],
      [-514.0, 0.8, -305.0],
      [-403.0, 0.6, -312.0],     // Yas Marina waterfront
      [-318.0, 0.5, -403.0],
      [-228.0, 0.4, -448.0],     // Passing under Yas Viceroy Hotel canopy
      [-136.0, 0.2, -403.0],
      [-58.0, 0.1, -358.0],      // Final T15-T16 corners
      [-8.0, 0.0, -273.0],
    ],
    pitEntryT: 0.945,
    pitExitT: 0.052,
    drsZones: [
      { name: 'BACK STRAIGHT 1 DRS', startT: 0.28, endT: 0.42 },
      { name: 'BACK STRAIGHT 2 DRS', startT: 0.49, endT: 0.62 },
    ],
    brakingZoneTs: [0.072, 0.44, 0.64, 0.89],
  },

  AUSTIN: {
    meta: {
      id: 'AUSTIN',
      name: 'COTA',
      circuitName: 'Circuit of the Americas Austin',
      country: 'USA',
      laps: 3,
      corners: 20,
      topSpeedKmh: 335,
      characteristics: 'Texas Hill Country · Steep +32m Turn 1 Climb, Esses Sequence, 1km Straight & Stadium',
      kerbPrimary: '#2563eb',
      kerbSecondary: '#dc2626',
      grassBase: '#363223',
      grassAlt: '#443f2c',
      skyTurbidity: 4.5,
      sunElevationDeg: 44,
      sunAzimuthDeg: 170,
    },
    controlPoints: [
      [0.0, 0.0, 0.0],
      [0.0, 14.0, 343.0],        // Steep Climb to Turn 1
      [-24.0, 29.5, 455.0],      // Turn 1 Big Red Peak (+32m!)
      [-95.0, 31.0, 468.0],      // Turn 1 hairpin apex
      [-130.0, 25.0, 376.0],     // Downhill exit into T2
      [-185.0, 19.0, 284.0],     // High-speed Esses snake
      [-284.0, 14.5, 244.0],
      [-376.0, 11.5, 297.0],
      [-482.0, 9.0, 244.0],
      [-588.0, 7.2, 297.0],
      [-720.0, 5.8, 330.0],      // Approach T11 Hairpin
      [-805.0, 5.0, 317.0],      // T11 Hairpin apex
      [-798.0, 4.6, 224.0],
      [-706.0, 4.0, -158.0],     // 1km Back Straight
      [-600.0, 3.4, -554.0],
      [-548.0, 3.0, -739.0],     // T12 Heavy Braking
      [-455.0, 2.8, -766.0],
      [-410.0, 2.6, -666.0],     // Stadium T13-T15 technical complex
      [-324.0, 2.4, -660.0],
      [-297.0, 2.0, -554.0],     // Triple-apex Carousel (T16-T18)
      [-192.0, 1.4, -548.0],
      [-125.0, 0.8, -475.0],
      [-86.0, 0.4, -356.0],      // T19-T20 onto Pit Straight
      [-16.0, 0.1, -270.0],
    ],
    pitEntryT: 0.945,
    pitExitT: 0.052,
    drsZones: [
      { name: 'BACK STRAIGHT DRS', startT: 0.47, endT: 0.63 },
      { name: 'MAIN STRAIGHT DRS', startT: 0.91, endT: 0.05 },
    ],
    brakingZoneTs: [0.068, 0.40, 0.65, 0.88],
  },
};

export const TRACK_LIST: TrackMetadata[] = Object.values(TRACK_DEFINITIONS).map((d) => d.meta);

export class RaceTrack {
  readonly id: TrackId;
  readonly meta: TrackMetadata;
  readonly def: TrackDefinition;
  readonly curve: THREE.CatmullRomCurve3;
  readonly pitCurve: THREE.CatmullRomCurve3;
  readonly samples: TrackSample[] = [];
  readonly pitSamples: PitSample[] = [];
  readonly totalLength: number;
  readonly pitLength: number;
  readonly pitBoxPos: THREE.Vector3;
  readonly pitBuildingPos: THREE.Vector3;
  readonly drsZones: DrsZone[];
  readonly brakingZoneTs: number[];

  constructor(trackId: TrackId = 'MONZA', sampleCount = 1200) {
    const def = TRACK_DEFINITIONS[trackId];
    this.def = def;
    this.id = trackId;
    this.meta = def.meta;
    this.drsZones = def.drsZones;
    this.brakingZoneTs = def.brakingZoneTs;

    const pts = def.controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    this.totalLength = this.curve.getLength();

    const pitSpan = (1 - def.pitEntryT) + def.pitExitT;
    const pitProfile = [
      { u: 0.0, offset: 3.5 },
      { u: 0.14, offset: 12.0 },
      { u: 0.28, offset: 22.5 },
      { u: 0.42, offset: 24.0 },
      { u: 0.56, offset: 24.0 },
      { u: 0.72, offset: 22.5 },
      { u: 0.86, offset: 12.0 },
      { u: 1.0, offset: 3.5 },
    ];
    const pitPts = pitProfile.map(({ u, offset }) => {
      const t = (def.pitEntryT + u * pitSpan) % 1;
      const p = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      const hLen = Math.hypot(tan.x, tan.z) || 1;
      const nx = -(tan.z / hLen);
      const nz = tan.x / hLen;
      return new THREE.Vector3(p.x - nx * offset, p.y, p.z - nz * offset);
    });
    this.pitCurve = new THREE.CatmullRomCurve3(pitPts, false, 'centripetal');
    this.pitLength = this.pitCurve.getLength();

    const boxPt = this.pitCurve.getPointAt(0.54);
    const boxTan = this.pitCurve.getTangentAt(0.54).normalize();
    const boxHLen = Math.hypot(boxTan.x, boxTan.z) || 1;
    const boxNx = -(boxTan.z / boxHLen);
    const boxNz = boxTan.x / boxHLen;
    this.pitBoxPos = new THREE.Vector3(boxPt.x, boxPt.y, boxPt.z);
    this.pitBuildingPos = new THREE.Vector3(boxPt.x - boxNx * 12, boxPt.y, boxPt.z - boxNz * 12);

    let accumDist = 0;
    let prevPt = this.curve.getPointAt(0);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      const pt = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      if (i > 0) {
        accumDist += pt.distanceTo(prevPt);
      }
      prevPt = pt;

      const hLen = Math.hypot(tan.x, tan.z) || 1;
      const hx = tan.x / hLen;
      const hz = tan.z / hLen;
      const nx = -hz;
      const nz = hx;

      this.samples.push({
        t,
        x: pt.x,
        y: pt.y,
        z: pt.z,
        tx: tan.x,
        ty: tan.y,
        tz: tan.z,
        nx,
        nz,
        curvature: 0,
        distance: accumDist,
      });
    }

    const n = this.samples.length;
    const ds = this.totalLength / n;
    for (let i = 0; i < n; i++) {
      const prev = this.samples[(i - 2 + n) % n];
      const next = this.samples[(i + 2) % n];
      const a1 = Math.atan2(prev.tx, prev.tz);
      const a2 = Math.atan2(next.tx, next.tz);
      let da = a2 - a1;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      this.samples[i].curvature = da / (4 * ds);
    }

    const pitCount = 140;
    for (let i = 0; i < pitCount; i++) {
      const t = i / (pitCount - 1);
      const pt = this.pitCurve.getPointAt(t);
      const tan = this.pitCurve.getTangentAt(t).normalize();
      const hLen = Math.hypot(tan.x, tan.z) || 1;
      const hx = tan.x / hLen;
      const hz = tan.z / hLen;
      this.pitSamples.push({
        t,
        x: pt.x,
        y: pt.y,
        z: pt.z,
        tx: hx,
        tz: hz,
        nx: -hz,
        nz: hx,
      });
    }
  }

  getSampleAtT(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.samples.length) % this.samples.length;
    return this.samples[idx];
  }

  getInterpolatedYAtT(t: number): number {
    const n = this.samples.length;
    const wrapped = ((t % 1) + 1) % 1;
    const exact = wrapped * n;
    const i0 = Math.floor(exact) % n;
    const i1 = (i0 + 1) % n;
    const frac = exact - Math.floor(exact);
    return this.samples[i0].y + (this.samples[i1].y - this.samples[i0].y) * frac;
  }

  projectOntoTrack(
    x: number,
    z: number,
    hintT?: number,
    hintY?: number,
  ): {
    sample: TrackSample;
    lateralOffset: number;
    absDist: number;
    inPitLane: boolean;
    pitLateralOffset: number;
    pitT: number;
    inPitBox: boolean;
    surface: SurfaceType;
    groundY: number;
    slopeTy: number;
  } {
    const n = this.samples.length;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintT !== undefined) {
      const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * n);
      const window = 68;
      for (let offset = -window; offset <= window; offset++) {
        const idx = (centerIdx + offset + n) % n;
        const s = this.samples[idx];
        const dx = x - s.x;
        const dz = z - s.z;
        const dy = hintY !== undefined ? (s.y - hintY) * 2.5 : 0;
        const dSq = dx * dx + dz * dz + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 550) {
      bestDistSq = Infinity;
      for (let i = 0; i < n; i++) {
        const s = this.samples[i];
        const dx = x - s.x;
        const dz = z - s.z;
        const dy = hintY !== undefined ? (s.y - hintY) * 3.0 : 0;
        const dSq = dx * dx + dz * dz + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const sample = this.samples[bestIdx];
    const dx = x - sample.x;
    const dz = z - sample.z;
    const lateralOffset = dx * sample.nx + dz * sample.nz;
    const absDist = Math.abs(lateralOffset);

    // Smooth longitudinal interpolation between adjacent track samples so elevation changes never step-jump
    const longDot = dx * sample.tx + dz * sample.tz;
    const neighborIdx = longDot >= 0 ? (bestIdx + 1) % n : (bestIdx - 1 + n) % n;
    const neighbor = this.samples[neighborIdx];
    const segX = neighbor.x - sample.x;
    const segZ = neighbor.z - sample.z;
    const segLenSq = segX * segX + segZ * segZ;
    const segFrac = segLenSq > 1e-6 ? Math.max(0, Math.min(1, (dx * segX + dz * segZ) / segLenSq)) : 0;
    const smoothTrackY = sample.y + (neighbor.y - sample.y) * segFrac;
    const slopeTy = sample.ty + (neighbor.ty - sample.ty) * segFrac;

    let pitBestDistSq = Infinity;
    let pitBestIdx = 0;
    for (let i = 0; i < this.pitSamples.length; i++) {
      const ps = this.pitSamples[i];
      const pdx = x - ps.x;
      const pdz = z - ps.z;
      const dSq = pdx * pdx + pdz * pdz;
      if (dSq < pitBestDistSq) {
        pitBestDistSq = dSq;
        pitBestIdx = i;
      }
    }

    const pitSample = this.pitSamples[pitBestIdx];
    const pdx = x - pitSample.x;
    const pdz = z - pitSample.z;
    const pitLateralOffset = pdx * pitSample.nx + pdz * pitSample.nz;
    const pitAbsDist = Math.abs(pitLateralOffset);
    const pitLongDot = pdx * pitSample.tx + pdz * pitSample.tz;
    const pitNeighborIdx =
      pitLongDot >= 0
        ? Math.min(this.pitSamples.length - 1, pitBestIdx + 1)
        : Math.max(0, pitBestIdx - 1);
    const pitNeighbor = this.pitSamples[pitNeighborIdx];
    const pSegX = pitNeighbor.x - pitSample.x;
    const pSegZ = pitNeighbor.z - pitSample.z;
    const pSegLenSq = pSegX * pSegX + pSegZ * pSegZ;
    const pSegFrac = pSegLenSq > 1e-6 ? Math.max(0, Math.min(1, (pdx * pSegX + pdz * pSegZ) / pSegLenSq)) : 0;
    const smoothPitY = pitSample.y + (pitNeighbor.y - pitSample.y) * pSegFrac;

    const inDedicatedPitSection = pitSample.t >= 0.18 && pitSample.t <= 0.82;
    const inPitEntryExitChute =
      pitSample.t >= 0.06 &&
      pitSample.t <= 0.94 &&
      lateralOffset < -(TRACK_HALF_WIDTH + 1.55);
    const inPitLane =
      (inDedicatedPitSection || inPitEntryExitChute) &&
      pitAbsDist <= PIT_HALF_WIDTH &&
      Math.hypot(pdx, pdz) <= PIT_HALF_WIDTH + 4;

    const distToBox = Math.hypot(x - this.pitBoxPos.x, z - this.pitBoxPos.z);
    const inPitBox = inPitLane && distToBox <= 9.0;

    let surface: SurfaceType = 'OFFTRACK';
    if (inPitLane) {
      surface = 'PITLANE';
    } else if (absDist <= TRACK_HALF_WIDTH) {
      surface = 'ASPHALT';
    } else if (absDist <= TRACK_HALF_WIDTH + KERB_WIDTH) {
      surface = 'KERB';
    } else {
      surface = 'OFFTRACK';
    }

    const groundY = inPitLane ? smoothPitY : smoothTrackY;

    return {
      sample,
      lateralOffset,
      absDist,
      inPitLane,
      pitLateralOffset,
      pitT: pitSample.t,
      inPitBox,
      surface,
      groundY,
      slopeTy,
    };
  }

  isInDrsZone(t: number): boolean {
    const wrapped = ((t % 1) + 1) % 1;
    for (const z of this.drsZones) {
      if (z.startT > z.endT) {
        if (wrapped >= z.startT || wrapped <= z.endT) return true;
      } else {
        if (wrapped >= z.startT && wrapped <= z.endT) return true;
      }
    }
    return false;
  }

  getStartGridTransform(gridSlotIndex: number): { x: number; y: number; z: number; heading: number } {
    const startT = 0.996;
    const slotSpacingM = 7.2;
    const tOffset = (gridSlotIndex * slotSpacingM) / this.totalLength;
    const t = ((startT - tOffset) % 1 + 1) % 1;
    const s = this.getSampleAtT(t);
    const side = gridSlotIndex % 2 === 0 ? -2.6 : 2.6;
    return {
      x: s.x + s.nx * side,
      y: s.y,
      z: s.z + s.nz * side,
      heading: Math.atan2(s.tx, s.tz),
    };
  }
}

export const TRACK_INSTANCES: Record<TrackId, RaceTrack> = {
  MONZA: new RaceTrack('MONZA'),
  SILVERSTONE: new RaceTrack('SILVERSTONE'),
  SPA: new RaceTrack('SPA'),
  SUZUKA: new RaceTrack('SUZUKA'),
  MONACO: new RaceTrack('MONACO'),
  INTERLAGOS: new RaceTrack('INTERLAGOS'),
  REDBULLRING: new RaceTrack('REDBULLRING'),
  MELBOURNE: new RaceTrack('MELBOURNE'),
  MONTREAL: new RaceTrack('MONTREAL'),
  SINGAPORE: new RaceTrack('SINGAPORE'),
  ABUDHABI: new RaceTrack('ABUDHABI'),
  AUSTIN: new RaceTrack('AUSTIN'),
};

export const SHARED_TRACK = TRACK_INSTANCES.MONZA;

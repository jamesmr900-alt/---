/* Библиотека устройств для схем (лицевые панели из библиотек sPlan инженера Maytoni).
   Клеммы: side — сторона корпуса, at — положение вдоль стороны (0…1), id — для ссылок в проводах, label — подпись на клемме. */
window.MT_DEV = {
  '721008': { title: 'Мастер-контроллер DALI (ПК)', face: 'maytoni/721008.png', w: 210, terms: [
    { id: 'DA+', side: 'bottom', at: 0.07 }, { id: 'DA-', side: 'bottom', at: 0.17 }, { id: 'L', side: 'bottom', at: 0.66 }, { id: 'N', side: 'bottom', at: 0.91 }] },
  '721010': { title: 'Мастер-контроллер SMART DALI', face: 'maytoni/721010.png', w: 210, terms: [
    { id: 'V-', side: 'bottom', at: 0.12 }, { id: 'V+', side: 'bottom', at: 0.23 }, { id: 'DA1', label: 'DA', side: 'bottom', at: 0.79 }, { id: 'DA2', label: 'DA', side: 'bottom', at: 0.9 },
    { id: 'ETH1', label: 'Ethernet', side: 'top', at: 0.32 }, { id: 'ETH2', label: 'Ethernet', side: 'top', at: 0.66 }] },
  '721012': { title: 'Блок питания шины DALI', face: 'maytoni/721012.png', w: 250, terms: [
    { id: 'L', side: 'left', at: 0.1 }, { id: 'N', side: 'left', at: 0.36 }, { id: 'DA-', side: 'right', at: 0.12 }, { id: 'DA+', side: 'right', at: 0.38 }] },
  '721013': { title: 'Усилитель (ретранслятор) DALI', face: 'maytoni/721013.png', w: 250, terms: [
    { id: 'L', side: 'left', at: 0.08 }, { id: 'N', side: 'left', at: 0.3 }, { id: 'DA1', side: 'left', at: 0.53 }, { id: 'DA2', side: 'left', at: 0.75 },
    { id: 'DA-', side: 'right', at: 0.17 }, { id: 'DA+', side: 'right', at: 0.35 }] },
  '721017': { title: 'Контроллер DALI DT8 4 канала', face: 'maytoni/721017.png', w: 250, terms: [
    { id: 'W-', side: 'left', at: 0.06 }, { id: 'B-', side: 'left', at: 0.15 }, { id: 'G-', side: 'left', at: 0.24 }, { id: 'R-', side: 'left', at: 0.33 }, { id: '+', side: 'left', at: 0.42 },
    { id: 'V-', side: 'left', at: 0.62 }, { id: 'V+', side: 'left', at: 0.78 }, { id: 'DA1', label: 'DA', side: 'right', at: 0.58 }, { id: 'DA2', label: 'DA', side: 'right', at: 0.7 }] },
  '721018': { title: 'Диммер DALI TRIAC (DIN)', face: 'maytoni/721018.png', w: 70, terms: [
    { id: 'N', side: 'top', at: 0.2 }, { id: 'L', side: 'top', at: 0.8 }, { id: 'OUT', side: 'bottom', at: 0.15 }, { id: 'N2', label: 'N', side: 'bottom', at: 0.4 },
    { id: 'DA1', label: 'DA', side: 'bottom', at: 0.65 }, { id: 'DA2', label: 'DA', side: 'bottom', at: 0.88 }] },
  '721019': { title: 'Диммер DALI / Push-dim TRIAC', face: 'maytoni/721019.png', w: 210, terms: [
    { id: 'OUT', side: 'bottom', at: 0.08 }, { id: 'L', side: 'bottom', at: 0.18 }, { id: 'L2', label: 'L', side: 'bottom', at: 0.27 }, { id: 'N', side: 'bottom', at: 0.36 }, { id: 'N2', label: 'N', side: 'bottom', at: 0.45 },
    { id: 'DA1', label: 'DA', side: 'left', at: 0.55 }, { id: 'DA2', label: 'DA', side: 'left', at: 0.68 }] },
  '721021': { title: 'Релейный модуль DALI 4×12A', face: 'maytoni/721021.png', w: 210, terms: [
    { id: 'R1a', label: '1', side: 'top', at: 0.07 }, { id: 'R1b', label: '1', side: 'top', at: 0.15 }, { id: 'R2a', label: '2', side: 'top', at: 0.27 }, { id: 'R2b', label: '2', side: 'top', at: 0.35 },
    { id: 'R3a', label: '3', side: 'top', at: 0.47 }, { id: 'R3b', label: '3', side: 'top', at: 0.55 }, { id: 'R4a', label: '4', side: 'top', at: 0.67 }, { id: 'R4b', label: '4', side: 'top', at: 0.75 },
    { id: 'L', side: 'bottom', at: 0.08 }, { id: 'N', side: 'bottom', at: 0.3 }, { id: 'DA1', label: 'DA', side: 'bottom', at: 0.62 }, { id: 'DA2', label: 'DA', side: 'bottom', at: 0.72 },
    { id: 'DA3', label: 'DA', side: 'bottom', at: 0.82 }, { id: 'DA4', label: 'DA', side: 'bottom', at: 0.92 }] },
  '721047': { title: 'Конвертер Push-dim → DALI (4 кнопки)', face: 'maytoni/721047.png', w: 230, terms: [
    { id: 'DA1', label: 'DA', side: 'bottom', at: 0.14 }, { id: 'DA2', label: 'DA', side: 'bottom', at: 0.2 }, { id: 'K1', side: 'bottom', at: 0.27 }, { id: 'K2', side: 'bottom', at: 0.33 },
    { id: 'K3', side: 'bottom', at: 0.39 }, { id: 'K4', side: 'bottom', at: 0.45 }, { id: 'COM', side: 'bottom', at: 0.52 }] },
  '725006': { title: 'Блок питания DALI DT8 24В 60Вт', face: 'maytoni/725006.png', w: 380, terms: [
    { id: 'CCT', side: 'left', at: 0.15 }, { id: 'DA1', label: 'DA', side: 'left', at: 0.32 }, { id: 'DA2', label: 'DA', side: 'left', at: 0.5 }, { id: 'N', label: 'AC-N', side: 'left', at: 0.68 }, { id: 'L', label: 'AC-L', side: 'left', at: 0.86 },
    { id: '+', label: 'LED+', side: 'right', at: 0.25 }, { id: 'CW', label: 'CW-', side: 'right', at: 0.5 }, { id: 'WW', label: 'WW-', side: 'right', at: 0.75 }] },
  '725015': { title: 'Блок питания DALI DT8 24В 240Вт', face: 'maytoni/725015.png', w: 400, terms: [
    { id: 'CCT', side: 'left', at: 0.12 }, { id: 'DA1', label: 'DA', side: 'left', at: 0.3 }, { id: 'DA2', label: 'DA', side: 'left', at: 0.48 }, { id: 'N', label: 'AC-N', side: 'left', at: 0.66 }, { id: 'L', label: 'AC-L', side: 'left', at: 0.84 },
    { id: '+', label: 'LED+', side: 'right', at: 0.25 }, { id: 'CW', label: 'CW-', side: 'right', at: 0.5 }, { id: 'WW', label: 'WW-', side: 'right', at: 0.75 }] },
  '734006': { title: 'Блок питания TRIAC 24В 50Вт', face: 'maytoni/734006.png', w: 250, terms: [
    { id: 'N', side: 'left', at: 0.3 }, { id: 'L', side: 'left', at: 0.7 }, { id: '+', side: 'right', at: 0.3 }, { id: '-', side: 'right', at: 0.7 }] },
  '742002': { title: 'Wi-Fi контроллер RGB/MIX 12–48В', face: 'maytoni/742002.png', w: 300, terms: [
    { id: 'V+', side: 'left', at: 0.12 }, { id: 'V-', side: 'left', at: 0.3 }, { id: 'PUSH', label: 'Push', side: 'left', at: 0.62 }, { id: 'COM', side: 'left', at: 0.75 },
    { id: '+', side: 'right', at: 0.12 }, { id: 'R', side: 'right', at: 0.32 }, { id: 'G', side: 'right', at: 0.48 }, { id: 'B', side: 'right', at: 0.64 }, { id: 'W', label: 'W/WW', side: 'right', at: 0.8 }] },
  '771001': { title: 'Zigbee контроллер 5 каналов MIX', face: 'maytoni/771001.png', w: 260, terms: [
    { id: 'V-', side: 'right', at: 0.08 }, { id: 'V+', side: 'right', at: 0.22 }, { id: '+', side: 'right', at: 0.45 }, { id: 'C1', label: '1', side: 'right', at: 0.55 }, { id: 'C2', label: '2', side: 'right', at: 0.65 },
    { id: 'C3', label: '3', side: 'right', at: 0.75 }, { id: 'C4', label: '4', side: 'right', at: 0.85 }, { id: 'C5', label: '5', side: 'right', at: 0.95 }, { id: 'PUSH', label: 'Push', side: 'left', at: 0.78 }, { id: 'GND', side: 'left', at: 0.9 }] },
  '821015': { title: 'Блок питания 24В 30Вт', face: 'maytoni/821015.png', w: 130, terms: [
    { id: '+', label: '+V', side: 'top', at: 0.55 }, { id: '-', label: '-V', side: 'top', at: 0.8 }, { id: 'L', side: 'bottom', at: 0.45 }, { id: 'N', side: 'bottom', at: 0.75 }] },
  'MD003': { title: 'Wi-Fi выключатель 3 канала', face: 'maytoni/MD003.png', w: 210, terms: [
    { id: 'L2', side: 'bottom', at: 0.07 }, { id: 'L1', side: 'bottom', at: 0.23 }, { id: 'L', side: 'bottom', at: 0.38 }, { id: 'L3', side: 'bottom', at: 0.55 }, { id: 'N', side: 'bottom', at: 0.72 }, { id: 'COM', side: 'bottom', at: 0.9 },
    { id: 'S1', side: 'right', at: 0.2 }, { id: 'S2', side: 'right', at: 0.28 }, { id: 'S3', side: 'right', at: 0.36 }] },
  'MD004': { title: 'Wi-Fi выключатель 4 канала', face: 'maytoni/MD004.png', w: 210, terms: [
    { id: 'L1', side: 'bottom', at: 0.07 }, { id: 'L2', side: 'bottom', at: 0.25 }, { id: 'L3', side: 'bottom', at: 0.4 }, { id: 'L4', side: 'bottom', at: 0.56 }, { id: 'L', side: 'bottom', at: 0.73 }, { id: 'N', side: 'bottom', at: 0.92 },
    { id: 'COM', side: 'right', at: 0.18 }, { id: 'S1', side: 'right', at: 0.26 }, { id: 'S2', side: 'right', at: 0.34 }, { id: 'S3', side: 'right', at: 0.42 }, { id: 'S4', side: 'right', at: 0.5 }] },
  'MSN002': { title: 'Wi-Fi выключатель 2 канала', face: 'maytoni/MSN002.png', w: 180, terms: [
    { id: 'L2', side: 'bottom', at: 0.07 }, { id: 'L', side: 'bottom', at: 0.3 }, { id: 'L1', side: 'bottom', at: 0.45 }, { id: 'COM', side: 'bottom', at: 0.62 }, { id: 'S1', side: 'bottom', at: 0.78 }, { id: 'S2', side: 'bottom', at: 0.92 }] },
};
/* Устройства Maytoni без картинки: рисуются чёрным модулем с гравировкой MAYTONI и этими клеммами. */
window.MT_DEV_TERMS = {
  '721001': { title: 'Диммер DALI 1 канал 15A', spec: '1×15A', terms: { left: ['L', 'N', 'DA', 'DA'], right: ['V+', 'V-', 'LED+', 'LED-'] } },
  '721005': { title: 'Конвертер Wi-Fi/RF → DALI', terms: { left: ['+24V', 'GND'], right: ['DA1', 'DA2'] } },
  '721014': { title: 'Усилитель длины шины DALI', terms: { left: ['L', 'N', 'DA1', 'DA2'], right: ['DA-', 'DA+'] } },
  '721020': { title: 'Диммер DALI TRIAC 4 канала', spec: '1×800 / 2×600 / 3×500 / 4×400 Вт', terms: { top: ['OUT1', 'OUT2', 'OUT3', 'OUT4', 'N'], bottom: ['L', 'N', 'DA', 'DA'] } },
  '721029': { title: 'Драйвер DALI NFC 10Вт', terms: { left: ['L', 'N', 'DA', 'DA'], right: ['LED+', 'LED-'] } },
  '721030': { title: 'Драйвер DALI NFC 15Вт', terms: { left: ['L', 'N', 'DA', 'DA'], right: ['LED+', 'LED-'] } },
  '721031': { title: 'Драйвер DALI NFC 25Вт', terms: { left: ['L', 'N', 'DA', 'DA'], right: ['LED+', 'LED-'] } },
  '721025': { title: 'Драйвер DALI DT8 NFC 10Вт', terms: { left: ['L', 'N', 'DA', 'DA'], right: ['LED+', 'CW-', 'WW-'] } },
  '721033': { title: 'Панель роторная DALI', panel: 'rotary-white', terms: { bottom: ['L', 'N', 'DA', 'DA'] } },
  '721034': { title: 'Панель роторная DALI DIM', panel: 'rotary-white', terms: { bottom: ['L', 'N', 'DA', 'DA'] } },
  '721035': { title: 'Панель роторная DALI', panel: 'rotary-black', terms: { bottom: ['L', 'N', 'DA', 'DA'] } },
  '721036': { title: 'Панель роторная DALI MIX', panel: 'rotary-white', terms: { bottom: ['L', 'N', 'DA', 'DA'] } },
  '721046': { title: 'Панель DALI 8 клавиш', panel: 'keypad-white', terms: { bottom: ['DA', 'DA'] } },
  '721048': { title: 'Конвертер RF → DALI', terms: { left: ['+24V', 'GND'], right: ['DA', 'DA'] } },
  '721049': { title: 'Диммер DALI 4 канала', spec: '4×5A', terms: { left: ['V+', 'V-', 'DA', 'DA'], right: ['+', 'CH1', 'CH2', 'CH3', 'CH4'] } },
  '727002': { title: 'Датчик движения и освещённости DALI', sensor: true, terms: { bottom: ['DA', 'DA'] } },
  '711009': { title: 'Контроллер SPI RF', terms: { left: ['V+', 'V-', 'K1', 'K2', 'K3', 'COM'], right: ['DATA1', 'CLK1', 'DATA2', 'CLK2', 'GND'] } },
  '711010': { title: 'Контроллер SPI RGBW', terms: { left: ['-', '+'], right: ['-', 'CLK', 'DATA', '+'] } },
  '725001': { title: 'Блок питания DALI 24В 60Вт IP67', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '725002': { title: 'Блок питания DALI 24В 100Вт IP67', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '725003': { title: 'Блок питания DALI 24В 150Вт IP67', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '725004': { title: 'Блок питания DALI 24В 200Вт IP67', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '725005': { title: 'Блок питания DALI 24В 250Вт IP67', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '725007': { title: 'Блок питания DALI 24В 100Вт', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '725009': { title: 'Блок питания DALI 24В 200Вт', terms: { left: ['DA', 'DA', 'AC-N', 'AC-L'], right: ['+', '-'] } },
  '823003': { title: 'Блок питания 48В', psu: '48', terms: { left: ['L', 'N', 'G'], right: ['+', '-'] } },
};

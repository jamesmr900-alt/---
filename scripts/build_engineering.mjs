// data/engineering.md → js/eng-kb.js (window.MT_ENG): разделы базы знаний инженера для инструмента engineering_guide.
// Запуск: node scripts/build_engineering.mjs
import fs from 'fs';
const md = fs.readFileSync(new URL('../data/engineering.md', import.meta.url), 'utf8');
const parts = md.split(/\n## /).slice(1).map(s => { const nl = s.indexOf('\n'), head = s.slice(0, nl), c = head.indexOf(':');
  return { topic: head.slice(0, c).trim(), keys: head.slice(c + 1).trim(), text: s.slice(nl + 1).trim() }; });
fs.writeFileSync(new URL('../js/eng-kb.js', import.meta.url), '/* Сгенерировано scripts/build_engineering.mjs из data/engineering.md — правьте там. */\nwindow.MT_ENG = ' + JSON.stringify(parts) + ';\n');
console.log('ok', parts.length, 'topics:', parts.map(p => p.topic).join(', '));

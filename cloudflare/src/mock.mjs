// Fixed fixtures in the JSON shapes the pages ask for. No text leaves the Worker and nothing is graded.
import { mockGenerate } from '../../supabase/functions/gemini-proxy-v2/privacy.mjs';

const NOTE = 'SIMULATION: keine echte Bewertung.';
const card = [{ wort: 'die Simulation', bedeutung: 'Testkarte, nicht zum Lernen', beispiel: 'Das ist nur eine Simulation.' }];
const point = { punkte: 0, begruendung: NOTE, belege_positiv: [], belege_schwach: [] };
const steps = (keys, max) => ({
  schritt2_bewertung: Object.fromEntries(keys.map(k => [k, point])),
  schritt3_belegsammlung: { gesamtpunkte: 0, max_punkte: max, niveaueinschaetzung: 'SIMULATION', niveaubegruendung: NOTE },
  schritt4_sprachanalyse: { gelungene_strukturen: [], grammatikfehler: [{ original: '(Testfehler)', zielstruktur: '(Testkorrektur)', kategorie: 'Satzstellung' }], orthografiefehler: [], wortschatz: { positiv: [], auffaelligkeiten: [] } },
  schritt5_feedback: { gut_gelungen: [NOTE], verbessern: [NOTE], naechstes_lernziel: NOTE },
  vokabelkarten: card
});
const people = ['Finn', 'Mia', 'Ben', 'Lea'].map((name, i) => ({ name, aussage: 'Simulierte Aussage ' + (i + 1) + ' zum Testthema.' }));

const FIXTURES = [
  ['"frage_persoenlich"', { thema: 'Testthema', personen: people, frage_persoenlich: 'Wie ist deine Erfahrung mit dem Testthema? Berichte ausführlich.', frage_meinung: 'Ist das Testthema sinnvoll? Begründe deine Meinung ausführlich.' }],
  ['"einleitung"', { thema: 'Testthema', einleitung: 'Lena wohnt in Deutschland. Dies ist eine simulierte Aufgabe.', aufforderung: 'Schreibe Lena eine E-Mail zurück.', punkte: ['Was machst du gern?', 'Mit wem?', 'Wann?', 'Warum?'] }],
  ['"erfuellung": "1-2 frases', { erfuellung: 'SIMULATION: resposta de teste.', aufbau: 'SIMULATION', sprache: 'SIMULATION', tipp: 'SIMULATION', korrekturen: [{ original: 'Hund', korrektur: 'Hunde', erklaerung: 'SIMULATION' }] }],
  ['"textaufbau"', steps(['textaufbau', 'inhalt', 'sprachliche_mittel', 'grammatik', 'orthografie'], 20)],
  ['"gesamteindruck"', steps(['gesamteindruck', 'wiedergabe', 'eigene_erfahrungen', 'eigene_meinung', 'wortschatz', 'strukturen', 'grammatik', 'orthografie'], 24)],
  ['"niveau_einschaetzung"', { niveau_einschaetzung: 'SIMULATION', status: 'noch nicht erreicht', erfuellung: NOTE, aufbau: NOTE, sprache: NOTE, korrekturen: [{ original: '(Testfehler)', korrektur: '(Testkorrektur)', erklaerung: 'Satzstellung' }], tipp: NOTE, vokabelkarten: card }],
  ['"quelltext"', { thema: 'Testthema', aufgabe: 'Simulierte Aufgabe: Schreibe einen Text zum Testthema.', quelltext: '' }]
];

export function generate({ prompt, operation, images = [] }) {
  if (images.length && !prompt.includes('"')) return 'SIMULATION: abgeschriebener Testtext.';
  if (operation === 'school_correction') return mockGenerate({ operation });
  if (operation === 'assignment_generation') return 'Simulierte Aufgabe: Schreibe einen Beitrag zum Testthema.';
  const hit = FIXTURES.find(([marker]) => prompt.includes(marker));
  return hit ? JSON.stringify(hit[1]) : 'SIMULATION: Testantwort ohne KI.';
}

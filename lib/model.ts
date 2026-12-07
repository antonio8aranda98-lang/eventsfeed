import type { ExitFormSummary } from './exit-form';
export const categories = ['Segunda juvenil', 'Primera juvenil', 'Preferente juvenil', 'Autonómica juvenil', 'Nacional juvenil', 'División de Honor juvenil', 'Segunda sénior', 'Primera sénior', 'Preferente sénior', 'Autonómica sénior', '3RFEF'];
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 10;
const teamColors = ['#dd612c', '#5282c4', '#a487ce', '#50a38a', '#cc9740', '#c56b94', '#588d92', '#8c9560', '#8874b8', '#aa7755'];
export const teams = teamColors.map((color, i) => ({ id: i + 1, name: `Equipo ${String(i + 1).padStart(2, '0')}`, color }));
export type TeamAppearance = { name: string; color: string };
export type TeamSettings = Record<string, TeamAppearance>;
export type EventTeam = { id: number; name: string; color: string };
export function teamAppearance(id: number, settings: TeamSettings = {}): EventTeam {
    const base = teams.find(team => team.id === id) || { id, name: 'Sin equipo', color: '#a5aba6' };
    const custom = settings[String(id)];
    return { id, name: custom?.name || base.name, color: custom?.color || base.color };
}
export function eventTeams(count = 4, settings: TeamSettings = {}) { return teams.slice(0, Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, count))).map(team => teamAppearance(team.id, settings)); }
export function teamInk(color: string) {
    const rgb = [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16));
    return rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 > 170 ? '#344b2c' : color;
}
export function parseTeamSettings(raw: string): TeamSettings {
    try { const value = JSON.parse(raw); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
export function mergeTeamSettings(current: TeamSettings, changes: unknown, count: number): TeamSettings {
    if (!Array.isArray(changes) || !changes.length || changes.length > count) throw Error('Selecciona los equipos que quieres editar.');
    const next = { ...current }, seen = new Set<number>();
    for (const change of changes) {
        if (!change || !Number.isInteger(change.id) || change.id < 1 || change.id > count || seen.has(change.id)) throw Error('Uno de los equipos no pertenece a la lista actual del evento. Cierra y vuelve a abrir el editor.');
        if (typeof change.name !== 'string' || !change.name.trim() || change.name.trim().length > 40) throw Error('Cada equipo necesita un nombre de entre 1 y 40 caracteres.');
        if (typeof change.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(change.color)) throw Error('Elige un color válido para cada equipo.');
        seen.add(change.id);
        next[String(change.id)] = { name: change.name.trim().replace(/\s+/g, ' '), color: change.color.toLowerCase() };
    }
    return next;
}
export const metrics = ['Físico', 'Imagen', 'Técnico', 'Táctico'];
export type RankingCriterion = 'average' | '0' | '1' | '2' | '3';
export function evaluationRanking(players: Player[], event: string, criterion: RankingCriterion = 'average') {
    const present = players.filter(p => p.event === event && p.attendance === 'present');
    const complete = (p: Player) => p.evaluation?.scores.length === 4 && p.evaluation.scores.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 10);
    const sorted = present.filter(complete).map(player => {
        const scores = player.evaluation!.scores as number[];
        const average = scores.reduce((sum, n) => sum + n, 0) / 4;
        return { player, average, score: criterion === 'average' ? average : scores[Number(criterion)] };
    }).sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name, 'es') || a.player.id.localeCompare(b.player.id));
    let rank = 0;
    return { rows: sorted.map((row, i) => { if (!i || row.score !== sorted[i - 1].score) rank = i + 1; return { ...row, rank }; }), pending: present.filter(p => !complete(p)) };
}
export type EventCompany = 'united' | 'hundra';
export const companyName = (company?: EventCompany) => company === 'hundra' ? 'Hundra' : 'United Sports Agency';
export type FinalDecision = '' | 'apto' | 'no_apto' | 'viable' | 'no_viable' | 'duda';
export type Player = {
    id: string;
    event: string;
    team: number;
    attendance: string;
    version: number;
    goals: number;
    name: string;
    position: string;
    club: string;
    birthyear: string;
    phone?: string;
    city?: string;
    currentCategory?: string;
    currentLeague?: string;
    currentStudies?: string; desiredDegree?: string; englishLevel?: string; budgetAnnualEUR?: number | null;
    dossierProfile?: { studies: string; degree: string; english: string; budget?: number | null };
    number?: string;
    dossier?: { finalReviewVersion?: number; decision?: FinalDecision; finalReason?: string; pendingChecks?: string; englishReady?: boolean | null; reportCompany?: EventCompany; status: 'draft' | 'reviewed'; stale: boolean; version: number; formatVersion?: number; academicDecisionVersion?: number; assessmentVersion?: number; analysisCostMin?: number | null; analysisCostMax?: number | null; meetingPriority?: boolean; manualDoubt?: boolean; careerRecommended?: boolean | null; annualCostMin?: number | null; annualCostMax?: number | null };
    evaluation?: Evaluation;
    exitForm?: ExitFormSummary;
};
export type Evaluation = {
    scores: (number | null)[];
    comment: string;
    category: string;
    version: number;
    updated?: number;
};
export type News = {
    id: string;
    event: string;
    team: number;
    player: string | null;
    text: string;
    kind: string;
    announced: number;
    created: number;
};
export type EventInfo = {
    company?: EventCompany;
    teamSettings: TeamSettings;
    teamSettingsVersion: number;
    teamCount: number;
    rosterRevision: number;
    id: string;
    name: string;
    date: string;
    location: string;
    status: string;
};
export type State = {
    role: string;
    team: number;
    event: EventInfo | null;
    events: EventInfo[];
    players: Player[];
    news: News[];
    demo?: boolean;
};
export function demoState(): State {
    const names = ['Álex Romero', 'Daniel Martín', 'Lucas García', 'Hugo Santos', 'Pablo Navarro', 'Adrián Vega', 'Nicolás Torres', 'Diego Ruiz', 'Marcos Vidal', 'Mateo Moreno', 'Álvaro Pérez', 'Iván Castillo', 'Gabriel León', 'Javier Molina', 'Mario Sánchez', 'Sergio Ramos', 'Samuel Ortiz', 'Bruno López', 'Leo Serrano', 'David Gil', 'Carlos Muñoz', 'Jorge Cano', 'Iker Díaz', 'Eric Flores'];
    const positions = ['POR', 'DFC', 'LD', 'MCD', 'MC', 'ED', 'DC', 'EI'];
    const players = names.map((name, i) => ({ id: 'demo-' + i, event: 'demo', name, currentStudies: ['2.º Bachillerato', '1.º Bachillerato', '1.º FP grado medio'][i % 3], desiredDegree: 'Business Administration', englishLevel: 'B2', position: positions[Math.floor(i / 4) % 8], club: ['CD Ejemplo Norte', 'CF Ejemplo Madrid', 'AD Ejemplo Sur'][i % 3], birthyear: String(2006 + i % 5), team: i < 20 ? i % 4 + 1 : 0, attendance: i < 20 ? 'present' : i === 23 ? 'absent' : 'pending', version: 0, goals: i === 2 ? 2 : 0, budgetAnnualEUR: 12000, number: i < 20 ? (i < 4 ? '1' : String(Math.floor(i / 4) + 1)) : '', evaluation: i < 11 ? { scores: [7 + i % 3, 8, 6 + i % 4, 7] as (number | null)[], comment: 'Buen criterio con balón. Aporta intensidad y ofrece líneas de pase.', category: categories[3], version: 1 } : undefined }));
    return { role: 'admin', team: 0, event: { id: 'demo', company: 'united', teamCount: 4, rosterRevision: 0, teamSettings: {}, teamSettingsVersion: 0, name: 'Madrid · Talent Day', date: '', location: 'Campo de ejemplo · Madrid', status: 'live' }, events: [], players, news: [{ id: 'n1', event: 'demo', team: 3, player: 'demo-2', text: 'Lucas García lleva 2 goles. ¡Gran acierto de cara a portería!', kind: 'goal', announced: 0, created: Date.now() - 120000 }, { id: 'n2', event: 'demo', team: 1, player: 'demo-0', text: 'Álex Romero mantiene su portería a cero al finalizar el partido.', kind: 'clean', announced: 0, created: Date.now() - 360000 }], demo: true };
}
export const importFields = [['name', 'Nombre'], ['birthyear', 'Año nacimiento'], ['club', 'Equipo actual'], ['position', 'Posición'], ['phone', 'Teléfono'], ['city', 'Ciudad'], ['currentCategory', 'Categoría actual'], ['currentLeague', 'Liga actual'], ['currentStudies', 'Estudios / curso actual'], ['desiredDegree', 'Carrera deseada'], ['englishLevel', 'Inglés estimado'], ['budgetAnnualEUR', 'Presupuesto anual (€)']] as const;
export const fieldsForCompany = (company?: EventCompany) => importFields.filter(([key]) => company !== 'hundra' || !['currentStudies', 'desiredDegree', 'englishLevel', 'budgetAnnualEUR'].includes(key));
export function parseBudget(value: unknown): number | null {
 if (value == null || ['', 'no contestado', 'sin indicar', 'sin respuesta', 'no lo se'].includes(String(value).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''))) return null;
 if (typeof value === 'number') { if (Number.isFinite(value) && value >= 0 && value <= 1000000) return value; throw Error('Presupuesto no válido.'); }
 let text = String(value).trim().replace(/€/g, '').replace(/\s/g, '');
 if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) text = text.replace(/\./g, '').replace(',', '.');
 else if (/^\d+(,\d{1,2})?$/.test(text)) text = text.replace(',', '.');
 if (!/^\d+(\.\d{1,2})?$/.test(text)) throw Error('Presupuesto no válido: usa un importe anual en euros.');
 const number = Number(text); if (!Number.isFinite(number) || number > 1000000) throw Error('Presupuesto no válido.'); return number;
}
export function parseCSV(input: string): string[][] {
    const src = input.replace(/^\uFEFF/, '');
    const first = src.split(/\r?\n/)[0] || '';
    const sep = first.split(';').length > first.split(',').length ? ';' : first.includes('\t') ? '\t' : ',';
    const rows: string[][] = [];
    let row: string[] = [], cell = '', quoted = false;
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === '"') {
            if (quoted && src[i + 1] === '"') {
                cell += '"';
                i++;
            }
            else
                quoted = !quoted;
        }
        else if (c === sep && !quoted) {
            row.push(cell);
            cell = '';
        }
        else if ((c === '\n' || c === '\r') && !quoted) {
            if (c === '\r' && src[i + 1] === '\n')
                i++;
            row.push(cell);
            if (row.some(x => x.trim()))
                rows.push(row);
            row = [];
            cell = '';
        }
        else
            cell += c;
    }
    if (quoted)
        throw Error('El CSV contiene comillas sin cerrar.');
    row.push(cell);
    if (row.some(x => x.trim()))
        rows.push(row);
    return rows;
}
export function autoMap(headers: string[]) { const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?]/g, '').trim(); const aliases: Record<string, string[]> = { name: ['nombre', 'nombre completo', 'nombre y apellidos', 'jugador', 'name'], birthyear: ['ano nacimiento', 'ano de nacimiento', 'year'], club: ['equipo actual', 'club', 'equipo'], position: ['posicion', 'position'], phone: ['telefono', 'movil', 'phone'], city: ['ciudad', 'localidad'], currentCategory: ['categoria', 'categoria actual'], currentLeague: ['liga', 'liga actual'], currentStudies: ['estudios actuales', 'estudios / curso actual', 'estudios o curso actual', 'estudios', 'curso', 'curso actual', 'nivel de estudios', 'que estas estudiando actualmente', 'que estudias actualmente', 'en que curso estas actualmente'], desiredDegree: ['carrera deseada', 'carrera universitaria deseada', 'carrera', 'que carrera quieres estudiar'], budgetAnnualEUR: ['presupuesto', 'presupuesto anual', 'presupuesto maximo anual', 'presupuesto anual (€)'], englishLevel: ['ingles', 'nivel de ingles', 'nivel de ingles estimado'] }; return Object.fromEntries(importFields.map(([key]) => [key, headers.findIndex(h => aliases[key].includes(norm(h)))])); }
export function importTable(raw: string[][], hasHeaders = autoMap(raw[0] || []).name >= 0) {
    const width = raw.reduce((max, row) => Math.max(max, row.length), 0);
    const rows = !raw.length ? [] : hasHeaders ? raw : [Array.from({ length: width }, (_, i) => `Columna ${i + 1}`), ...raw];
    return { rows, hasHeaders, mapping: autoMap(rows[0] || []) };
}
export function safeCSV(rows: unknown[][]) { return '\uFEFF' + rows.map(row => row.map(v => '"' + String(v ?? '').replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""') + '"').join(';')).join('\r\n'); }

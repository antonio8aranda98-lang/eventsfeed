import { env } from 'cloudflare:workers';
import { categories, demoState, MIN_TEAMS, MAX_TEAMS, parseTeamSettings, mergeTeamSettings, parseBudget } from './model';
import { allocatePlayers, jerseyNumbers } from './allocation';
import { normalizeExitAnswers } from './exit-form';
import { autoDossier } from './dossier-auto';
import { makeFinalReview, normalizeDossier, dossierIssues, dossierSourceChanged, type DossierSource } from './dossier';
import { buildEventCSV, eventCSVFilename } from './event-export';
const encoder = new TextEncoder();
export async function hash(s: string) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(s)))).map(x => x.toString(16).padStart(2, '0')).join(''); }
function db() { if (!env.DB)
    throw Error('Base de datos no disponible.'); return env.DB; }
const json = (value: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
function fail(message: string, status = 400): never { throw Object.assign(Error(message), { status }); }
const clean = (v: unknown, max = 300) => String(v ?? '').trim().slice(0, max);
const id = () => crypto.randomUUID();
function randomAccessPin() {
    let sample: number;
    do { sample = crypto.getRandomValues(new Uint16Array(1))[0]; } while (sample >= 63000);
    return String(1000 + sample % 9000);
}
const run = async (sql: string, ...params: unknown[]) => db().prepare(sql).bind(...params).run();
const one = async (sql: string, ...params: unknown[]) => db().prepare(sql).bind(...params).first<any>();
const all = async (sql: string, ...params: unknown[]) => (await db().prepare(sql).bind(...params).all<any>()).results;
function cookie(token: string, secure: boolean, max = 43200) { return `ef_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${max}${secure ? '; Secure' : ''}`; }
async function session(req: Request) { const token = req.headers.get('cookie')?.match(/(?:^|;\s*)ef_session=([^;]+)/)?.[1]; if (!token)
    return null;
    const current = await one('SELECT * FROM sessions WHERE hash=? AND expires>?', await hash(token), Date.now());
    if (current && current.role !== 'admin') {
        const event = await one('SELECT team_count,deleted_at,company FROM events WHERE id=?', current.event);
        if (!event || event.deleted_at || (current.role === 'speaker' && event.company === 'hundra') || (current.role === 'coach' && (current.team < 1 || current.team > event.team_count))) return null;
    }
    return current;
}
function onlyAdmin(s: any) { if (s.role !== 'admin')
    fail('Solo Antonio puede realizar esta acción.', 403); }
async function eventAccess(s: any, event: string, includeDeleted = false) { if (s.role !== 'admin' && s.event !== event)
    fail('Este acceso pertenece a otro evento.', 403); const e = await one('SELECT * FROM events WHERE id=?', event); if (!e)
    fail('Evento no encontrado.', 404); if (e.deleted_at && !(includeDeleted && s.role === 'admin')) fail('El evento está en la papelera.', 404); return e; }
async function playerAccess(s: any, pid: string) { const p = await one('SELECT * FROM players WHERE id=?', pid); if (!p)
    fail('Jugador no encontrado.', 404); const e = await eventAccess(s, p.event); if (e.status === 'closed')
    fail('El evento está cerrado. Antonio puede reabrirlo.', 409); if (s.role !== 'admin' && (s.role !== 'coach' || s.team !== p.team || p.attendance !== 'present'))
    fail('El jugador no está presente en tu equipo.', 403); return p; }
export async function handle(req: Request, path: string[]) { try {
    return await route(req, path);
}
catch (e: any) {
    if (!e.status)
        console.error('API failure', e.message);
    return json({ error: e.status ? e.message : 'No se ha podido completar la operación. Inténtalo de nuevo.' }, e.status || 500);
} }
async function route(req: Request, path: string[]) {
    const action = path.join('/'), url = new URL(req.url), secure = url.protocol === 'https:';
    let body: any = {};
    if (req.method !== 'GET') {
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin)
            fail('Origen no permitido.', 403);
        const raw = await req.text();
        if (raw.length > 1000000)
            fail('El archivo es demasiado grande.', 413);
        try {
            body = JSON.parse(raw || '{}');
        }
        catch {
            fail('JSON no válido.');
        }
    }
    if (action === 'demo' && req.method === 'GET')
        return json(demoState());
    if (action === 'login' && req.method === 'POST') {
        const code = clean(body.code, 200);
        if (!code)
            fail('Introduce tu código de acceso.');
        const ip = req.headers.get('cf-connecting-ip') || 'local';
        const k = await hash(ip);
        const now = Date.now();
        await run('INSERT INTO login_attempts (key,count,reset) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN reset<? THEN 1 ELSE count+1 END, reset=CASE WHEN reset<? THEN ? ELSE reset END', k, now + 60000, now, now, now + 60000);
        const a = await one('SELECT count FROM login_attempts WHERE key=?', k);
        if (a.count > 12)
            fail('Demasiados intentos. Espera un minuto.', 429);
        const password = (env as any).ADMIN_PASSWORD;
        let access: any = null;
        if (password && await hash(code) === await hash(password))
            access = { role: 'admin', event: '', team: 0 };
        else
            access = await one('SELECT * FROM access WHERE hash=?', await hash(code));
        if (!access) fail('Código incorrecto o acceso revocado.', 401);
        if (access.role !== 'admin') {
            const event = await one('SELECT team_count,deleted_at,company FROM events WHERE id=?', access.event);
            if (!event || event.deleted_at || (access.role === 'speaker' && event.company === 'hundra') || (access.role === 'coach' && (access.team < 1 || access.team > event.team_count))) fail('Este equipo ya no está activo en el evento.', 401);
        }
        const token = id() + id();
        await run('INSERT INTO sessions (hash,role,event,team,expires) VALUES (?,?,?,?,?)', await hash(token), access.role, access.event, access.team, now + 43200000);
        return json({ ok: true }, 200, { 'Set-Cookie': cookie(token, secure) });
    }
    if (action === 'logout' && req.method === 'POST') {
        const s = await session(req);
        if (s)
            await run('DELETE FROM sessions WHERE hash=?', s.hash);
        return json({ ok: true }, 200, { 'Set-Cookie': cookie('', secure, 0) });
    }
    const s = await session(req);
    if (!s)
        fail('Inicia sesión para continuar.', 401);
    if (action === 'state' && req.method === 'GET') {
        const events = (s.role === 'admin' ? await all('SELECT * FROM events WHERE deleted_at IS NULL ORDER BY created DESC') : await all('SELECT * FROM events WHERE id=? AND deleted_at IS NULL', s.event)).map(e => ({ ...e, teamCount: e.team_count, rosterRevision: e.roster_revision, teamSettings: parseTeamSettings(e.team_settings), teamSettingsVersion: e.team_settings_version }));
        const requested = url.searchParams.get('event');
        const selected = s.role === 'admin' ? events.find(e => e.id === requested)?.id || events[0]?.id : requested || events[0]?.id;
        if (!selected)
            return json({ role: s.role, team: s.team, event: null, events, players: [], news: [] });
        await eventAccess(s, selected);
        const event = events.find((e: any) => e.id === selected);
        if (!event)
            fail('Evento no encontrado.', 404);
        let players: any[] = [];
        if (s.role !== 'speaker') {
            const ps = s.role === 'admin' ? await all('SELECT * FROM players WHERE event=? ORDER BY rowid', selected) : await all('SELECT * FROM players WHERE event=? AND team=? AND attendance=? ORDER BY rowid', selected, s.team, 'present');
            const evals = s.role === 'admin' ? await all('SELECT e.* FROM evaluations e JOIN players p ON p.id=e.player WHERE p.event=?', selected) : await all('SELECT e.* FROM evaluations e JOIN players p ON p.id=e.player WHERE p.event=? AND p.team=? AND p.attendance=?', selected, s.team, 'present');
            const forms = s.role === 'admin' ? await all('SELECT f.player,f.status,f.version,f.updated,f.submitted_at,f.data FROM exit_forms f JOIN players p ON p.id=f.player WHERE p.event=?', selected) : [];
            const dossiers = s.role === 'admin' ? await all('SELECT d.* FROM dossiers d JOIN players p ON p.id=d.player WHERE p.event=?', selected) : [];
            players = ps.map(p => { const data = JSON.parse(p.data); if (s.role !== 'admin') {
                delete data.phone;
                delete data.city;
                for (const key of ['currentStudies','desiredDegree','englishLevel','budgetAnnualEUR']) delete data[key];
            } const ev = evals.find(e => e.player === p.id), form = forms.find(f => f.player === p.id); const dossier = dossiers.find(d => d.player === p.id); const snapshot = dossier ? JSON.parse(dossier.source) : null; const dd = dossier ? JSON.parse(dossier.data) : null; const fd = s.role === 'admin' && form ? JSON.parse(form.data) : null; return { ...(s.role === 'admin' ? { dossierProfile: { studies: fd?.currentStudies || data.currentStudies || '', degree: fd?.degree || data.desiredDegree || '', english: fd?.english || data.englishLevel || '', budget: fd?.budgetAnnualEUR ?? data.budgetAnnualEUR ?? null } } : {}), ...(dossier ? { dossier: { finalReviewVersion: dd?.finalReviewVersion, reportCompany: dd?.reportCompany, decision: dd?.decision, finalReason: dd?.finalReason, pendingChecks: dd?.pendingChecks, englishReady: dd?.englishReady, status: dossier.status, version: dossier.version, formatVersion: dd?.formatVersion, academicDecisionVersion: dd?.academicDecisionVersion, assessmentVersion: dd?.assessmentVersion, analysisCostMin: dd?.analysisCostMin, analysisCostMax: dd?.analysisCostMax, meetingPriority: dd?.meetingPriority, manualDoubt: dd?.manualDoubt, careerRecommended: dd?.careerRecommended, annualCostMin: dd?.annualCostMin, annualCostMax: dd?.annualCostMax, stale: (snapshot.event.company || 'united') !== event.company || snapshot.player.version !== p.version || (snapshot.form?.version || 0) !== (form?.version || 0) || (snapshot.evaluation?.version || 0) !== (ev?.version || 0) } } : {}), exitForm: form ? { status: form.status, version: form.version, updated: form.updated, submittedAt: form.submitted_at } : undefined, ...data, id: p.id, event: p.event, team: p.team, attendance: p.attendance, version: p.version, goals: p.goals, evaluation: ev ? { ...JSON.parse(ev.data), version: ev.version, updated: ev.updated } : undefined }; });
        }
        const news = s.role === 'coach' || event.company === 'hundra' ? [] : s.role === 'coach' ? await all('SELECT * FROM news WHERE event=? AND team=? ORDER BY created DESC LIMIT 300', selected, s.team) : await all('SELECT * FROM news WHERE event=? ORDER BY created DESC LIMIT 300', selected);
        return json({ role: s.role, team: s.team, event, events, players, news });
    }
    if (action === 'dossier' && ['GET', 'POST'].includes(req.method)) {
        onlyAdmin(s);
        const pid = req.method === 'GET' ? url.searchParams.get('player') : body.player;
        const row = await one('SELECT p.*,e.name AS event_name,e.date AS event_date,e.company AS event_company,f.data AS form_data,f.status AS form_status,f.version AS form_version,f.updated AS form_updated,f.submitted_at,v.data AS eval_data,v.version AS eval_version,v.updated AS eval_updated,d.data AS dossier_data,d.source AS dossier_source,d.status AS dossier_status,d.version AS dossier_version,d.updated AS dossier_updated FROM players p JOIN events e ON e.id=p.event LEFT JOIN exit_forms f ON f.player=p.id LEFT JOIN evaluations v ON v.player=p.id LEFT JOIN dossiers d ON d.player=p.id WHERE p.id=?', pid || '');
        if (!row) fail('Jugador no encontrado.', 404);
        await eventAccess(s, row.event);
        const pd = JSON.parse(row.data);
        const source: DossierSource = {
            player: { id: row.id, name: pd.name, position: pd.position || '', birthyear: pd.birthyear || '', club: pd.club || '', currentStudies: pd.currentStudies || '', desiredDegree: pd.desiredDegree || '', englishLevel: pd.englishLevel || '', budgetAnnualEUR: pd.budgetAnnualEUR ?? null, currentCategory: pd.currentCategory || '', currentLeague: pd.currentLeague || '', attendance: row.attendance, version: row.version },
            event: { id: row.event, name: row.event_name, date: row.event_date, company: row.event_company },
            evaluation: row.eval_data ? { ...JSON.parse(row.eval_data), version: row.eval_version, updated: row.eval_updated } : null,
            form: row.form_data ? { data: JSON.parse(row.form_data), status: row.form_status, version: row.form_version, updated: row.form_updated, submittedAt: row.submitted_at } : null,
        };
        const record = row.dossier_data ? { data: JSON.parse(row.dossier_data), source: JSON.parse(row.dossier_source), status: row.dossier_status, version: row.dossier_version, updated: row.dossier_updated } : null;
        if (req.method === 'GET') return json({ source, record, stale: !!record && dossierSourceChanged(record.source, source) });
        if (!Number.isInteger(body.version) || body.version < 0 || !['draft', 'reviewed'].includes(body.status)) fail('Revisa la versión y el estado del dossier.');
        if ((row.dossier_version || 0) !== body.version) fail('Otro dispositivo ha actualizado el dossier. Cierra y vuelve a abrirlo.', 409);
        if (!body.source || dossierSourceChanged(body.source, source)) fail('El formulario o la valoración han cambiado. Cierra y vuelve a abrir el dossier para revisar los datos actuales.', 409);
        let data;
        try {
            if (body.finalReview === true) data = makeFinalReview(source, body.data);
            else if (body.automatic === true) {
                const input = body.data || {};
                if (input.careerRecommended !== null && typeof input.careerRecommended !== 'boolean') fail('Marca si la carrera es recomendable.');
                for (const key of ['annualCostMin', 'annualCostMax', 'analysisCostMin', 'analysisCostMax']) if (input[key] != null && (typeof input[key] !== 'number' || !Number.isFinite(input[key]) || input[key] < 0 || input[key] > 1000000)) fail('Indica importes válidos en euros.');
                if (input.analysisCostMin != null && input.analysisCostMax != null && input.analysisCostMax < input.analysisCostMin) fail('El coste máximo no puede ser inferior al mínimo.');
                for (const key of ['meetingPriority', 'manualDoubt']) if (input[key] !== undefined && typeof input[key] !== 'boolean') fail('Revisa las decisiones del análisis.');
                data = autoDossier(source, { analysisCostMin: input.analysisCostMin === undefined ? record?.data.analysisCostMin : input.analysisCostMin, analysisCostMax: input.analysisCostMax === undefined ? record?.data.analysisCostMax : input.analysisCostMax, meetingPriority: input.meetingPriority ?? record?.data.meetingPriority, manualDoubt: input.manualDoubt ?? record?.data.manualDoubt, careerRecommended: input.careerRecommended, annualCostMin: input.annualCostMin ?? null, annualCostMax: input.annualCostMax ?? null });
            } else data = normalizeDossier(body.data);
        } catch (error: any) { fail(error.message); }
        if (body.status === 'reviewed') { const issues = dossierIssues(data!, source); if (issues.length) fail(issues.join(' ')); }
        const now = Date.now();
        // Post-event reviews remain available on closed events. Guard source revisions in the same write.
        const scope = "EXISTS (SELECT 1 FROM players p JOIN events e ON e.id=p.event WHERE p.id=? AND p.version=? AND e.deleted_at IS NULL AND e.name=? AND e.date=? AND e.company=? AND COALESCE((SELECT version FROM exit_forms WHERE player=p.id),0)=? AND COALESCE((SELECT version FROM evaluations WHERE player=p.id),0)=?)";
        const result = await run(`INSERT INTO dossiers (player,data,source,status,version,updated) SELECT ?,?,?,?,1,? WHERE ${scope} ON CONFLICT(player) DO UPDATE SET data=excluded.data,source=excluded.source,status=excluded.status,version=dossiers.version+1,updated=excluded.updated WHERE dossiers.version=?`, row.id, JSON.stringify(data!), JSON.stringify(source), body.status, now, row.id, row.version, row.event_name, row.event_date, row.event_company, row.form_version || 0, row.eval_version || 0, body.version);
        if (!result.meta.changes) fail('Los datos han cambiado mientras guardabas. Cierra y vuelve a abrir el dossier.', 409);
        return json({ source, record: { data, source, status: body.status, version: body.version + 1, updated: now }, stale: false });
    }
    if (action === 'exit-form' && ['GET', 'POST'].includes(req.method)) {
        onlyAdmin(s);
        if (!['admin', 'coach'].includes(s.role)) fail('Este acceso no puede consultar formularios.', 403);
        const pid = req.method === 'GET' ? url.searchParams.get('player') : body.player;
        const p = await one('SELECT * FROM players WHERE id=?', pid || '');
        if (!p) fail('Jugador no encontrado.', 404);
        const event = await eventAccess(s, p.event);
        if (s.role === 'coach' && (p.team !== s.team || p.attendance !== 'present')) fail('El jugador no está presente en tu equipo.', 403);
        if (req.method === 'GET') {
            const form = await one('SELECT * FROM exit_forms WHERE player=?', p.id);
            return json({ form: form ? { data: JSON.parse(form.data), status: form.status, version: form.version, updated: form.updated, submittedAt: form.submitted_at } : null });
        }
        if (event.status === 'closed') fail('El evento está cerrado. Antonio puede reabrirlo para guardar formularios.', 409);
        if (p.attendance !== 'present') fail('Marca al jugador como «Asiste» antes de rellenar su formulario.', 409);
        if (!Number.isInteger(body.version) || body.version < 0 || typeof body.submit !== 'boolean') fail('Revisa la versión del formulario y vuelve a abrirlo.');
        let data;
        try { data = normalizeExitAnswers(body.data, body.submit); } catch (error: any) { fail(error.message); }
        const existing = await one('SELECT version FROM exit_forms WHERE player=?', p.id);
        if ((existing?.version || 0) !== body.version) fail('Otro dispositivo ha actualizado este formulario. Cierra y vuelve a abrirlo para revisar los cambios.', 409);
        const now = Date.now(), status = body.submit ? 'submitted' : 'draft';
        // Repeat role, attendance and event checks inside the write to guard simultaneous team changes.
        const scope = "EXISTS (SELECT 1 FROM players p JOIN events e ON e.id=p.event WHERE p.id=? AND e.status<>'closed' AND e.deleted_at IS NULL AND p.attendance='present' AND (?='admin' OR (p.event=? AND p.team=?)))";
        const result = await run(`INSERT INTO exit_forms (player,data,status,version,updated,submitted_at) SELECT ?,?,?,1,?,? WHERE ${scope} ON CONFLICT(player) DO UPDATE SET data=excluded.data,status=excluded.status,version=exit_forms.version+1,updated=excluded.updated,submitted_at=excluded.submitted_at WHERE exit_forms.version=?`, p.id, JSON.stringify(data), status, now, body.submit ? now : null, p.id, s.role, s.event, s.team, body.version);
        if (!result.meta.changes) fail('El formulario o el equipo ha cambiado. Cierra y vuelve a abrirlo antes de guardar.', 409);
        return json({ form: { data, status, version: body.version + 1, updated: now, submittedAt: body.submit ? now : null } });
    }
    if (action === 'exit-forms' && req.method === 'GET') {
        onlyAdmin(s);
        const event = url.searchParams.get('event') || '';
        await eventAccess(s, event);
        const forms = await all('SELECT f.* FROM exit_forms f JOIN players p ON p.id=f.player WHERE p.event=?', event);
        return json({ forms: forms.map(f => ({ player: f.player, data: JSON.parse(f.data), status: f.status, version: f.version, updated: f.updated, submittedAt: f.submitted_at })) });
    }
    if (action === 'export' && req.method === 'GET') {
        onlyAdmin(s);
        const kind = url.searchParams.get('kind');
        if (kind !== 'forms' && kind !== 'evaluations') fail('Selecciona formularios o valoraciones.');
        const event = await eventAccess(s, url.searchParams.get('event') || '', true);
        const rows = await all('SELECT p.*,f.data AS form_data,f.status AS form_status,f.version AS form_version,f.updated AS form_updated,f.submitted_at,e.data AS evaluation_data,e.version AS evaluation_version,e.updated AS evaluation_updated FROM players p LEFT JOIN exit_forms f ON f.player=p.id LEFT JOIN evaluations e ON e.player=p.id WHERE p.event=? ORDER BY p.rowid', event.id);
        const forms: Record<string, any> = {};
        const players = rows.map(row => {
            if (row.form_data) forms[row.id] = { data: JSON.parse(row.form_data), status: row.form_status, version: row.form_version, updated: row.form_updated, submittedAt: row.submitted_at };
            return { ...JSON.parse(row.data), id: row.id, event: row.event, team: row.team, attendance: row.attendance, version: row.version, goals: row.goals, evaluation: row.evaluation_data ? { ...JSON.parse(row.evaluation_data), version: row.evaluation_version, updated: row.evaluation_updated } : undefined };
        });
        const info = { ...event, teamSettings: parseTeamSettings(event.team_settings) };
        return new Response(buildEventCSV(info, players, forms, kind), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${eventCSVFilename(event, kind)}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (action === 'events/manage' && req.method === 'GET') {
        onlyAdmin(s);
        const events = await all("SELECT e.*,(SELECT COUNT(*) FROM players p WHERE p.event=e.id) AS player_count,(SELECT COUNT(*) FROM exit_forms f JOIN players p ON p.id=f.player WHERE p.event=e.id AND f.status='submitted') AS form_count,(SELECT COUNT(*) FROM exit_forms f JOIN players p ON p.id=f.player WHERE p.event=e.id AND f.status='draft') AS draft_count,(SELECT COUNT(*) FROM evaluations v JOIN players p ON p.id=v.player WHERE p.event=e.id) AS evaluation_count FROM events e ORDER BY e.created DESC,e.id");
        return json({ events: events.map(e => ({ ...e, teamCount: e.team_count, rosterRevision: e.roster_revision, teamSettings: parseTeamSettings(e.team_settings), teamSettingsVersion: e.team_settings_version, deletedAt: e.deleted_at, playerCount: e.player_count, formCount: e.form_count, draftCount: e.draft_count, evaluationCount: e.evaluation_count })) });
    }
    if (action === 'event-trash' && req.method === 'POST') {
        onlyAdmin(s);
        const event = await eventAccess(s, body.event);
        if (typeof body.confirmName !== 'string' || body.confirmName !== event.name) fail('Escribe el nombre exacto del evento para confirmar el borrado.');
        const result = await db().batch([
            db().prepare('UPDATE events SET deleted_at=?,roster_revision=roster_revision+1 WHERE id=? AND name=? AND deleted_at IS NULL').bind(Date.now(), event.id, body.confirmName),
            db().prepare('DELETE FROM sessions WHERE event=? AND EXISTS (SELECT 1 FROM events WHERE id=? AND deleted_at IS NOT NULL)').bind(event.id, event.id),
        ]);
        if (!result[0].meta.changes) fail('El evento ha cambiado. Actualiza la lista antes de borrarlo.', 409);
        return json({ ok: true });
    }
    if (action === 'event-restore' && req.method === 'POST') {
        onlyAdmin(s);
        const event = await eventAccess(s, body.event, true);
        const result = await run('UPDATE events SET deleted_at=NULL,roster_revision=roster_revision+1 WHERE id=? AND deleted_at IS NOT NULL', event.id);
        if (!result.meta.changes) fail('Este evento ya está disponible. Actualiza la lista.', 409);
        return json({ ok: true });
    }
    if (action === 'events' && req.method === 'POST') {
        onlyAdmin(s);
        if (!clean(body.name))
            fail('Escribe un nombre para el evento.');
        if (body.company !== undefined && !['united','hundra'].includes(body.company)) fail('Selecciona la empresa del evento.');
        const event = id();
        await run('INSERT INTO events (id,name,date,location,status,created,company) VALUES (?,?,?,?,?,?,?)', event, clean(body.name), clean(body.date, 10), clean(body.location), 'setup', Date.now(), body.company || 'united');
        return json({ id: event });
    }
    if (action === 'event' && req.method === 'POST') {
        onlyAdmin(s);
        const current = await eventAccess(s, body.event);
        if (body.company !== undefined) {
            if (!['united','hundra'].includes(body.company)) fail('Empresa no válida.');
            await run('UPDATE events SET company=? WHERE id=? AND deleted_at IS NULL', body.company, body.event);
            return json({ok:true});
        }
        if (!['setup', 'live', 'closed'].includes(body.status))
            fail('Estado no válido.');
        await run('UPDATE events SET status=? WHERE id=? AND deleted_at IS NULL', body.status, body.event);
        return json({ ok: true });
    }
    if (action === 'team-settings' && req.method === 'POST') {
        onlyAdmin(s);
        const event = await eventAccess(s, body.event);
        if (!Number.isInteger(body.version) || body.version !== event.team_settings_version) fail('Otro dispositivo ha editado los equipos. Cierra y vuelve a abrir el editor para revisar los cambios.', 409);
        let settings;
        try { settings = mergeTeamSettings(parseTeamSettings(event.team_settings), body.teams, event.team_count); } catch (error: any) { fail(error.message); }
        const result = await run('UPDATE events SET team_settings=?,team_settings_version=team_settings_version+1 WHERE id=? AND team_settings_version=? AND team_count=? AND deleted_at IS NULL', JSON.stringify(settings), event.id, body.version, event.team_count);
        if (!result.meta.changes) fail('Los equipos han cambiado durante la edición. Cierra y vuelve a abrir el editor.', 409);
        return json({ teamSettings: settings, version: event.team_settings_version + 1 });
    }
    if (action === 'organize' && req.method === 'POST') {
        onlyAdmin(s);
        const event = await eventAccess(s, body.event);
        if (event.status === 'closed') fail('Reabre el evento antes de organizar los equipos.', 409);
        const teamCount = Number(body.teamCount);
        if (!Number.isInteger(teamCount) || teamCount < MIN_TEAMS || teamCount > MAX_TEAMS) fail(`Elige entre ${MIN_TEAMS} y ${MAX_TEAMS} equipos.`);
        if (!Number.isInteger(body.revision) || body.revision !== event.roster_revision) fail('El check-in ha cambiado. Actualiza la lista y vuelve a organizar.', 409);
        const roster = await all('SELECT * FROM players WHERE event=? ORDER BY id', event.id);
        const pending = roster.filter(player => player.attendance === 'pending');
        const closeCheckin = body.closeCheckin === true;
        if (pending.length && !closeCheckin) fail('Cierra el check-in para marcar los pendientes como No asiste y organizar los equipos.');
        let plan;
        try {
            plan = allocatePlayers(roster.map(player => ({ ...JSON.parse(player.data), id: player.id, attendance: player.attendance })), teamCount, event.id);
        } catch (error: any) { fail(error.message); }
        const assigned = new Map(plan.assignments.map(player => [player.id, player]));
        const guard = 'EXISTS (SELECT 1 FROM events WHERE id=? AND roster_revision=? AND status<>? AND deleted_at IS NULL)';
        const statements = roster.map(player => {
            const assignment = assigned.get(player.id), team = assignment?.team || 0;
            const data = JSON.stringify({ ...JSON.parse(player.data), number: assignment?.number || '' });
            const attendance = closeCheckin && player.attendance === 'pending' ? 'absent' : player.attendance;
            return db().prepare(`UPDATE players SET team=?,attendance=?,data=?,version=version+1 WHERE id=? AND event=? AND (team<>? OR attendance<>? OR data<>?) AND ${guard}`).bind(team, attendance, data, player.id, event.id, team, attendance, data, event.id, event.roster_revision, 'closed');
        });
        statements.push(db().prepare(`DELETE FROM access WHERE event=? AND role='coach' AND team>? AND ${guard}`).bind(event.id, teamCount, event.id, event.roster_revision, 'closed'));
        statements.push(db().prepare(`DELETE FROM sessions WHERE event=? AND role='coach' AND team>? AND ${guard}`).bind(event.id, teamCount, event.id, event.roster_revision, 'closed'));
        // Last statement advances the revision. A competing stale transaction changes
        // no rows: every statement shares the same precondition and D1 batch is atomic.
        statements.push(db().prepare("UPDATE events SET team_count=?,roster_revision=roster_revision+1 WHERE id=? AND roster_revision=? AND status<>'closed' AND deleted_at IS NULL").bind(teamCount, event.id, event.roster_revision));
        const result = await db().batch(statements);
        if (!result[result.length - 1].meta.changes) fail('La lista o el estado del evento ha cambiado durante el reparto. Actualiza y vuelve a intentarlo.', 409);
        return json({ ...plan, revision: event.roster_revision + 1, closedPending: closeCheckin ? pending.length : 0 });
    }
    if (action === 'access' && req.method === 'POST') {
        onlyAdmin(s);
        const event = await eventAccess(s, body.event);
        const team = Number(body.team), role = team ? 'coach' : 'speaker';
        if (team === 0 && event.company === 'hundra') fail('Los eventos de Hundra no tienen speaker.', 403);
        if (team < 0 || team > event.team_count || !Number.isInteger(team))
            fail('Equipo no válido.');
        const administratorHash = (env as any).ADMIN_PASSWORD ? await hash(String((env as any).ADMIN_PASSWORD)) : '';
        for (let attempt = 0; attempt < 40; attempt++) {
            const code = randomAccessPin();
            const codeHash = await hash(code);
            if (codeHash === administratorHash) continue;
            // D1 batches are atomic. Guard every statement so a collision leaves
            // the previous code and sessions intact, including concurrent requests.
            const guard = 'NOT EXISTS (SELECT 1 FROM access WHERE hash=?) AND EXISTS (SELECT 1 FROM events WHERE id=? AND team_count>=? AND deleted_at IS NULL)';
            const results = await db().batch([
                db().prepare(`DELETE FROM access WHERE event=? AND role=? AND team=? AND ${guard}`).bind(body.event, role, team, codeHash, body.event, team),
                db().prepare(`DELETE FROM sessions WHERE event=? AND role=? AND team=? AND ${guard}`).bind(body.event, role, team, codeHash, body.event, team),
                db().prepare(`INSERT INTO access (id,event,role,team,hash) SELECT ?,?,?,?,? WHERE ${guard}`).bind(id(), body.event, role, team, codeHash, codeHash, body.event, team),
            ]);
            if (results[2].meta.changes) return json({ code, role, team });
            const latest = await one('SELECT team_count FROM events WHERE id=?', body.event);
            if (!latest || team > latest.team_count) fail('El número de equipos ha cambiado. Actualiza antes de generar el acceso.', 409);
        }
        fail('No se ha podido generar un PIN libre. Vuelve a intentarlo.', 503);
    }
    if (action === 'sheet' && req.method === 'POST') {
        onlyAdmin(s);
        let link: URL;
        try {
            link = new URL(body.url);
        }
        catch {
            fail('Enlace no válido.');
        }
        if (link!.hostname !== 'docs.google.com')
            fail('Usa un enlace de Google Sheets.');
        const sid = link!.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]+)\//)?.[1];
        if (!sid)
            fail('Enlace de hoja no válido.');
        const gid = new URLSearchParams(link!.hash.slice(1)).get('gid') || link!.searchParams.get('gid') || '';
        const response = await fetch(`https://docs.google.com/spreadsheets/d/${sid}/export?format=csv${gid ? '&gid=' + encodeURIComponent(gid) : ''}`, { redirect: 'follow' });
        const csv = await response.text();
        if (!response.ok || csv.trim().startsWith('<') || csv.length > 900000)
            fail('No se puede leer esta hoja desde la web. Descárgala como CSV en Google Sheets y súbela aquí; no hace falta cambiar sus permisos.');
        return json({ csv });
    }
    if (action === 'import' && req.method === 'POST') {
        onlyAdmin(s);
        const ev = await eventAccess(s, body.event);
        if (ev.status === 'closed')
            fail('Reabre el evento antes de importar.');
        if (!Array.isArray(body.players) || !body.players.length || body.players.length > 300)
            fail('Importa entre 1 y 300 jugadores.');
        const existing = await all('SELECT id,data,version FROM players WHERE event=?', body.event);
        const key = (p: any) => clean(p.name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() + '|' + clean(p.birthyear);
        const seen = new Set(existing.map(x => key(JSON.parse(x.data))));
        const rows: any[] = [], enrichment: any[] = [];
        let skipped = 0;
        for (const p of body.players) {
            if (!clean(p.name))
                continue;
            if (seen.has(key(p))) {
                const matches = existing.filter(row => key(JSON.parse(row.data)) === key(p));
                if (matches.length === 1 && clean(p.birthyear)) {
                    const old = JSON.parse(matches[0].data), next = { ...old };
                    for (const field of ['currentStudies', 'desiredDegree', 'englishLevel']) if (!clean(old[field]) && clean(p[field])) next[field] = clean(p[field], 180);
                    if (old.budgetAnnualEUR == null && p.budgetAnnualEUR != null && String(p.budgetAnnualEUR).trim()) next.budgetAnnualEUR = parseBudget(p.budgetAnnualEUR);
                    if (JSON.stringify(next) !== JSON.stringify(old)) enrichment.push(db().prepare('UPDATE players SET data=?,version=version+1 WHERE id=? AND version=? AND EXISTS (SELECT 1 FROM events WHERE id=? AND deleted_at IS NULL)').bind(JSON.stringify(next), matches[0].id, matches[0].version, body.event));
                }
                skipped++;
                continue;
            }
            seen.add(key(p));
            const data: Record<string,any> = Object.fromEntries(['name', 'birthyear', 'club', 'position', 'phone', 'city', 'currentCategory', 'currentLeague', 'currentStudies', 'desiredDegree', 'englishLevel', 'number'].map(k => [k, clean(p[k], k === 'name' ? 180 : 120)]));
            data.budgetAnnualEUR = parseBudget(p.budgetAnnualEUR);
            rows.push(db().prepare('INSERT INTO players (id,event,team,attendance,data,version,goals) SELECT ?,?,0,?,?,0,0 WHERE EXISTS (SELECT 1 FROM events WHERE id=? AND deleted_at IS NULL)').bind(id(), body.event, 'pending', JSON.stringify(data), body.event));
        }
        for (let i = 0; i < rows.length; i += 75)
            await db().batch([...rows.slice(i, i + 75), db().prepare('UPDATE events SET roster_revision=roster_revision+1 WHERE id=?').bind(body.event)]);
        let updated = 0;
        for (let i = 0; i < enrichment.length; i += 75) { const result = await db().batch(enrichment.slice(i, i + 75)); updated += result.reduce((sum: number, entry: any) => sum + entry.meta.changes, 0); }
        return json({ added: rows.length, skipped, updated });
    }
    if (action === 'player' && req.method === 'POST') {
        const p = await playerAccess(s, body.id);
        const event = await eventAccess(s, p.event);
        const old = JSON.parse(p.data);
        const data = { ...old };
        onlyAdmin(s);
        const fields = s.role === 'admin' ? ['name', 'birthyear', 'club', 'position', 'phone', 'city', 'currentCategory', 'currentLeague', 'currentStudies', 'desiredDegree', 'englishLevel', 'number'] : ['position', 'number'];
        for (const field of fields)
            if (field in body)
                data[field] = clean(body[field], 180);
        if (s.role === 'admin' && 'budgetAnnualEUR' in body) data.budgetAnnualEUR = parseBudget(body.budgetAnnualEUR);
        if (!data.name)
            fail('El nombre es obligatorio.');
        const team = s.role === 'admin' && body.team !== undefined ? Number(body.team) : p.team;
        const attendance = s.role === 'admin' && body.attendance !== undefined ? body.attendance : p.attendance;
        if (!Number.isInteger(team) || team < 0 || team > event.team_count || !['present', 'absent', 'pending'].includes(attendance))
            fail('Equipo o asistencia no válido.');
        if (attendance === 'present' && team > 0) {
            const allowed = jerseyNumbers(data.position || '');
            const others = await all("SELECT data FROM players WHERE event=? AND team=? AND attendance='present' AND id<>?", p.event, team, p.id);
            const occupied = new Set(others.map(other => String(JSON.parse(other.data).number || '')));
            const requested = body.number !== undefined && String(data.number || '') !== String(old.number || '');
            if (requested && data.number && (!allowed.includes(data.number) || occupied.has(data.number))) fail('Ese dorsal no está disponible. Los porteros usan 1 o 13 y los jugadores de campo 2–12 o 14–22, sin repetir dentro del equipo.', 409);
            if (!allowed.includes(data.number) || occupied.has(data.number)) data.number = allowed.find(number => !occupied.has(number));
            if (!data.number) fail('No quedan dorsales libres para ese puesto en este equipo. Elige otro equipo o aumenta el número de equipos.', 409);
        } else data.number = '';
        const results = await db().batch([
            db().prepare("UPDATE players SET data=?,team=?,attendance=?,version=version+1 WHERE id=? AND version=? AND EXISTS (SELECT 1 FROM events WHERE id=? AND team_count>=? AND status<>'closed' AND deleted_at IS NULL AND roster_revision=?) AND (?<>'present' OR ?=0 OR NOT EXISTS (SELECT 1 FROM players other WHERE other.event=? AND other.team=? AND other.attendance='present' AND other.id<>? AND CAST(json_extract(other.data,'$.number') AS TEXT)=?))").bind(JSON.stringify(data), team, attendance, p.id, body.version, p.event, team, event.roster_revision, attendance, team, p.event, team, p.id, data.number),
            db().prepare('UPDATE events SET roster_revision=roster_revision+1 WHERE id=?').bind(p.event),
        ]);
        const result = results[0];
        if (!result.meta.changes)
            fail('Otro dispositivo ha cambiado esta ficha. Actualiza y vuelve a intentarlo.', 409);
        return json({ ok: true });
    }
    if (action === 'evaluation' && req.method === 'POST') {
        const p = await playerAccess(s, body.id);
        const scores = body.scores;
        if (!Array.isArray(scores) || scores.length !== 4 || scores.some((n: any) => n !== null && (!Number.isInteger(n) || n < 1 || n > 10)))
            fail('Puntúa cada apartado del 1 al 10.');
        if (body.category && !categories.includes(body.category))
            fail('Categoría no válida.');
        const data = JSON.stringify({ scores, comment: clean(body.comment, 6000), category: clean(body.category) });
        const version = Number(body.version) || 0;
        const existing = await one('SELECT version FROM evaluations WHERE player=?', p.id);
        const scope = " AND EXISTS (SELECT 1 FROM events WHERE id=players.event AND deleted_at IS NULL AND status<>'closed')" + (s.role === 'admin' ? '' : ' AND team=' + Number(s.team) + ' AND attendance=\'present\'');
        let result;
        if (!existing) {
            if (version !== 0)
                fail('La valoración ha cambiado.', 409);
            result = await run(`INSERT INTO evaluations (player,data,version,updated,author) SELECT id,?,1,?,? FROM players WHERE id=?${scope} ON CONFLICT(player) DO NOTHING`, data, Date.now(), s.role, p.id);
        }
        else
            result = await run(`UPDATE evaluations SET data=?,version=version+1,updated=?,author=? WHERE player=? AND version=? AND EXISTS (SELECT 1 FROM players WHERE id=?${scope})`, data, Date.now(), s.role, p.id, version, p.id);
        if (!result.meta.changes)
            fail('La valoración o el equipo ha cambiado. Cierra la ficha y ábrela de nuevo para revisar la versión actual.', 409);
        return json({ ok: true });
    }
    if (action === 'news' && req.method === 'POST') {
        onlyAdmin(s);
        const companyEvent = await eventAccess(s, body.event);
        if (companyEvent.company === 'hundra') fail('El speaker solo está disponible en United Sports Agency.', 403);
        const p = body.player ? await playerAccess(s, body.player) : null;
        const e = await eventAccess(s, body.event);
        if (e.status === 'closed')
            fail('El evento está cerrado.', 409);
        if (s.role === 'speaker')
            fail('El speaker solo puede marcar noticias como anunciadas.', 403);
        if (!p && s.role !== 'admin')
            fail('Selecciona un jugador de tu equipo.', 403);
        if (p && p.event !== body.event)
            fail('Jugador de otro evento.');
        const kind = ['goal', 'clean', 'note'].includes(body.kind) ? body.kind : 'note';
        const nid = clean(body.requestId, 80) || id();
        const team = p?.team || 0;
        const name = p ? JSON.parse(p.data).name : '';
        const text = kind === 'goal' ? `${name} ha marcado un gol.` : kind === 'clean' ? `${name} ha terminado el partido con la portería a cero.` : clean(body.text, 1400);
        if (!text)
            fail('Escribe la noticia.');
        const duplicate = await one('SELECT id FROM news WHERE id=?', nid);
        if (duplicate)
            return json({ ok: true });
        const insert = db().prepare("INSERT INTO news (id,event,team,player,text,kind,announced,created) SELECT ?,?,?,?,?,?,0,? WHERE EXISTS (SELECT 1 FROM events WHERE id=? AND deleted_at IS NULL AND status<>'closed')").bind(nid, body.event, team, p?.id || null, text, kind, Date.now(), body.event);
        const result = kind === 'goal' && p
            ? (await db().batch([insert, db().prepare('UPDATE players SET goals=goals+1,version=version+1 WHERE id=? AND EXISTS (SELECT 1 FROM events WHERE id=? AND deleted_at IS NULL AND status<>\'closed\') AND EXISTS (SELECT 1 FROM news WHERE id=?)').bind(p.id, body.event, nid)]))[0]
            : await insert.run();
        if (!result.meta.changes) fail('El evento ha cambiado o está en la papelera.', 409);
        return json({ ok: true });
    }
    if (action === 'announce' && req.method === 'POST') {
        if (!['admin', 'speaker'].includes(s.role))
            fail('Acceso restringido al speaker.', 403);
        const n = await one('SELECT * FROM news WHERE id=?', body.id);
        if (!n)
            fail('Noticia no encontrada.', 404);
        await eventAccess(s, n.event);
        await run('UPDATE news SET announced=? WHERE id=? AND EXISTS (SELECT 1 FROM events WHERE id=news.event AND deleted_at IS NULL)', body.announced ? 1 : 0, n.id);
        return json({ ok: true });
    }
    fail('Ruta no encontrada.', 404);
}

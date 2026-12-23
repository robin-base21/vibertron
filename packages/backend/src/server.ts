import { mkdirSync } from 'node:fs';
import type { App, Handler, Routes } from './app';
import { purgeExpiredSessions } from './auth/session';
import { migrateDb, openDb } from './db';
import { env as defaultEnv, type Env } from './env';
import { corsHeaders, errorResponse, json, notFound, withHeaders } from './http';
import { Live } from './live/broadcast';
import { websocketHandlers, wsData, type WSData } from './live/ws';
import { adminRoutes } from './routes/admin';
import { announcementRoutes } from './routes/announcements';
import { attendeeRoutes } from './routes/attendee';
import { authRoutes } from './routes/auth';
import { blueprintRoutes } from './routes/blueprints';
import { deviceRoutes } from './routes/devices';
import { eventRoutes } from './routes/events';
import { inviteRoutes } from './routes/invites';
import { joinRoutes } from './routes/join';
import { endExpiredEvents, launchRoutes } from './routes/launch';
import { liveRoutes } from './routes/live';
import { publishRoutes } from './routes/publish';
import { teamRoutes } from './routes/teams';
import { votingRoutes } from './routes/voting';

export interface ServerOptions {
	port?: number;
	dbPath?: string;
	env?: Partial<Env>;
	fetch?: typeof fetch;
	/** How often live events past endsAt are ended (default 5 s). */
	autoEndIntervalMs?: number;
	/** Run migrations on boot (default true). */
	migrate?: boolean;
}

export function createServer(opts: ServerOptions = {}) {
	const env: Env = { ...defaultEnv, ...opts.env };
	if (opts.port !== undefined) env.port = opts.port;
	if (opts.dbPath !== undefined) env.databasePath = opts.dbPath;

	const db = openDb(env.databasePath);
	if (opts.migrate !== false) migrateDb(db);
	mkdirSync(env.uploadDir, { recursive: true });

	const app: App = { db, env, live: new Live(), fetch: opts.fetch ?? fetch };
	const cors = corsHeaders(env.corsOrigin);

	const wrap =
		(h: Handler): Handler =>
		async (req) => {
			let res: Response;
			try {
				res = await h(req);
			} catch (err) {
				res = errorResponse(err);
			}
			return withHeaders(res, cors);
		};

	const routes: Routes = {
		'/api/health': { GET: () => json({ ok: true, time: Date.now() }) },
		...authRoutes(app),
		...adminRoutes(app),
		...eventRoutes(app),
		...inviteRoutes(app),
		...joinRoutes(app),
		...attendeeRoutes(app),
		...blueprintRoutes(app),
		...launchRoutes(app),
		...liveRoutes(app),
		...votingRoutes(app),
		...teamRoutes(app),
		...publishRoutes(app),
		...announcementRoutes(app),
		...deviceRoutes(app)
	};
	const wrapped: Routes = {};
	for (const [path, methods] of Object.entries(routes)) {
		wrapped[path] = Object.fromEntries(Object.entries(methods).map(([m, h]) => [m, wrap(h)]));
	}

	const server = Bun.serve<WSData>({
		port: env.port,
		routes: wrapped,
		fetch(req, server) {
			const url = new URL(req.url);
			if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
			if (url.pathname === '/ws') {
				if (server.upgrade(req, { data: wsData(app, req) })) return undefined;
				return new Response('WebSocket upgrade failed', { status: 400 });
			}
			const known = Object.keys(routes).some((p) => new RegExp(`^${p.replace(/:[^/]+/g, '[^/]+')}$`).test(url.pathname));
			const res = known
				? Response.json({ error: 'method_not_allowed', message: 'Method not allowed' }, { status: 405 })
				: errorResponse(notFound());
			return withHeaders(res, cors);
		},
		websocket: websocketHandlers(app)
	});
	app.live.attach(server);

	const timers = [
		setInterval(() => purgeExpiredSessions(db), 60 * 60 * 1000),
		setInterval(() => {
			try {
				endExpiredEvents(app);
			} catch (err) {
				console.error('auto-end failed', err);
			}
		}, opts.autoEndIntervalMs ?? 5_000)
	];

	return {
		app,
		server,
		url: server.url.toString().replace(/\/$/, ''),
		async stop() {
			for (const t of timers) clearInterval(t);
			await server.stop(true);
			db.$client.close();
		}
	};
}

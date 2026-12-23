import { AnnouncementBody } from 'common';
import { eq } from 'drizzle-orm';
import type { App, Routes } from '../app';
import { requireEventManager, requireUser } from '../auth/guards';
import { announcements } from '../db/schema';
import { announcementDTO } from '../dto';
import { conflict, json, notFound, parseBody } from '../http';

// Short messages from the host to everyone in the event (shown on every phone).

export function announcementRoutes(app: App): Routes {
	const { db } = app;

	return {
		'/api/events/:id/announcements': {
			POST: async (req) => {
				const { event } = requireEventManager(app, req, req.params.id!);
				const { body } = await parseBody(req, AnnouncementBody);
				if (event.status === 'draft') throw conflict('Nobody is here yet: open joining first');
				const row = db.insert(announcements).values({ id: crypto.randomUUID(), eventId: event.id, body }).returning().get();
				const announcement = announcementDTO(row);
				app.live.toEvent(event.id, { type: 'announcement.created', announcement });
				return json({ announcement }, { status: 201 });
			}
		},
		'/api/announcements/:id': {
			DELETE: (req) => {
				const row = db.select().from(announcements).where(eq(announcements.id, req.params.id!)).get();
				if (!row) {
					requireUser(app, req);
					throw notFound('Announcement not found');
				}
				requireEventManager(app, req, row.eventId);
				db.delete(announcements).where(eq(announcements.id, row.id)).run();
				app.live.toEvent(row.eventId, { type: 'announcement.removed', eventId: row.eventId, announcementId: row.id });
				return json({ ok: true });
			}
		}
	};
}

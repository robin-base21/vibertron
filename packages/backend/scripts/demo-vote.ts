/*
Dev only: the demo bots vote, one ballot every few seconds, so the vote counters and the team round
closing by itself can be seen. Only the bots of `bun run demo` vote (see demo-names.ts), never you.
Keeps watching until Ctrl+C, so it votes again after "Back to team vote…" or "Back to pitch vote…".
Sessions are opened straight in the local dev DB (bots have no password); ballots go through the API.

  bun run demo:vote <slug>              one ballot every 2 s
  bun run demo:vote <slug> --every 0.5
*/
import { parseArgs } from "node:util";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { groupEligibleVoters, pitchEligibleVoters } from "common";
import { createSession } from "../src/auth/session";
import { openDb } from "../src/db";
import { ballots, events, participants, users } from "../src/db/schema";
import { pitchProjects, projectDTOs, teamRosters } from "../src/dto";
import { loadEnv } from "../src/env";
import { BOT_NAMES } from "./demo-names";

const { values: args, positionals } = parseArgs({
  options: { every: { type: "string", default: "2" } },
  allowPositionals: true,
  strict: true,
});

const env = loadEnv();
const API = process.env.PUBLIC_API_URL || `http://localhost:${env.port}`;
const slug = positionals[0];
if (!slug) throw new Error("Usage: bun run demo:vote <event slug>");
const everyMs = Number(args.every) * 1000;

const db = openDb(env.databasePath);
const eventRow = db.select().from(events).where(eq(events.slug, slug)).get();
if (!eventRow) throw new Error(`No event /${slug}`);
const eventId = eventRow.id;

// Bots: demo names without an email. Anyone who joined with the same name and no email counts too.
const bots = new Map(
  db
    .select({ pid: participants.id, userId: users.id, name: users.displayName })
    .from(participants)
    .innerJoin(users, eq(users.id, participants.userId))
    .where(
      and(
        eq(participants.eventId, eventId),
        inArray(users.displayName, BOT_NAMES),
        isNull(users.email),
      ),
    )
    .all()
    .map((b) => [b.pid, b]),
);
if (bots.size === 0) throw new Error(`/${slug} has no demo bots`);
const cookies = new Map<string, string>();
const cookieOf = (pid: string) => {
  if (!cookies.has(pid))
    cookies.set(
      pid,
      createSession(db, bots.get(pid)!.userId, false).split(";")[0]!,
    );
  return cookies.get(pid)!;
};

function shuffle<T>(xs: T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The next bot that still has to vote in the open round, with its candidates. */
function nextVote(
  phase: string,
): { pid: string; candidates: string[]; names: Map<string, string> } | null {
  if (phase !== "group" && phase !== "pitch") return null;
  const voted = new Set(
    db
      .select({ voter: ballots.voterParticipantId })
      .from(ballots)
      .where(and(eq(ballots.eventId, eventId), eq(ballots.round, phase)))
      .all()
      .map((b) => b.voter),
  );
  const all = projectDTOs(db, eventId);
  const names = new Map(all.map((p) => [p.id, p.name]));
  const rosters = teamRosters(db, eventId);
  const todo: { pid: string; candidates: string[] }[] = [];
  if (phase === "group") {
    for (const r of rosters) {
      const own = all.filter((p) => p.teamId === r.teamId);
      for (const pid of groupEligibleVoters(r.groupVoterIds, own))
        todo.push({ pid, candidates: own.map((p) => p.id) });
    }
  } else {
    const pitches = pitchProjects(db, eventId, all);
    for (const pid of pitchEligibleVoters(
      rosters.flatMap((r) => r.memberIds),
      pitches,
    ))
      todo.push({ pid, candidates: pitches.map((p) => p.id) });
  }
  const open = shuffle(
    todo.filter(
      (t) => bots.has(t.pid) && !voted.has(t.pid) && !refused.has(t.pid),
    ),
  );
  return open[0] ? { ...open[0], names } : null;
}

console.log(`Watching /${slug} with ${bots.size} bots. Ctrl+C to stop.`);
let lastPhase = "";
let waiting = false;
// Bots the API refused this round; not retried until the phase changes.
const refused = new Set<string>();
for (;;) {
  const phase =
    db
      .select({ phase: events.votingPhase })
      .from(events)
      .where(eq(events.id, eventId))
      .get()?.phase ?? "none";
  if (phase !== lastPhase) {
    const say: Record<string, string> = {
      none: "Voting has not started. Waiting for Start voting…",
      group: "Team round open.",
      pitch: "Pitch round open.",
      results: "Results are out. Still watching, in case you go back.",
    };
    console.log(`\n${say[phase] ?? phase}`);
    lastPhase = phase;
    waiting = false;
    refused.clear();
  }
  const vote = nextVote(phase);
  if (!vote) {
    if (!waiting && (phase === "group" || phase === "pitch")) {
      console.log(
        phase === "group"
          ? "All bots voted. The rest is up to you (or Close team round…)."
          : "All bots voted. Your turn, then Reveal winner…",
      );
      waiting = true;
    }
    await Bun.sleep(1000);
    continue;
  }
  waiting = false;
  const ranking = shuffle(vote.candidates);
  const res = await fetch(`${API}/api/e/${slug}/ballot`, {
    method: "PUT",
    headers: { cookie: cookieOf(vote.pid), "content-type": "application/json" },
    body: JSON.stringify({ round: phase, ranking }),
  });
  const who = bots.get(vote.pid)!.name;
  if (res.ok) {
    const { voting } = (await res.json()) as {
      voting: {
        phase: string;
        group: { teamsDone: number; teamsTotal: number };
        pitch: { cast: number; eligible: number };
      };
    };
    const count =
      phase === "group"
        ? `teams done ${voting.group.teamsDone}/${voting.group.teamsTotal}`
        : `${voting.pitch.cast}/${voting.pitch.eligible} in`;
    console.log(
      `${who.padEnd(7)} ${ranking.map((id) => vote.names.get(id) ?? id).join(" > ")}   (${count})`,
    );
  } else {
    console.log(
      `${who} skipped (${res.status}): ${((await res.json().catch(() => ({}))) as { message?: string }).message ?? ""}`,
    );
    refused.add(vote.pid);
  }
  await Bun.sleep(everyMs);
}

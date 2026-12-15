// Saves and loads chats in Postgres (Neon, via DATABASE_URL)
import pg from 'pg';
import {ownerOf,readJSON,limit,fail} from '../lib/workspace.mjs';

// One small connection pool, reused between requests
const pool = globalThis.__chatPool ||= new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
  max: 1, idleTimeoutMillis: 10000, connectionTimeoutMillis:5000, query_timeout:12000,
});

// Creates the tables the first time (safe to run again)
const ready = () => globalThis.__chatSchema ||= pool.query(`
  CREATE TABLE IF NOT EXISTS chats (
    owner TEXT NOT NULL, id BIGINT NOT NULL, title TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), pinned BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (owner, id));
  ALTER TABLE chats ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT false;
  CREATE TABLE IF NOT EXISTS messages (
    owner TEXT NOT NULL, chat_id BIGINT NOT NULL, position INT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')), content TEXT NOT NULL,
    names JSONB NOT NULL DEFAULT '[]', files JSONB NOT NULL DEFAULT '[]', notes TEXT, model TEXT,
    PRIMARY KEY (owner, chat_id, position),
    FOREIGN KEY (owner, chat_id) REFERENCES chats (owner, id) ON DELETE CASCADE);
  ALTER TABLE messages ADD COLUMN IF NOT EXISTS model TEXT;
`).catch(err => { globalThis.__chatSchema = null; throw err; });

const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

const handler = async (request) => {
  let owner;try{owner=ownerOf(request);if(request.method!=='GET')await limit(owner,'chat-storage',90);}catch(e){return fail(e);}
  const param = new URL(request.url).searchParams.get('id');
  const id = Number(param);
  if (param !== null && !Number.isSafeInteger(id)) return reply({ error: 'Bad chat id' }, 400);

  try {
    if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) return reply({ error: 'No database yet. Connect Neon (Postgres) in Vercel Storage.' }, 503);
    await ready();

    if (request.method === 'GET' && param === null) {
      const { rows } = await pool.query('SELECT id, title, pinned FROM chats WHERE owner = $1 ORDER BY pinned DESC, id DESC LIMIT 200', [owner]);
      return reply(rows.map(r => ({ id: Number(r.id), title: r.title, pinned: r.pinned })));
    }
    if (param === null) return reply({ error: 'Chat id required' }, 400);

    if (request.method === 'GET') {
      const { rows } = await pool.query(
        'SELECT role, content, names, files, notes, model FROM messages WHERE owner = $1 AND chat_id = $2 ORDER BY position', [owner, id]);
      return reply(rows.map(r => ({ ...r, notes: r.notes ?? undefined })));
    }
    if (request.method === 'DELETE') {
      await pool.query('DELETE FROM chats WHERE owner = $1 AND id = $2', [owner, id]);
      return reply({ ok: true });
    }
    if (request.method === 'PATCH') {
      const { pinned } = await readJSON(request,10000);
      await pool.query('UPDATE chats SET pinned = $3 WHERE owner = $1 AND id = $2', [owner, id, pinned === true]);
      return reply({ ok: true });
    }
    if (request.method !== 'PUT') return reply({ error: 'Method Not Allowed' }, 405);

    const { title, messages, pinned } = await readJSON(request,3500000);
    if (typeof title !== 'string' || !Array.isArray(messages) || messages.length>500 || messages.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string')) return reply({ error: 'Bad chat' }, 400);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO chats (owner, id, title, pinned) VALUES ($1, $2, $3, COALESCE($4::boolean,false))
         ON CONFLICT (owner, id) DO UPDATE SET title = $3, pinned=COALESCE($4::boolean,chats.pinned), updated_at = now()`, [owner, id, title.slice(0,100),typeof pinned==='boolean'?pinned:null]);
      await client.query('DELETE FROM messages WHERE owner = $1 AND chat_id = $2', [owner, id]);
      const rows=messages.map((m,i)=>({position:i,role:m.role,content:m.content,names:Array.isArray(m.names)?m.names:[],files:Array.isArray(m.files)?m.files:[],notes:typeof m.notes==='string'?m.notes:null,model:m.role==='assistant'&&typeof m.model==='string'?m.model.slice(0,100):null}));
      await client.query(`INSERT INTO messages(owner,chat_id,position,role,content,names,files,notes,model)
        SELECT $1,$2,x.position,x.role,x.content,x.names,x.files,x.notes,x.model
        FROM jsonb_to_recordset($3::jsonb) AS x(position int, role text, content text, names jsonb, files jsonb, notes text, model text)`,[owner,id,JSON.stringify(rows)]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return reply({ ok: true });
  } catch (err) {
    if(err.status)return fail(err);
    console.error('Database error:', err);
    return reply({ error: 'Database error' }, 500);
  }
};

export default { fetch: handler };

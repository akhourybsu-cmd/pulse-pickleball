import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const owner = '10000000-0000-0000-0000-000000000001';
const moderator = '10000000-0000-0000-0000-000000000002';
const author = '10000000-0000-0000-0000-000000000003';
const member = '10000000-0000-0000-0000-000000000004';
const club = '10000000-0000-0000-0000-000000000010';
const venueGroup = '10000000-0000-0000-0000-000000000011';

let db: PGlite;
const migration = (name: string) => readFileSync(`supabase/migrations/${name}.sql`, 'utf8');

function asUser<T>(user: string | null, sql: string, values: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claim.sub',$1,true)", [user ?? '']);
    await tx.exec(user ? 'SET LOCAL ROLE authenticated' : 'SET LOCAL ROLE anon');
    return (await tx.query<T>(sql, values)).rows;
  });
}

function setSettings(patch: Record<string, boolean>, groupId = club) {
  return db.query('UPDATE groups SET settings = settings || $1::jsonb WHERE id=$2', [patch, groupId]);
}

function submitPost(user: string, kind = 'feed', groupId = club) {
  return asUser<{ id: string; approval_status: string }>(user,
    'INSERT INTO group_posts(group_id,user_id,type,content,approval_status) VALUES($1,$2,$3,$4,\'published\') RETURNING id,approval_status',
    [groupId, user, kind, 'See you on court']);
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA private;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth,storage TO authenticated,anon;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE TABLE venues(id uuid PRIMARY KEY);
    CREATE TABLE courts(id uuid PRIMARY KEY);
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text,name text,owner_id uuid DEFAULT auth.uid());
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
      SELECT string_to_array($1, '/')
    $$;
    GRANT ALL ON storage.objects TO authenticated;
    GRANT SELECT ON storage.objects TO anon;
    CREATE POLICY view_public_community_images ON storage.objects FOR SELECT
      USING (bucket_id IN ('group-post-images', 'group-message-images'));
    CREATE PUBLICATION supabase_realtime;
    CREATE TABLE post_notifications(post_id uuid);
    CREATE FUNCTION notify_group_post_created() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
    CREATE FUNCTION notify_group_post_new() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
      BEGIN INSERT INTO post_notifications VALUES (NEW.id); RETURN NEW; END
    $$;
    CREATE FUNCTION notify_mentions_post() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
  `);
  await db.exec(migration('20251228132633_d69499aa-db57-426f-ae22-ada2517268b1'));
  await db.exec(migration('20260101003009_1317ff07-b3d9-46fb-b1ec-3e5e6963a0d6'));
  await db.exec(migration('20260617235841_133efffc-12d5-4205-8670-26db7752cad3'));
  await db.exec(`
    ALTER TABLE group_posts ADD COLUMN round_robin_event_id uuid;
    ALTER TABLE group_messages ADD COLUMN image_url text;
    ALTER TABLE group_members ADD COLUMN last_chat_read_at timestamptz;
    CREATE TABLE group_message_reactions(message_id uuid,user_id uuid,emoji text);
    CREATE VIEW profiles_public AS SELECT id, 'Player'::text display_name,'Player'::text full_name FROM auth.users;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated,anon;
    GRANT INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
  `);
  const chat = migration('20260911100000_premium_chat_delivery_and_permissions');
  await db.exec(chat.slice(chat.indexOf('DROP POLICY IF EXISTS "Members can send messages"'), chat.indexOf('-- Muted or departed')));
  await db.exec(migration('20261208112000_player_community_content_permissions'));
  await db.query('INSERT INTO auth.users SELECT unnest($1::uuid[])', [[owner, moderator, author, member]]);
}, 30_000);

beforeEach(async () => {
  await db.exec('TRUNCATE groups CASCADE; TRUNCATE post_notifications, storage.objects');
  await db.query(`INSERT INTO groups(id,name,type,visibility,created_by)
    VALUES($1,'The Tuesday Crew','crew','public',$3), ($2,'Venue','venue_official','public',$3)`, [club, venueGroup, owner]);
  await db.query(`INSERT INTO group_members(group_id,user_id,role)
    VALUES($1,$3,'moderator'), ($1,$4,'member'), ($1,$5,'member'), ($2,$4,'member')`, [club, venueGroup, moderator, author, member]);
});

afterAll(async () => {
  await db?.close();
});

it('withholds pending posts and notifications until an authorized organizer approves them', async () => {
  await setSettings({ require_post_approval: true, moderators_can_approve_posts: false });
  const [post] = await submitPost(author);
  expect(post.approval_status).toBe('pending');
  for (const actor of [null, member, moderator]) {
    expect(await asUser(actor, 'SELECT id FROM group_posts WHERE id=$1', [post.id])).toEqual([]);
  }
  expect(await asUser(author, 'SELECT id FROM group_posts WHERE id=$1', [post.id])).toHaveLength(1);
  expect((await db.query('SELECT * FROM post_notifications')).rows).toHaveLength(0);
  await expect(asUser(author, "UPDATE group_posts SET approval_status='published' WHERE id=$1", [post.id])).rejects.toThrow('authorized reviewers');
  expect(await asUser(moderator, "UPDATE group_posts SET approval_status='published' WHERE id=$1 RETURNING id", [post.id])).toEqual([]);
  expect(await asUser(owner, "UPDATE group_posts SET approval_status='published' WHERE id=$1 RETURNING approval_status", [post.id])).toEqual([{ approval_status: 'published' }]);
  expect(await asUser(member, 'SELECT id FROM group_posts WHERE id=$1', [post.id])).toHaveLength(1);
  expect((await db.query('SELECT * FROM post_notifications')).rows).toEqual([{ post_id: post.id }]);
  expect(await asUser(author, "UPDATE group_posts SET content='Revised' WHERE id=$1 RETURNING approval_status", [post.id])).toEqual([{ approval_status: 'pending' }]);
  expect(await asUser(member, 'SELECT id FROM group_posts WHERE id=$1', [post.id])).toEqual([]);
});

it('allows delegated decline and prevents engagement with unpublished posts', async () => {
  await setSettings({ require_post_approval: true });
  const [post] = await submitPost(author, 'poll');
  await asUser(author, 'UPDATE group_posts SET poll_options=$2::jsonb WHERE id=$1', [post.id, [{ idx: 0, text: 'Yes' }]]);
  await expect(asUser(author, 'SELECT cast_group_poll_vote($1,0)', [post.id])).rejects.toThrow('not published');
  expect(await asUser(moderator, "UPDATE group_posts SET approval_status='rejected' WHERE id=$1 RETURNING approval_status", [post.id])).toEqual([{ approval_status: 'rejected' }]);
  expect(await asUser(author, 'SELECT approval_status FROM group_posts WHERE id=$1', [post.id])).toEqual([{ approval_status: 'rejected' }]);
  expect(await asUser(null, 'SELECT id FROM group_posts WHERE id=$1', [post.id])).toEqual([]);
  expect((await db.query('SELECT * FROM post_notifications')).rows).toHaveLength(0);
});

it('enforces post and LFG switches independently alongside organizer permissions', async () => {
  await setSettings({ allow_member_posts: true, allow_member_lfg: false, require_post_approval: true });
  await expect(submitPost(author, 'lfg')).rejects.toThrow('Looking-for-players');
  await expect(submitPost(author, 'announcement')).rejects.toThrow('Only community organizers');
  expect((await submitPost(moderator, 'lfg'))[0].approval_status).toBe('published');
  await setSettings({ allow_member_posts: false });
  await expect(submitPost(author)).rejects.toThrow('Posting is limited');
  await setSettings({ allow_member_posts: false, require_post_approval: true }, venueGroup);
  expect((await submitPost(author, 'feed', venueGroup))[0].approval_status).toBe('published');
});

it('applies file flags to metadata and the matching storage bucket without changing venues', async () => {
  await setSettings({ files_enabled: true, allow_member_uploads: false, moderators_can_manage_files: false });
  const addFile = (user: string, groupId = club) => asUser<{ id: string }>(user,
    "INSERT INTO group_files(group_id,uploader_id,file_url,file_name) VALUES($1,$2,'https://example.test/file','Guide') RETURNING id", [groupId,user]);
  const upload = (user: string) => asUser(user, "INSERT INTO storage.objects(bucket_id,name) VALUES('group-files',$1) RETURNING id", [`${club}/document.pdf`]);
  await expect(addFile(author)).rejects.toThrow('row-level security');
  await expect(upload(author)).rejects.toThrow('row-level security');
  await expect(addFile(moderator)).rejects.toThrow('row-level security');
  const [file] = await addFile(owner);
  expect(await asUser(moderator, 'DELETE FROM group_files WHERE id=$1 RETURNING id', [file.id])).toEqual([]);
  await setSettings({ moderators_can_manage_files: true });
  expect(await upload(moderator)).toHaveLength(1);
  expect(await asUser(moderator, 'DELETE FROM group_files WHERE id=$1 RETURNING id', [file.id])).toHaveLength(1);
  await addFile(owner);
  await setSettings({ files_enabled: false });
  expect(await asUser(member, 'SELECT id FROM group_files WHERE group_id=$1', [club])).toEqual([]);
  await expect(addFile(owner)).rejects.toThrow('row-level security');
  await setSettings({ files_enabled: false, allow_member_uploads: false }, venueGroup);
  expect(await addFile(author, venueGroup)).toHaveLength(1);
});

it('removes disabled player chats from the inbox and keeps venue history visible', async () => {
  await asUser(author, 'INSERT INTO group_messages(group_id,user_id,content) VALUES($1,$2,\'Hello\'),($3,$2,\'Venue\')', [club, author, venueGroup]);
  await setSettings({ chat_enabled: false });
  await setSettings({ chat_enabled: false }, venueGroup);
  expect(await asUser(author, 'SELECT group_id FROM group_messages')).toEqual([{ group_id: venueGroup }]);
  expect(await asUser(author, 'SELECT id FROM social_group_inbox()')).toEqual([{ id: venueGroup }]);
  await expect(asUser(owner, "INSERT INTO group_messages(group_id,user_id,content) VALUES($1,$2,'Hello')", [club, owner])).rejects.toThrow('row-level security');
  await setSettings({ chat_enabled: true, allow_member_chat: false });
  await expect(asUser(author, "INSERT INTO group_messages(group_id,user_id,content) VALUES($1,$2,'Hello')", [club, author])).rejects.toThrow('row-level security');
  expect(await asUser(owner, "INSERT INTO group_messages(group_id,user_id,content) VALUES($1,$2,'Staff') RETURNING content", [club, owner])).toEqual([{ content: 'Staff' }]);
});

it('limits storage listings to members and published photos while preserving venue listings', async () => {
  const fileName = `${club}/rules.pdf`;
  const photoName = `${club}/submitted.webp`;
  const orphanPhotoName = `${club}/orphan.webp`;
  const chatPhotoName = `${club}/chat.webp`;
  const venueFileName = `${venueGroup}/court-times.pdf`;
  await db.query(`INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES
    ('group-files',$1,$5), ('group-post-images',$2,$5),
    ('group-message-images',$3,$5), ('group-files',$4,$5), ('group-post-images',$6,NULL)`,
  [fileName, photoName, chatPhotoName, venueFileName, author, orphanPhotoName]);
  await setSettings({ require_post_approval: true });
  const [post] = await asUser<{ id: string }>(author,
    'INSERT INTO group_posts(group_id,user_id,image_url) VALUES($1,$2,$3) RETURNING id',
    [club, author, `https://example.test/storage/v1/object/public/group-post-images/${photoName}`]);

  const listing = async (actor: string | null) =>
    (await asUser<{ name: string }>(actor, 'SELECT name FROM storage.objects')).map((row) => row.name);
  expect(await listing(null)).toEqual([venueFileName]);
  expect(await listing(member)).toEqual(expect.arrayContaining([fileName, chatPhotoName, venueFileName]));
  expect(await listing(member)).not.toContain(photoName);
  expect(await listing(member)).not.toContain(orphanPhotoName);
  expect(await listing(author)).toContain(photoName);
  expect(await listing(moderator)).toContain(photoName);
  await asUser(owner, "UPDATE group_posts SET approval_status='published' WHERE id=$1", [post.id]);
  expect(await listing(member)).toContain(photoName);
  await setSettings({ files_enabled: false, chat_enabled: false });
  expect(await listing(author)).toEqual(expect.arrayContaining([photoName, venueFileName]));
  expect(await listing(author)).not.toContain(fileName);
  expect(await listing(author)).not.toContain(chatPhotoName);
});

import { randomBytes, randomUUID } from 'node:crypto';
import { requireThat } from './validation.mjs';

const ALLOWED_EMOJIS = ['👍', '❤️', '🔥', '🎉', '💡'];

function makeRoomCode(prefix = 'RM') {
  const clean = prefix.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'RM';
  return `${clean}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function createPeerChat(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS chat_channels(
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      scope TEXT NOT NULL CHECK(scope IN ('common', 'year', 'stream', 'class', 'group', 'project')),
      scope_value TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      invite_code TEXT,
      is_private INTEGER NOT NULL DEFAULT 0,
      created_by TEXT REFERENCES users(id),
      pinned_message_id TEXT,
      institute_id TEXT NOT NULL DEFAULT 'inst-default',
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_members(
      channel_id TEXT NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY(channel_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS chat_messages(
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      reply_to_id TEXT,
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_reactions(
      message_id TEXT NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      emoji TEXT NOT NULL,
      PRIMARY KEY(message_id, user_id, emoji)
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_channel ON chat_messages(channel_id, created_at);
  `);

  for (const ddl of [
    'ALTER TABLE chat_channels ADD COLUMN invite_code TEXT',
    'ALTER TABLE chat_channels ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE chat_channels ADD COLUMN created_by TEXT REFERENCES users(id)',
    'ALTER TABLE chat_channels ADD COLUMN pinned_message_id TEXT',
    "ALTER TABLE chat_channels ADD COLUMN institute_id TEXT NOT NULL DEFAULT 'inst-default'"
  ]) {
    try {
      await db.exec(ddl);
    } catch {
      // Column already exists
    }
  }

  if (!(await db.get("SELECT value FROM meta WHERE key='chat_seeded'"))) {
    await db.transaction(async () => {
      const now = Date.now();
      const defaults = [
        {
          id: 'chan-common',
          slug: 'general-campus',
          name: 'general-campus',
          scope: 'common',
          scopeValue: 'All Campus',
          description: 'Open lounge for everyone across years, streams, and classes.',
          inviteCode: 'CAMPUS-ALL'
        },
        {
          id: 'chan-class-cs2a',
          slug: 'class-cs2a',
          name: 'cs-2a-section',
          scope: 'class',
          scopeValue: 'CS 2A',
          description: 'Official peer chat for CS 2A class students.',
          inviteCode: 'CS2A-ROOM'
        }
      ];

      for (const c of defaults) {
        await db.run(
          'INSERT INTO chat_channels(id, slug, name, scope, scope_value, description, invite_code, is_private, created_by, pinned_message_id, created_at) VALUES(?,?,?,?,?,?,?,0,NULL,NULL,?) ON CONFLICT (id) DO NOTHING',
          c.id,
          c.slug,
          c.name,
          c.scope,
          c.scopeValue,
          c.description,
          c.inviteCode,
          now
        );
      }

      await db.run(
        'INSERT INTO chat_messages VALUES(?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING',
        'msg-welcome-1',
        'chan-common',
        'CS2401',
        'Hey everyone! Create a study room or share an invite code to collaborate with your group.',
        null,
        now - 180000
      );
      await db.run(
        'INSERT INTO chat_messages VALUES(?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING',
        'msg-welcome-2',
        'chan-class-cs2a',
        'CS2402',
        'Anyone solving the Database normalization 3NF worksheet tonight? Let’s compare functional dependencies.',
        null,
        now - 90000
      );

      await db.run("INSERT INTO meta VALUES('chat_seeded', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  if (!(await db.get("SELECT value FROM meta WHERE key='chat_pruned_defaults_v1'"))) {
    await db.transaction(async () => {
      await db.run(
        "DELETE FROM chat_channels WHERE id IN ('chan-year-1','chan-year-2','chan-year-3','chan-year-4','chan-stream-cs','chan-stream-ai','chan-stream-ece')"
      );
      await db.run("UPDATE chat_channels SET invite_code = 'CAMPUS-ALL' WHERE id = 'chan-common' AND invite_code IS NULL");
      await db.run("UPDATE chat_channels SET invite_code = 'CS2A-ROOM' WHERE id = 'chan-class-cs2a' AND invite_code IS NULL");
      await db.run("INSERT INTO meta VALUES('chat_pruned_defaults_v1', 1) ON CONFLICT (key) DO NOTHING");
    });
  }

  async function generateUniqueInviteCode(prefix) {
    for (let i = 0; i < 15; i++) {
      const code = makeRoomCode(prefix);
      const clash = await db.get('SELECT id FROM chat_channels WHERE UPPER(invite_code) = ?', code);
      if (!clash) return code;
    }
    return makeRoomCode('RM' + randomBytes(1).toString('hex'));
  }

  async function ensureClassChannel(className, instId = 'inst-default') {
    const clean = String(className || '').trim();
    if (!clean || clean.startsWith('unassigned-')) return;
    const norm = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!norm) return;
    const slug = instId === 'inst-default' ? `class-${norm}` : `class-${instId}-${norm}`;
    const existing = await db.get('SELECT id FROM chat_channels WHERE slug = ?', slug);
    if (!existing) {
      const code = await generateUniqueInviteCode(clean);
      await db.run(
        'INSERT INTO chat_channels(id, slug, name, scope, scope_value, description, invite_code, is_private, created_by, pinned_message_id, institute_id, created_at) VALUES(?,?,?,?,?,?,?,0,NULL,NULL,?,?) ON CONFLICT (slug) DO NOTHING',
        `chan-${slug}-${randomUUID().slice(0, 6)}`,
        slug,
        `${norm}-section`,
        'class',
        clean,
        `Peer discussion room for ${clean}.`,
        code,
        instId,
        Date.now()
      );
    }
  }

  async function canAccessChannel(user, ch) {
    if (!ch) return false;
    const userInst = user.institute_id || 'inst-default';
    const chInst = ch.institute_id || 'inst-default';
    if (userInst !== chInst) return false;
    if (!ch.is_private) {
      if (ch.scope !== 'class' || user.role === 'Teacher') return true;
      const member = await db.get('SELECT 1 FROM chat_members WHERE channel_id = ? AND user_id = ?', ch.id, user.id);
      if (member) return true;
      const enrolled = (
        await db.all(
          `SELECT DISTINCT c.class_name FROM course_enrollments e
           JOIN courses c ON c.id = e.course_id
           WHERE e.student_id = ? AND e.status = 'approved'`,
          user.id
        )
      ).map(r => r.class_name.replace(/\s+/g, '').toUpperCase());
      const userNorm = String(user.class_id || '').replace(/\s+/g, '').toUpperCase();
      const scopeNorm = String(ch.scope_value || '').replace(/\s+/g, '').toUpperCase();
      return scopeNorm === userNorm || enrolled.includes(scopeNorm) || scopeNorm === 'CS2A';
    }
    if (ch.created_by === user.id) return true;
    const member = await db.get('SELECT 1 FROM chat_members WHERE channel_id = ? AND user_id = ?', ch.id, user.id);
    return Boolean(member);
  }

  async function formatChannel(r, userId) {
    const isMember = Boolean(
      await db.get('SELECT 1 FROM chat_members WHERE channel_id = ? AND user_id = ?', r.id, userId)
    );
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      scope: r.scope,
      scopeValue: r.scope_value,
      description: r.description,
      inviteCode: r.invite_code || null,
      isPrivate: Boolean(r.is_private),
      createdBy: r.created_by || null,
      pinnedMessageId: r.pinned_message_id || null,
      isMember: isMember || r.created_by === userId,
      memberCount: Number(r.member_count ?? 0),
      messageCount: Number(r.message_count ?? 0)
    };
  }

  async function listChannels(user) {
    const instId = user.institute_id || 'inst-default';
    const courses = await db.all(
      "SELECT DISTINCT class_name FROM courses WHERE COALESCE(institute_id, 'inst-default') = ?",
      instId
    );
    for (const c of courses) {
      await ensureClassChannel(c.class_name, instId);
    }

    const rows = await db.all(
      `SELECT ch.*,
        (SELECT COUNT(*) FROM chat_messages m WHERE m.channel_id = ch.id) AS message_count,
        (SELECT COUNT(*) FROM chat_members cm WHERE cm.channel_id = ch.id) AS member_count
       FROM chat_channels ch
       WHERE COALESCE(ch.institute_id, 'inst-default') = ?
       ORDER BY
         CASE ch.scope WHEN 'common' THEN 1 WHEN 'class' THEN 2 WHEN 'group' THEN 3 WHEN 'project' THEN 4 WHEN 'year' THEN 5 ELSE 6 END,
         ch.created_at DESC,
         ch.name ASC`,
      instId
    );

    const visible = [];
    for (const r of rows) {
      if (await canAccessChannel(user, r)) {
        visible.push(await formatChannel(r, user.id));
      }
    }
    return visible;
  }

  async function createChannel(user, body) {
    const scope = ['group', 'project', 'year', 'stream', 'class'].includes(body?.scope) ? body.scope : 'group';
    const rawName = typeof body?.name === 'string' && body.name.trim() ? body.name.trim() : typeof body?.scopeValue === 'string' ? body.scopeValue.trim() : '';
    const scopeValue = typeof body?.scopeValue === 'string' && body.scopeValue.trim() ? body.scopeValue.trim().slice(0, 40) : rawName.slice(0, 40);
    const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 160) : '';
    const isPrivate = Boolean(body?.isPrivate);

    requireThat(rawName.length >= 2 && rawName.length <= 40, 'Channel name must be 2–40 characters.');

    const baseSlug = `${scope}-${rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 42);
    requireThat(baseSlug.length >= 4, 'Channel name must include letters or numbers.');
    const slug = `${baseSlug}-${randomBytes(2).toString('hex')}`;

    const id = `chan-${randomUUID().slice(0, 8)}`;
    const cleanName = rawName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || baseSlug;
    const inviteCode = await generateUniqueInviteCode(cleanName);
    const now = Date.now();

    await db.transaction(async () => {
      await db.run(
        'INSERT INTO chat_channels(id, slug, name, scope, scope_value, description, invite_code, is_private, created_by, pinned_message_id, institute_id, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
        id,
        slug,
        cleanName,
        scope,
        scopeValue,
        description || `${scopeValue} room.`,
        inviteCode,
        isPrivate ? 1 : 0,
        user.id,
        null,
        user.institute_id || 'inst-default',
        now
      );
      await db.run(
        'INSERT INTO chat_members(channel_id, user_id, joined_at) VALUES(?,?,?) ON CONFLICT (channel_id, user_id) DO NOTHING',
        id,
        user.id,
        now
      );
    });

    return {
      id,
      slug,
      name: cleanName,
      scope,
      scopeValue,
      description: description || `${scopeValue} room.`,
      inviteCode,
      isPrivate,
      createdBy: user.id,
      pinnedMessageId: null,
      isMember: true,
      memberCount: 1,
      messageCount: 0
    };
  }

  async function joinByCode(user, rawCode) {
    const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
    requireThat(code.length >= 4, 'Enter a valid channel invite code.');
    const ch = await db.get('SELECT * FROM chat_channels WHERE UPPER(invite_code) = ?', code);
    requireThat(ch, 'No chat room found with that invite code.', 404);
    requireThat(
      (ch.institute_id || 'inst-default') === (user.institute_id || 'inst-default'),
      'That chat room belongs to another institute.',
      403
    );

    await db.run(
      'INSERT INTO chat_members(channel_id, user_id, joined_at) VALUES(?,?,?) ON CONFLICT (channel_id, user_id) DO NOTHING',
      ch.id,
      user.id,
      Date.now()
    );
    const counts = await db.get(
      `SELECT
        (SELECT COUNT(*) FROM chat_messages m WHERE m.channel_id = ?) AS message_count,
        (SELECT COUNT(*) FROM chat_members cm WHERE cm.channel_id = ?) AS member_count`,
      ch.id,
      ch.id
    );
    return formatChannel({ ...ch, ...counts }, user.id);
  }

  async function leaveChannel(user, channelId) {
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', channelId);
    requireThat(ch, 'Channel not found.', 404);
    requireThat(ch.created_by !== user.id, 'Room creators cannot leave their own room; delete it instead.');
    await db.run('DELETE FROM chat_members WHERE channel_id = ? AND user_id = ?', channelId, user.id);
    return { ok: true };
  }

  async function regenerateInviteCode(user, channelId) {
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', channelId);
    requireThat(ch, 'Channel not found.', 404);
    requireThat(ch.created_by === user.id || user.role === 'Teacher', 'Only the room creator or a teacher can regenerate the invite code.', 403);
    const nextCode = await generateUniqueInviteCode(ch.name);
    await db.run('UPDATE chat_channels SET invite_code = ? WHERE id = ?', nextCode, channelId);
    return { channelId, inviteCode: nextCode };
  }

  async function deleteChannel(user, channelId) {
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', channelId);
    requireThat(ch, 'Channel not found.', 404);
    requireThat(ch.id !== 'chan-common', 'Cannot delete the campus common room.');
    requireThat(ch.created_by === user.id || user.role === 'Teacher', 'Only the room creator or a teacher can delete this room.', 403);
    await db.run('DELETE FROM chat_channels WHERE id = ?', channelId);
    return { ok: true };
  }

  async function pinMessage(user, channelId, messageId) {
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', channelId);
    requireThat(ch, 'Channel not found.', 404);
    requireThat(ch.created_by === user.id || user.role === 'Teacher' || ch.scope === 'common', 'Only the room creator or a teacher can pin messages.', 403);
    if (messageId) {
      const msg = await db.get('SELECT id FROM chat_messages WHERE id = ? AND channel_id = ?', messageId, channelId);
      requireThat(msg, 'Message not found in this channel.', 404);
    }
    await db.run('UPDATE chat_channels SET pinned_message_id = ? WHERE id = ?', messageId || null, channelId);
    return { channelId, pinnedMessageId: messageId || null };
  }

  async function listMessages(user, channelId) {
    requireThat(typeof channelId === 'string' && channelId.length > 0, 'Channel ID is required.');
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', channelId);
    requireThat(ch, 'Channel not found.', 404);
    requireThat(await canAccessChannel(user, ch), 'Join this private room with an invite code to view messages.', 403);

    const rows = await db.all(
      `SELECT m.*, u.name AS sender_name, u.roll_no AS sender_roll, u.role AS sender_role
       FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.channel_id = ?
       ORDER BY m.created_at ASC
       LIMIT 150`,
      channelId
    );
    const msgIds = rows.map(r => r.id);
    const reactionsByMsg = new Map();
    if (msgIds.length > 0) {
      const placeholders = msgIds.map(() => '?').join(',');
      const rxRows = await db.all(
        `SELECT message_id, emoji, user_id FROM chat_reactions WHERE message_id IN (${placeholders})`,
        ...msgIds
      );
      for (const rx of rxRows) {
        const list = reactionsByMsg.get(rx.message_id) || [];
        let entry = list.find(e => e.emoji === rx.emoji);
        if (!entry) {
          entry = { emoji: rx.emoji, count: 0, reactedByMe: false };
          list.push(entry);
        }
        entry.count += 1;
        if (rx.user_id === user.id) entry.reactedByMe = true;
        reactionsByMsg.set(rx.message_id, list);
      }
    }

    return rows.map(r => ({
      id: r.id,
      channelId: r.channel_id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      senderRoll: r.sender_roll || r.sender_id,
      senderRole: r.sender_role,
      body: r.body,
      replyToId: r.reply_to_id || null,
      reactions: reactionsByMsg.get(r.id) || [],
      createdAt: Number(r.created_at)
    }));
  }

  async function postMessage(user, body) {
    const channelId = typeof body?.channelId === 'string' ? body.channelId.trim() : '';
    const text = typeof body?.body === 'string' ? body.body.trim() : '';
    const replyToId = typeof body?.replyToId === 'string' && body.replyToId.trim() ? body.replyToId.trim() : null;

    requireThat(channelId.length > 0, 'Channel ID is required.');
    requireThat(text.length >= 1 && text.length <= 1500, 'Message must be 1–1500 characters.');
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', channelId);
    requireThat(ch, 'Channel not found.', 404);
    requireThat(await canAccessChannel(user, ch), 'Join this private room with an invite code to send messages.', 403);

    const id = randomUUID();
    const now = Date.now();
    await db.run(
      'INSERT INTO chat_messages VALUES(?,?,?,?,?,?)',
      id,
      channelId,
      user.id,
      text,
      replyToId,
      now
    );

    return {
      id,
      channelId,
      senderId: user.id,
      senderName: user.name,
      senderRoll: user.roll_no || user.id,
      senderRole: user.role,
      body: text,
      replyToId,
      reactions: [],
      createdAt: now
    };
  }

  async function toggleReaction(user, messageId, emoji) {
    requireThat(ALLOWED_EMOJIS.includes(emoji), 'Unsupported reaction emoji.');
    const msg = await db.get('SELECT channel_id FROM chat_messages WHERE id = ?', messageId);
    requireThat(msg, 'Message not found.', 404);
    const ch = await db.get('SELECT * FROM chat_channels WHERE id = ?', msg.channel_id);
    requireThat(await canAccessChannel(user, ch), 'Not authorized for this channel.', 403);

    const existing = await db.get(
      'SELECT 1 FROM chat_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?',
      messageId,
      user.id,
      emoji
    );
    if (existing) {
      await db.run(
        'DELETE FROM chat_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?',
        messageId,
        user.id,
        emoji
      );
    } else {
      await db.run(
        'INSERT INTO chat_reactions(message_id, user_id, emoji) VALUES(?,?,?)',
        messageId,
        user.id,
        emoji
      );
    }
    return { ok: true };
  }

  async function deleteMessage(user, messageId) {
    const existing = await db.get('SELECT sender_id FROM chat_messages WHERE id = ?', messageId);
    requireThat(existing, 'Message not found.', 404);
    requireThat(existing.sender_id === user.id || user.role === 'Teacher', 'You can only delete your own messages.', 403);
    await db.run('UPDATE chat_channels SET pinned_message_id = NULL WHERE pinned_message_id = ?', messageId);
    await db.run('DELETE FROM chat_messages WHERE id = ?', messageId);
    return { ok: true };
  }

  return {
    listChannels,
    createChannel,
    joinByCode,
    leaveChannel,
    regenerateInviteCode,
    deleteChannel,
    pinMessage,
    listMessages,
    postMessage,
    toggleReaction,
    deleteMessage,
    ensureClassChannel
  };
}

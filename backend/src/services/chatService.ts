import { randomUUID } from 'crypto';
import { RowDataPacket } from 'mysql2/promise';
import { pool } from '../database/connection';
import { buildSchemaAwareInsert } from '../database/tableSchema';

export async function listConversations(userId: string) {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 30`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title || 'New Conversation',
    language_mode: r.language_mode || 'te-en',
    created_at: r.created_at,
    updated_at: r.updated_at || r.created_at,
  }));
}

export async function createConversation(userId: string, title = 'New Conversation', languageMode = 'te-en') {
  const id = randomUUID();
  const ins = await buildSchemaAwareInsert('conversations', {
    id,
    user_id: userId,
    title,
    language_mode: languageMode,
  });
  await pool.execute(ins.sql, ins.values);
  return { id, title, language_mode: languageMode };
}

export async function getConversationMessages(userId: string, conversationId: string) {
  const [convRows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM conversations WHERE id = ? AND user_id = ? LIMIT 1`,
    [conversationId, userId]
  );
  if (convRows.length === 0) {
    return null;
  }

  const [messages] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, id ASC`,
    [conversationId]
  );

  return {
    conversation: {
      id: convRows[0].id,
      title: convRows[0].title || 'New Conversation',
      language_mode: convRows[0].language_mode || 'te-en',
      created_at: convRows[0].created_at,
      updated_at: convRows[0].updated_at || convRows[0].created_at,
    },
    messages: messages.map((m) => ({
      id: m.id,
      conversation_id: m.conversation_id,
      role: m.role,
      content: m.content,
      input_mode: m.input_mode || 'text',
      intent_json: typeof m.intent_json === 'string' ? JSON.parse(m.intent_json) : m.intent_json ?? null,
      execution_status: m.execution_status ?? null,
      created_at: m.created_at,
    })),
  };
}

export async function deleteConversation(userId: string, conversationId: string) {
  await pool.execute(`DELETE FROM conversations WHERE id = ? AND user_id = ?`, [conversationId, userId]);
}

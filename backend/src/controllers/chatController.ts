import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../types';
import {
  createConversation,
  deleteConversation,
  getConversationMessages,
  listConversations,
} from '../services/chatService';
import { confirmPendingCommand, processUserMessage } from '../automation/commandProcessor';
import { AppError } from '../middleware/errorHandler';

const sendMessageSchema = z.object({
  conversationId: z.string().min(1).max(64).optional(),
  message: z.string().min(1).max(2000),
  inputMode: z.enum(['text', 'voice']).default('text'),
});

const confirmSchema = z.object({
  approved: z.boolean(),
});

export async function getConversations(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const conversations = await listConversations(req.user!.id);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
}

export async function postConversation(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : 'New Conversation';
    const languageMode = ['en-US', 'te-IN', 'te-en'].includes(req.body?.languageMode) ? req.body.languageMode : 'te-en';
    const conversation = await createConversation(req.user!.id, title, languageMode);
    res.status(201).json({ conversation });
  } catch (err) {
    next(err);
  }
}

export async function getMessages(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const conversationId = String(req.params.id || '').trim();
    if (!conversationId) {
      throw new AppError('Invalid conversation ID.', 400);
    }
    const data = await getConversationMessages(req.user!.id, conversationId);
    if (!data) {
      throw new AppError('Conversation not found.', 404);
    }
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function removeConversation(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const conversationId = String(req.params.id || '').trim();
    if (!conversationId) {
      throw new AppError('Invalid conversation ID.', 400);
    }
    await deleteConversation(req.user!.id, conversationId);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const payload = sendMessageSchema.parse(req.body);
    const result = await processUserMessage({
      userId: req.user!.id,
      conversationId: payload.conversationId,
      message: payload.message,
      inputMode: payload.inputMode,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function confirmCommand(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const commandId = String(req.params.id || '').trim();
    if (!commandId) {
      throw new AppError('Invalid command ID.', 400);
    }
    const { approved } = confirmSchema.parse(req.body);
    const result = await confirmPendingCommand(req.user!.id, commandId, approved);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

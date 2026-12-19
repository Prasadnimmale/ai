import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import {
  confirmCommand,
  getConversations,
  getMessages,
  postConversation,
  removeConversation,
  sendMessage,
} from '../controllers/chatController';

const router = Router();

router.use(authMiddleware);
router.get('/conversations', getConversations);
router.post('/conversations', postConversation);
router.get('/conversations/:id/messages', getMessages);
router.delete('/conversations/:id', removeConversation);
router.post('/message', sendMessage);
router.post('/commands/:id/confirm', confirmCommand);

export default router;

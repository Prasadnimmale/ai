import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import {
  createApplication,
  createWebsite,
  getSettings,
  patchApplication,
  patchSettings,
  patchWebsite,
  removeApplication,
  removeWebsite,
  saveAiProvider,
  testAiProvider,
} from '../controllers/settingsController';

const router = Router();

router.use(authMiddleware);
router.get('/', getSettings);
router.patch('/', patchSettings);
router.post('/ai-provider', saveAiProvider);
router.post('/ai-provider/test', testAiProvider);

router.post('/websites', createWebsite);
router.patch('/websites/:id', patchWebsite);
router.delete('/websites/:id', removeWebsite);

router.post('/applications', createApplication);
router.patch('/applications/:id', patchApplication);
router.delete('/applications/:id', removeApplication);

export default router;

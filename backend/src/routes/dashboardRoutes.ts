import { Router } from 'express';
import { authMiddleware } from '../middleware/auth';
import { agentStatus, emergencyStop, logs, overview } from '../controllers/dashboardController';

const router = Router();

router.use(authMiddleware);
router.get('/overview', overview);
router.get('/logs', logs);
router.get('/agent-status', agentStatus);
router.post('/emergency-stop', emergencyStop);

export default router;

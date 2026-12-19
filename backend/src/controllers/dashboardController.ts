import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import { getAutomationLogs, getDashboardOverview } from '../services/dashboardService';
import { agentBridge } from '../automation/agentBridge';
import { recordAutomationLog } from '../services/logService';

export async function overview(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const data = await getDashboardOverview(req.user!.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function logs(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const level = typeof req.query.level === 'string' ? req.query.level : undefined;
    const limit = Number(req.query.limit || 50);
    const items = await getAutomationLogs(req.user!.id, level, limit);
    res.json({ logs: items });
  } catch (err) {
    next(err);
  }
}

export async function emergencyStop(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = agentBridge.emergencyStop();
    await recordAutomationLog({
      userId: req.user!.id,
      level: 'security',
      source: 'backend',
      message: `Emergency stop triggered by user: ${result.message}`,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function agentStatus(_req: AuthRequest, res: Response) {
  res.json({ agent: agentBridge.getStatus() });
}

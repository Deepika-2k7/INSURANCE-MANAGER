import { Router } from 'express';
import { listNotifications, markNotificationRead, sendTestPush, unreadNotificationCount } from '../controllers/notification.controller';
import { requireAdmin, requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', listNotifications);
router.get('/unread-count', unreadNotificationCount);
router.post('/test-push', requireAdmin, sendTestPush);
router.patch('/:id/read', markNotificationRead);
export default router;

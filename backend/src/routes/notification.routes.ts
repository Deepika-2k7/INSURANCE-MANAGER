import { Router } from 'express';
import { listNotifications, markNotificationRead, unreadNotificationCount } from '../controllers/notification.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', listNotifications);
router.get('/unread-count', unreadNotificationCount);
router.patch('/:id/read', markNotificationRead);
export default router;

import { Router } from 'express';
import { registerDeviceTokenHandler, removeDeviceTokenHandler } from '../controllers/deviceToken.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.post('/', registerDeviceTokenHandler);
router.delete('/:id', removeDeviceTokenHandler);
export default router;

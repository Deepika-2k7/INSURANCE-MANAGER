import { Router } from 'express';
import { archiveCustomer, createCustomer, getCustomer, listCustomers, restoreCustomer, updateCustomer } from '../controllers/customer.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', listCustomers);
router.get('/:id', getCustomer);
router.post('/', createCustomer);
router.patch('/:id', updateCustomer);
router.post('/:id/archive', archiveCustomer);
router.post('/:id/restore', restoreCustomer);
export default router;

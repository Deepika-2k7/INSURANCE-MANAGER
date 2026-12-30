import { Router } from 'express';
import { createPolicy, getPolicy, listPolicies, policyBilling, updatePolicy } from '../controllers/policy.controller';
import { createPayment, listPayments } from '../controllers/payment.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);
router.get('/', listPolicies);
router.get('/:id/billing', policyBilling);
router.get('/:id/payments', listPayments);
router.get('/:id', getPolicy);
router.post('/', createPolicy);
router.post('/:id/payments', createPayment);
router.patch('/:id', updatePolicy);
export default router;

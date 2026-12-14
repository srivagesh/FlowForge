import { Router } from 'express';
import { triggerWebhook } from '../controllers/webhookController.js';

const router = Router();

router.post('/:workflowId/:token', triggerWebhook);

export default router;

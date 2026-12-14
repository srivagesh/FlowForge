import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getExecution, listExecutions } from '../controllers/executionController.js';

const router = Router();

router.use(requireAuth);

router.get('/', listExecutions);
router.get('/:id', getExecution);

export default router;

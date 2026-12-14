import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createWorkflowSchema, updateWorkflowSchema } from '../validators/workflowSchemas.js';
import { triggerExecutionSchema } from '../validators/executionSchemas.js';
import {
  createWorkflow,
  deleteWorkflow,
  duplicateWorkflow,
  getWorkflow,
  listWorkflows,
  seedSampleWorkflowsForUser,
  toggleWorkflow,
  updateWorkflow,
} from '../controllers/workflowController.js';
import { executeWorkflowManually } from '../controllers/executionController.js';

const router = Router();

router.use(requireAuth);

router.get('/', listWorkflows);
router.post('/seed-samples', seedSampleWorkflowsForUser);
router.post('/', validate(createWorkflowSchema), createWorkflow);
router.get('/:id', getWorkflow);
router.put('/:id', validate(updateWorkflowSchema), updateWorkflow);
router.patch('/:id/toggle', toggleWorkflow);
router.post('/:id/duplicate', duplicateWorkflow);
router.post('/:id/execute', validate(triggerExecutionSchema), executeWorkflowManually);
router.delete('/:id', deleteWorkflow);

export default router;

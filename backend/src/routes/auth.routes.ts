import { Router } from 'express';
import type { AuthController } from '../controllers/auth.controller.js';
import { validateBody } from '../middlewares/validateRequest.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

export function createAuthRouter(authController: AuthController): Router {
  const router = Router();

  router.post('/register', validateBody(registerSchema), authController.register);
  router.post('/login', validateBody(loginSchema), authController.login);

  return router;
}

import cors from 'cors';
import express, { type Express, type Router } from 'express';
import helmet from 'helmet';
import { AuthController } from './controllers/auth.controller.js';
import { EventController } from './controllers/event.controller.js';
import { createAuthenticateMiddleware } from './middlewares/authenticate.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createEventRouter } from './routes/event.routes.js';
import type { AuthService } from './services/auth.service.js';
import type { EventService } from './services/event.service.js';
import type { ITokenService } from './services/token.service.js';

export interface AppDependencies {
  authService: AuthService;
  tokenService: ITokenService;
  eventService?: EventService;
  corsOrigin?: string;
  extraRouters?: readonly Router[];
}

export function createApp(dependencies: AppDependencies): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: dependencies.corsOrigin ?? true,
      credentials: true,
    }),
  );
  app.use(express.json());

  const authenticate = createAuthenticateMiddleware(dependencies.tokenService);

  const authController = new AuthController(dependencies.authService);
  app.use('/api/auth', createAuthRouter(authController));

  if (dependencies.eventService) {
    const eventController = new EventController(dependencies.eventService);
    app.use('/api/events', createEventRouter({ eventController, authenticate }));
  }

  if (dependencies.extraRouters) {
    for (const router of dependencies.extraRouters) {
      app.use(router);
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

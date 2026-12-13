import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import type { AuthService, LoginInput, RegisterInput } from '../services/auth.service.js';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.register(req.body as RegisterInput);
    res.status(HTTP_STATUS.CREATED).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.login(req.body as LoginInput);
    res.status(HTTP_STATUS.OK).json(result);
  };
}

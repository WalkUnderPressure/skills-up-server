import { Request as ExpressRequest } from 'express';
import { UserRoles } from './roles';

export interface AuthUser {
  id: string;
  roles: Array<UserRoles>;
}

export interface AuthRequest extends ExpressRequest {
  user?: AuthUser;
}

export type JwtPayload = {
  userId: string;
  roles: Array<UserRoles>;
  time: number;
};

import { Request as ExpressRequest } from 'express';
import { ObjectId } from 'mongodb';

import { UserRoles } from './roles';

type UserAuthData<ID = string> = {
  id: ID;
  roles: Array<UserRoles>;
}

export type AuthUser = UserAuthData<ObjectId>;

export type RequestAuthUser = UserAuthData<string>;

export interface AuthRequest extends ExpressRequest {
  user?: RequestAuthUser;
}

export type JwtPayload = {
  userId: string;
  roles: Array<UserRoles>;
  time: number;
};

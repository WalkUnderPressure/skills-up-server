import { Request as ExpressRequest } from 'express';

export interface AuthRequest extends ExpressRequest {
  userId?: string;
}

export type JwtPayload = {
    userId: string;
    time: number;
};
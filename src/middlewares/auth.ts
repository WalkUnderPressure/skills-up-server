import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

import { JwtPayload, AuthRequest } from '../types/auth';

// [Use as middleware] Check user authorization (now simple, update in future)
const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
  const jwtSecretKey = process.env.JWT_SECRET_KEY;

  if (!jwtSecretKey) {
    return res.status(500).send({ error: "JWT secret key is not defined!" });
  }

  try {
    const token = req.header('Authorization')?.replace('Bearer ', '') ?? '';

    if (!token) {
        return res.status(401).send({ error: "No token provided!" });
    }

    const verified = jwt.verify(token, jwtSecretKey) as JwtPayload;

    if (verified) {
      req.userId = verified.userId;

      return next();
    } else {
      return res.status(401).send({ error: "InvalidToken!" });
    }
  } catch (error: unknown) {
    return res.status(401).send({ error: (error as Error).message });
  }
};

export default authMiddleware;

import { Response, NextFunction } from 'express';

import { hasPermission, type ResourceName, type ActionName } from '../permissions';
import type { RequestAuthUser } from '../types/auth';
import createObjectId from '../lib/createObjectId';
import { AuthRequest } from '../types/auth';

export type EnforcePermissionOptions = {
  resource: ResourceName;
  action: ActionName<ResourceName>;
  loadData?: (req: AuthRequest) => Promise<any | null>;
};

/**
 * Express middleware that enforces RBAC+ABAC permission on a route.
 * Requires authMiddleware to run before it (sets req.user).
 */
export function enforcePermission(options: EnforcePermissionOptions) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = req.user;

    if (!user) {
      return res.status(401).send({ error: 'Unauthenticated' });
    }

    let data: any = null;
    if (options.loadData) {
      data = await options.loadData(req);
      if (!data) {
        return res.status(404).send({ error: 'Not found' });
      }
    }

    const permitted = hasPermission({
      user: { ...user, id: createObjectId(user.id) },
      resource: options.resource,
      action: options.action,
      data,
    });

    if (!permitted) {
      return res.status(403).send({ error: 'Forbidden' });
    }

    next();
  };
}

/**
 * Apply DB-level list filtering based on user role so that
 * list queries only return posts the user is allowed to view.
 * - GUEST: only published
 * - USER: published or own drafts
 * - ADMIN: all
 */
export function applyListFilter(user: RequestAuthUser | null, findQuery: Record<string, any>): void {
  const roles = user?.roles ?? [];
  const isAdmin = roles.includes('ADMIN');
  const isUser = roles.includes('USER');

  if (isAdmin) {
    return;
  }

  if (isUser) {
    findQuery.$or = [
      { published: true },
      { userId: user!.id },
    ];
    return;
  }

  // GUEST or unauthenticated
  findQuery.published = true;
}

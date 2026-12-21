import type { UserRoles } from '../types/auth/roles';
import type { Post } from '../types/entities/Post';
import type { AuthUser } from '../types/auth';

export type BaseAction = 'view' | 'create' | 'update' | 'delete';

export type PostAction = BaseAction;

export type PermissionRule<User, Resource> =
  | boolean
  | ((user: User | null, resource: Resource | null) => boolean);

export interface PostPermissions {
  view: PermissionRule<AuthUser, Post>;
  create: PermissionRule<AuthUser, Post | null>;
  update: PermissionRule<AuthUser, Post>;
  delete: PermissionRule<AuthUser, Post>;
}

interface PermissionsMap {
  posts: PostPermissions;
}

export type ResourceName = keyof PermissionsMap;
export type ActionName<R extends ResourceName> = keyof PermissionsMap[R];

type PostDataMap = {
  posts: Post;
};

const permissions: Record<UserRoles, PermissionsMap> = {
  GUEST: {
    posts: {
      view: (_user, post) => Boolean(post?.published),
      create: false,
      update: false,
      delete: false,
    },
  },
  USER: {
    posts: {
      view: (user, post) =>
        Boolean(
          post?.published ||
            (post?.userId && user?.id && post.userId.equals(user.id))
        ),
      create: (user) => Boolean(user?.roles.includes('USER')),
      update: (user, post) =>
        Boolean(user && post && post.userId.equals(user.id)),
      delete: (user, post) =>
        Boolean(user && post && post.userId.equals(user.id)),
    },
  },
  ADMIN: {
    posts: {
      view: () => true,
      create: () => true,
      update: () => true,
      delete: () => true,
    },
  },
};

function resolveUserRole(user: AuthUser | null): UserRoles {
  const roles = user?.roles ?? [];

  if (roles.includes('ADMIN')) {
    return 'ADMIN';
  }

  if (roles.includes('USER')) {
    return 'USER';
  }

  return 'GUEST';
}

/**
 * Check if a user is allowed to perform an action on a resource.
 * Pure function — no framework dependencies. Returns false for null/unauthenticated users.
 */
export function hasPermission<R extends ResourceName>(params: {
  user: AuthUser | null;
  resource: R;
  action: ActionName<R>;
  data?: PostDataMap[R];
}): boolean {
  const { user, resource, action, data } = params;
  const userRole = resolveUserRole(user);
  const roleRules = permissions[userRole][resource];
  const rule = roleRules[action] as PermissionRule<AuthUser, any> | boolean;

  if (typeof rule === 'boolean') {
    return rule;
  }

  return Boolean(rule(user, data ?? null));
}

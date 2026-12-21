"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasPermission = hasPermission;
const permissions = {
    GUEST: {
        posts: {
            view: (_user, post) => Boolean(post === null || post === void 0 ? void 0 : post.published),
            create: false,
            update: false,
            delete: false,
        },
    },
    USER: {
        posts: {
            view: (user, post) => Boolean((post === null || post === void 0 ? void 0 : post.published) ||
                ((post === null || post === void 0 ? void 0 : post.userId) && (user === null || user === void 0 ? void 0 : user.id) && post.userId.equals(user.id))),
            create: (user) => Boolean(user === null || user === void 0 ? void 0 : user.roles.includes('USER')),
            update: (user, post) => Boolean(user && post && post.userId.equals(user.id)),
            delete: (user, post) => Boolean(user && post && post.userId.equals(user.id)),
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
function resolveUserRole(user) {
    var _a;
    const roles = (_a = user === null || user === void 0 ? void 0 : user.roles) !== null && _a !== void 0 ? _a : [];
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
function hasPermission(params) {
    const { user, resource, action, data } = params;
    const userRole = resolveUserRole(user);
    const roleRules = permissions[userRole][resource];
    const rule = roleRules[action];
    if (typeof rule === 'boolean') {
        return rule;
    }
    return Boolean(rule(user, data !== null && data !== void 0 ? data : null));
}

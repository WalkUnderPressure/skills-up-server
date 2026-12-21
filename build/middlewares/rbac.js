"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforcePermission = enforcePermission;
exports.applyListFilter = applyListFilter;
const permissions_1 = require("../permissions");
const createObjectId_1 = __importDefault(require("../lib/createObjectId"));
/**
 * Express middleware that enforces RBAC+ABAC permission on a route.
 * Requires authMiddleware to run before it (sets req.user).
 */
function enforcePermission(options) {
    return (req, res, next) => __awaiter(this, void 0, void 0, function* () {
        const user = req.user;
        if (!user) {
            return res.status(401).send({ error: 'Unauthenticated' });
        }
        let data = null;
        if (options.loadData) {
            data = yield options.loadData(req);
            if (!data) {
                return res.status(404).send({ error: 'Not found' });
            }
        }
        const permitted = (0, permissions_1.hasPermission)({
            user: Object.assign(Object.assign({}, user), { id: (0, createObjectId_1.default)(user.id) }),
            resource: options.resource,
            action: options.action,
            data,
        });
        if (!permitted) {
            return res.status(403).send({ error: 'Forbidden' });
        }
        next();
    });
}
/**
 * Apply DB-level list filtering based on user role so that
 * list queries only return posts the user is allowed to view.
 * - GUEST: only published
 * - USER: published or own drafts
 * - ADMIN: all
 */
function applyListFilter(user, findQuery) {
    var _a;
    const roles = (_a = user === null || user === void 0 ? void 0 : user.roles) !== null && _a !== void 0 ? _a : [];
    const isAdmin = roles.includes('ADMIN');
    const isUser = roles.includes('USER');
    if (isAdmin) {
        return;
    }
    if (isUser) {
        findQuery.$or = [
            { published: true },
            { userId: user.id },
        ];
        return;
    }
    // GUEST or unauthenticated
    findQuery.published = true;
}

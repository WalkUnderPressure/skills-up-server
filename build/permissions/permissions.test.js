"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const createObjectId_1 = __importDefault(require("../lib/createObjectId"));
const _1 = require(".");
const makeUser = (roles) => ({ id: (0, createObjectId_1.default)(), roles });
const makePost = (overrides = {}) => {
    const userId = (0, createObjectId_1.default)();
    return Object.assign({ _id: userId, title: 'test', subtitle: 'test', img: 'test.jpg', views: 0, createdAt: Date.now(), tags: [], blocks: [], userId: userId, published: true }, overrides);
};
const guest = makeUser(['GUEST']);
const user = makeUser(['USER']);
const admin = makeUser(['ADMIN']);
const otherUser = makeUser(['USER']);
describe('hasPermission', () => {
    describe('GUEST', () => {
        it('view published post is allowed', () => {
            expect((0, _1.hasPermission)({ user: guest, resource: 'posts', action: 'view', data: makePost({ published: true }) })).toBe(true);
        });
        it('view unpublished post is denied', () => {
            expect((0, _1.hasPermission)({ user: guest, resource: 'posts', action: 'view', data: makePost({ published: false }) })).toBe(false);
        });
        it('create is denied', () => {
            expect((0, _1.hasPermission)({ user: guest, resource: 'posts', action: 'create' })).toBe(false);
        });
        it('update own post is denied', () => {
            expect((0, _1.hasPermission)({ user: guest, resource: 'posts', action: 'update', data: makePost({ userId: guest.id }) })).toBe(false);
        });
        it('delete is denied', () => {
            expect((0, _1.hasPermission)({ user: guest, resource: 'posts', action: 'delete', data: makePost() })).toBe(false);
        });
    });
    describe('USER', () => {
        it('view published post is allowed', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'view', data: makePost({ published: true }) })).toBe(true);
        });
        it('view own unpublished draft is allowed', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'view', data: makePost({ published: false, userId: user.id }) })).toBe(true);
        });
        it('view other user unpublished draft is denied', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'view', data: makePost({ published: false, userId: otherUser.id }) })).toBe(false);
        });
        it('create is allowed', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'create' })).toBe(true);
        });
        it('update own post is allowed', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'update', data: makePost({ userId: user.id }) })).toBe(true);
        });
        it('update other user post is denied', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'update', data: makePost({ userId: otherUser.id }) })).toBe(false);
        });
        it('delete own post is allowed', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'delete', data: makePost({ userId: user.id }) })).toBe(true);
        });
        it('delete other user post is denied', () => {
            expect((0, _1.hasPermission)({ user, resource: 'posts', action: 'delete', data: makePost({ userId: otherUser.id }) })).toBe(false);
        });
    });
    describe('ADMIN', () => {
        it('view any post is allowed', () => {
            expect((0, _1.hasPermission)({ user: admin, resource: 'posts', action: 'view', data: makePost({ published: false, userId: otherUser.id }) })).toBe(true);
        });
        it('create is allowed', () => {
            expect((0, _1.hasPermission)({ user: admin, resource: 'posts', action: 'create' })).toBe(true);
        });
        it('update any post is allowed', () => {
            expect((0, _1.hasPermission)({ user: admin, resource: 'posts', action: 'update', data: makePost({ userId: otherUser.id }) })).toBe(true);
        });
        it('delete any post is allowed', () => {
            expect((0, _1.hasPermission)({ user: admin, resource: 'posts', action: 'delete', data: makePost({ userId: otherUser.id }) })).toBe(true);
        });
    });
    describe('unauthenticated (resolves to GUEST)', () => {
        it('view published post is allowed', () => {
            expect((0, _1.hasPermission)({ user: null, resource: 'posts', action: 'view', data: makePost({ published: true }) })).toBe(true);
        });
        it('view unpublished post is denied', () => {
            expect((0, _1.hasPermission)({ user: null, resource: 'posts', action: 'view', data: makePost({ published: false }) })).toBe(false);
        });
        it('create is denied', () => {
            expect((0, _1.hasPermission)({ user: null, resource: 'posts', action: 'create' })).toBe(false);
        });
        it('update is denied', () => {
            expect((0, _1.hasPermission)({ user: null, resource: 'posts', action: 'update', data: makePost() })).toBe(false);
        });
        it('delete is denied', () => {
            expect((0, _1.hasPermission)({ user: null, resource: 'posts', action: 'delete', data: makePost() })).toBe(false);
        });
    });
});

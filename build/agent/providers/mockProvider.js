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
var __await = (this && this.__await) || function (v) { return this instanceof __await ? (this.v = v, this) : new __await(v); }
var __asyncGenerator = (this && this.__asyncGenerator) || function (thisArg, _arguments, generator) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var g = generator.apply(thisArg, _arguments || []), i, q = [];
    return i = {}, verb("next"), verb("throw"), verb("return", awaitReturn), i[Symbol.asyncIterator] = function () { return this; }, i;
    function awaitReturn(f) { return function (v) { return Promise.resolve(v).then(f, reject); }; }
    function verb(n, f) { if (g[n]) { i[n] = function (v) { return new Promise(function (a, b) { q.push([n, v, a, b]) > 1 || resume(n, v); }); }; if (f) i[n] = f(i[n]); } }
    function resume(n, v) { try { step(g[n](v)); } catch (e) { settle(q[0][3], e); } }
    function step(r) { r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r); }
    function fulfill(value) { resume("next", value); }
    function reject(value) { resume("throw", value); }
    function settle(f, v) { if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MockProvider = void 0;
const zod_1 = require("zod");
const title_1 = require("../title");
class MockProvider {
    constructor(scenario = 'success') {
        this.scenario = scenario;
    }
    nextStep(messages, _tools, signal) {
        return __asyncGenerator(this, arguments, function* nextStep_1() {
            const postId = this.findPostId(messages);
            const toolNames = messages
                .filter((message) => message.role === 'tool')
                .map((message) => message.name)
                .filter((name) => Boolean(name));
            if (this.scenario === 'error' && toolNames.length === 1) {
                throw new Error('Mock provider error');
            }
            if (!toolNames.includes('getPost')) {
                yield __await(this.wait(signal));
                yield yield __await({
                    type: 'tool_call',
                    id: 'get-post',
                    name: 'getPost',
                    args: { postId },
                });
                return yield __await(void 0);
            }
            if (!toolNames.includes('searchPosts')) {
                yield __await(this.wait(signal));
                yield yield __await({
                    type: 'tool_call',
                    id: 'search-posts',
                    name: 'searchPosts',
                    args: { query: this.findPostTitle(messages), limit: 5 },
                });
                return yield __await(void 0);
            }
            if (!toolNames.includes('proposeEdit')) {
                yield __await(this.wait(signal));
                const post = this.findPost(messages);
                const title = this.buildTitle(post === null || post === void 0 ? void 0 : post.title);
                const tags = this.buildTags(post, this.findSimilarPosts(messages));
                yield yield __await({
                    type: 'tool_call',
                    id: 'propose-edit',
                    name: 'proposeEdit',
                    args: { postId, title, tags },
                });
                return yield __await(void 0);
            }
            yield __await(this.wait(signal));
            yield yield __await({ type: 'text', delta: 'I prepared an improved title and tags for approval.' });
        });
    }
    wait(signal) {
        return __awaiter(this, void 0, void 0, function* () {
            const delay = process.env.NODE_ENV === 'test'
                ? 0
                : this.scenario === 'slow'
                    ? 750
                    : 30;
            if (delay === 0) {
                if (signal.aborted)
                    throw new DOMException('Aborted', 'AbortError');
                return;
            }
            yield new Promise((resolve, reject) => {
                if (signal.aborted) {
                    reject(new DOMException('Aborted', 'AbortError'));
                    return;
                }
                const onAbort = () => {
                    clearTimeout(timer);
                    signal.removeEventListener('abort', onAbort);
                    reject(new DOMException('Aborted', 'AbortError'));
                };
                const timer = setTimeout(() => {
                    signal.removeEventListener('abort', onAbort);
                    resolve();
                }, delay);
                signal.addEventListener('abort', onAbort, { once: true });
            });
        });
    }
    findPostId(messages) {
        for (const message of messages) {
            const match = message.content.match(/\bpostId=([a-zA-Z0-9]+)/);
            if (match)
                return match[1];
        }
        return '';
    }
    findPostTitle(messages) {
        var _a;
        const post = this.findPost(messages);
        return (_a = post === null || post === void 0 ? void 0 : post.title) !== null && _a !== void 0 ? _a : '';
    }
    findSimilarPosts(messages) {
        const toolMessage = messages.find((message) => message.role === 'tool' && message.name === 'searchPosts');
        if (!toolMessage)
            return [];
        return zod_1.z.array(zod_1.z.object({
            title: zod_1.z.string().optional(),
            tags: zod_1.z.array(zod_1.z.string()).optional(),
        })).parse(JSON.parse(toolMessage.content));
    }
    findPost(messages) {
        const toolMessage = messages.find((message) => message.role === 'tool' && message.name === 'getPost');
        if (!toolMessage)
            return null;
        return zod_1.z.object({
            title: zod_1.z.string().optional(),
            tags: zod_1.z.array(zod_1.z.string()).optional(),
            content: zod_1.z.string().optional(),
        }).parse(JSON.parse(toolMessage.content));
    }
    buildTitle(title) {
        return (0, title_1.ensureImprovedTitlePrefix)(title !== null && title !== void 0 ? title : '');
    }
    buildTags(post, similarPosts) {
        var _a, _b, _c, _d, _e;
        const textTags = [
            ...(_b = ((_a = post === null || post === void 0 ? void 0 : post.title) !== null && _a !== void 0 ? _a : '').match(/[A-Za-z][A-Za-z0-9-]{2,}/g)) !== null && _b !== void 0 ? _b : [],
            ...(_d = ((_c = post === null || post === void 0 ? void 0 : post.content) !== null && _c !== void 0 ? _c : '').match(/[A-Za-z][A-Za-z0-9-]{3,}/g)) !== null && _d !== void 0 ? _d : [],
        ];
        const candidates = [
            ...((_e = post === null || post === void 0 ? void 0 : post.tags) !== null && _e !== void 0 ? _e : []),
            ...textTags.slice(0, 2),
            ...similarPosts.flatMap((similar) => { var _a; return (_a = similar.tags) !== null && _a !== void 0 ? _a : []; }),
            ...textTags.slice(2),
            'improved',
        ];
        const unique = [];
        for (const candidate of candidates) {
            const tag = candidate.trim().slice(0, 30);
            if (tag && !unique.some((value) => value.toLowerCase() === tag.toLowerCase())) {
                unique.push(tag);
            }
            if (unique.length === 5)
                break;
        }
        return unique;
    }
}
exports.MockProvider = MockProvider;

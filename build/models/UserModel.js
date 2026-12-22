"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserModel = exports.UserSchema = void 0;
const mongoose_1 = require("mongoose");
const createModel_1 = __importDefault(require("./lib/createModel"));
const themes_1 = require("../constants/themes");
const UserSchema = new mongoose_1.Schema({
    username: { type: String },
    password: { type: String, select: false },
    roles: { type: [String] },
    createdAt: { type: Number, default: Date.now },
    features: {
        notifications: { type: Boolean, default: true },
        post_rating: { type: Boolean, default: true },
        redesign: { type: Boolean, default: false },
    },
    settings: {
        theme: { type: String, default: themes_1.ThemesMap.Light },
        lang: { type: String, default: 'en' },
    },
    jsonSettings: { type: mongoose_1.Schema.Types.Mixed, default: {} },
});
exports.UserSchema = UserSchema;
UserSchema.index({ username: 1, _id: 1 }, { name: 'username_1__id_1' });
UserSchema.index({ roles: 1, _id: 1 }, { name: 'roles_1__id_1' });
UserSchema.index({ createdAt: 1, _id: 1 }, { name: 'createdAt_1__id_1' });
UserSchema.index({ roles: 1, createdAt: 1, _id: 1 }, { name: 'roles_1_createdAt_1__id_1' });
// const UserModel = model('users', UserSchema);
const UserModel = (0, createModel_1.default)('users', UserSchema);
exports.UserModel = UserModel;

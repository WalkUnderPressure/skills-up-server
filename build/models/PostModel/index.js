"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PostModel = exports.PostSchema = void 0;
const mongoose_1 = require("mongoose");
const createModel_1 = __importDefault(require("../lib/createModel"));
const PostSchema = new mongoose_1.Schema({
    title: { type: String },
    subtitle: { type: String },
    img: { type: String },
    views: { type: Number },
    createdAt: { type: Number },
    tags: { type: [String], default: [] },
    blocks: { type: (Array) },
    userId: { type: mongoose_1.Schema.ObjectId },
    published: { type: Boolean, default: true },
}, { timestamps: { createdAt: false, updatedAt: true } });
exports.PostSchema = PostSchema;
// Define virtual for population
PostSchema.virtual('profile', {
    ref: 'profiles',
    localField: 'userId',
    foreignField: 'userId',
    justOne: true,
});
PostSchema.set('toObject', { virtuals: true });
PostSchema.set('toJSON', { virtuals: true });
PostSchema.index({ title: 1, _id: 1 }, { name: 'title_1__id_1' });
PostSchema.index({ subtitle: 1 }, { name: 'subtitle_1' });
PostSchema.index({ createdAt: 1, _id: 1 }, { name: 'createdAt_1__id_1' });
PostSchema.index({ published: 1, _id: 1 }, { name: 'published_1__id_1' });
PostSchema.index({ published: 1, createdAt: 1, _id: 1 }, { name: 'published_1_createdAt_1__id_1' });
PostSchema.index({ userId: 1, _id: 1 }, { name: 'userId_1__id_1' });
PostSchema.index({ userId: 1, createdAt: 1, _id: 1 }, { name: 'userId_1_createdAt_1__id_1' });
PostSchema.index({ views: 1, _id: 1 }, { name: 'views_1__id_1' });
// const PostModel = model('posts', PostSchema);
const PostModel = (0, createModel_1.default)('posts', PostSchema);
exports.PostModel = PostModel;

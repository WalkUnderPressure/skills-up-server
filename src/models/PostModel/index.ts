import { Schema, model } from 'mongoose';

import { Post } from '../../types/entities/Post';
import createModel from '../lib/createModel';
import PostBlock from './PostBlock';

type PostType = {
    title: string;
    subtitle: string;
    img: string;
    views: number;
    createdAt: number;
    tags: Array<string>;
    blocks: Array<PostBlock>;
    userId: string;
    published: boolean;
    updatedAt?: Date;
}

const PostSchema = new Schema({
    title: { type: String },
    subtitle: { type: String },
    img: { type: String },
    views: { type: Number },
    createdAt: { type: Number },
    tags: { type: [String], default: [] },
    blocks: { type: Array<PostBlock> },
    userId: { type: Schema.ObjectId },
    published: { type: Boolean, default: true },
}, { timestamps: { createdAt: false, updatedAt: true } });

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
PostSchema.index(
    { published: 1, createdAt: 1, _id: 1 },
    { name: 'published_1_createdAt_1__id_1' },
);
PostSchema.index({ userId: 1, _id: 1 }, { name: 'userId_1__id_1' });
PostSchema.index(
    { userId: 1, createdAt: 1, _id: 1 },
    { name: 'userId_1_createdAt_1__id_1' },
);
PostSchema.index({ views: 1, _id: 1 }, { name: 'views_1__id_1' });

// const PostModel = model('posts', PostSchema);
const PostModel = createModel<Post>('posts', PostSchema);

export { PostSchema, PostModel, PostType };

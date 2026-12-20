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
}

const PostSchema = new Schema({
    title: { type: String },
    subtitle: { type: String },
    img: { type: String },
    views: { type: Number },
    createdAt: { type: Number },
    tags: { type: Array<String> },
    blocks: { type: Array<PostBlock> },
    userId: { type: Schema.ObjectId },
    published: { type: Boolean, default: true },
});

// Define virtual for population
PostSchema.virtual('profile', {
    ref: 'profiles',
    localField: 'userId',
    foreignField: 'userId',
    justOne: true,
});
PostSchema.set('toObject', { virtuals: true });
PostSchema.set('toJSON', { virtuals: true });

// const PostModel = model('posts', PostSchema);
const PostModel = createModel<Post>('posts', PostSchema);

export { PostSchema, PostModel, PostType };

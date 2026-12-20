import PostBlock from '../../../models/PostModel/PostBlock';
import { ObjectId } from 'mongoose';

export type Post = {
    _id: ObjectId;
    title: string;
    subtitle: string;
    img: string;
    views: number;
    createdAt: number;
    tags: Array<string>,
    blocks: Array<PostBlock>,
    userId: ObjectId,
    published: boolean,
}

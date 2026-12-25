import { ObjectId } from 'mongodb';

import PostBlock from '../../../models/PostModel/PostBlock';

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
    updatedAt?: Date,
}

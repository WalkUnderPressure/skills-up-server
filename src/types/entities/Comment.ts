import { ObjectId } from 'mongoose';

export type Comment = {
    _id: ObjectId;
    text: string;
    postId: ObjectId;
    userId: ObjectId;
}

import { ObjectId } from "mongodb";

export type Comment = {
    _id: ObjectId;
    text: string;
    postId: ObjectId;
    userId: ObjectId;
}

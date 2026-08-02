import { ObjectId } from 'mongoose';

export type User = {
    _id: ObjectId;
    username: string,
    password: string,
    roles: Array<string>;
}

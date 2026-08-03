import { ObjectId } from 'mongoose';
import { Features } from './Features';

export type User = {
    _id: ObjectId;
    username: string,
    password: string,
    roles: Array<string>;
    features: Features;
}

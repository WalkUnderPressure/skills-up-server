import { ObjectId } from 'mongoose';

export type Profile = {
    _id: ObjectId;
    userId: ObjectId;
    username: string;
    firstName: string;
    lastName: string;
    age: number;
    currency: string;
    country: string;
    city: string;
    avatar: string;
}

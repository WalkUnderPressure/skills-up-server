import { Schema, model } from 'mongoose';

import createModel from './lib/createModel';
import { Profile } from '../types/entities/Profile';

const ProfileSchema = new Schema<Profile>({
    userId: { type: Schema.ObjectId },
    username: { type: String },
    firstName: { type: String },
    lastName: { type: String },
    age: { type: Number },
    currency: { type: String },
    country: { type: String },
    city: { type: String },
    avatar: { type: String },
});

// const ProfileModel = model('profiles', ProfileSchema);
const ProfileModel = createModel<Profile>('profiles', ProfileSchema);

export { ProfileSchema, ProfileModel };

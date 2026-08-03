import { Schema, model } from 'mongoose';

import createModel from './lib/createModel';
import { User } from '../types/entities/User';

const UserSchema = new Schema<User>({
    username: { type: String },
    password: { type: String },
    roles: { type: [String] },
    features: {
        type: Object,
    }
});

// const UserModel = model('users', UserSchema);
const UserModel = createModel<User>('users', UserSchema);

export { UserSchema, UserModel };

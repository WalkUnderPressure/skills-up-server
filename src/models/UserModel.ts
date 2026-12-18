import { Schema, model } from 'mongoose';

import createModel from './lib/createModel';
import { User } from '../types/entities/User';
import { ThemesMap } from '../constants/themes';

const UserSchema = new Schema<User>({
    username: { type: String },
    password: { type: String, select: false },
    roles: { type: [String] },
    features: {
        notifications: { type: Boolean, default: true },
        post_rating: { type: Boolean, default: true },
        redesign: { type: Boolean, default: false },
    },
    settings: {
        theme: { type: String, default: ThemesMap.Light },
        lang: { type: String, default: 'en' },
    },
    jsonSettings: { type: Schema.Types.Mixed, default: {} },
});

// const UserModel = model('users', UserSchema);
const UserModel = createModel<User>('users', UserSchema);

export { UserSchema, UserModel };

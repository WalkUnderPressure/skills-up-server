import { Schema, model } from 'mongoose';

import createModel from './lib/createModel';
import { User } from '../types/entities/User';
import { ThemesMap } from '../constants/themes';

const UserSchema = new Schema<User>({
    username: { type: String },
    password: { type: String, select: false },
    roles: { type: [String] },
    createdAt: { type: Number, default: Date.now },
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

UserSchema.index({ username: 1, _id: 1 }, { name: 'username_1__id_1' });
UserSchema.index({ roles: 1, _id: 1 }, { name: 'roles_1__id_1' });
UserSchema.index({ createdAt: 1, _id: 1 }, { name: 'createdAt_1__id_1' });
UserSchema.index(
    { roles: 1, createdAt: 1, _id: 1 },
    { name: 'roles_1_createdAt_1__id_1' },
);

// const UserModel = model('users', UserSchema);
const UserModel = createModel<User>('users', UserSchema);

export { UserSchema, UserModel };

import { ObjectId } from 'mongoose';
import { FeatureFlags } from './FeatureFlags';
import { Preferences } from './Preferences';

export type User = {
    _id: ObjectId;
    username: string,
    password: string,
    roles: Array<string>;
    features: FeatureFlags;
    preferences: Preferences;
}

import { ObjectId } from 'mongoose';
import { FeatureFlags } from './FeatureFlags';
import { UserSettings } from './UserSettings';
import { JsonSettings } from './JsonSettings';

export type User = {
    _id: ObjectId;
    username: string,
    password: string,
    roles: Array<string>;
    features: FeatureFlags;
    settings: UserSettings;
    jsonSettings: JsonSettings;
}

import { ObjectId } from 'mongoose';
import { FeatureFlags } from './FeatureFlags';
import { UserSettings } from './UserSettings';
import { JsonSettings } from './JsonSettings';
import { UserRoles } from '../auth/roles';

export type User = {
    _id: ObjectId;
    username: string,
    password: string,
    roles: Array<UserRoles>;
    features: FeatureFlags;
    settings: UserSettings;
    jsonSettings: JsonSettings;
}

import mongoose, { Model } from "mongoose";

const createModel = <T>(schemaName: string, schema: any) => {
    const modelItem = mongoose.models[schemaName] || mongoose.model<T>(schemaName, schema);

    return modelItem as unknown as Model<T>;
}

export default createModel;

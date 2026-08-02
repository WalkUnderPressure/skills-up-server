import { Schema, model } from 'mongoose';

import createModel from './lib/createModel';
import type { Comment } from '../types/entities/Comment'

const CommentSchema = new Schema<Comment>({
  text: { type: String },
  postId: { type: Schema.ObjectId },
  userId: { type: Schema.ObjectId },

  // Use one of methods this or virtual
  // "profile": { type: Schema.Types.ObjectId, ref: 'profiles' },
  // then you should store profileId in "profile" field
});

// Define virtual for population
CommentSchema.virtual('profile', {
  ref: 'profiles',
  localField: 'userId',
  foreignField: 'userId',
  justOne: true,
});
CommentSchema.set('toObject', { virtuals: true });
CommentSchema.set('toJSON', { virtuals: true });

// const CommentModel = model('comments', CommentSchema);
const CommentModel = createModel<Comment>('comments', CommentSchema);

export { CommentModel };

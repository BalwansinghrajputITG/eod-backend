const mongoose = require('mongoose');

const reactionSchema = new mongoose.Schema(
  {
    eodReport: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EODReport',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['ok', 'not-ok', 'good', 'excellent', 'pending', 'needs-improvement'],
      required: [true, 'Reaction type is required'],
    },
  },
  {
    timestamps: true,
  }
);

// One reaction per user per report
reactionSchema.index({ eodReport: 1, user: 1 }, { unique: true });

module.exports = mongoose.model('Reaction', reactionSchema);

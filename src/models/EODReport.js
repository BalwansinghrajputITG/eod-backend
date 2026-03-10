const mongoose = require('mongoose');

const eodReportSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: Date,
      required: [true, 'Report date is required'],
    },
    tasksCompleted: {
      type: String,
      required: [true, 'Tasks completed is required'],
      trim: true,
    },
    tasksInProgress: {
      type: String,
      trim: true,
      default: '',
    },
    blockers: {
      type: String,
      trim: true,
      default: '',
    },
    tomorrowPlan: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    attachments: [
      {
        filename: String,
        originalName: String,
        mimetype: String,
        size: Number,
        path: String,
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    status: {
      type: String,
      enum: ['draft', 'submitted'],
      default: 'submitted',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual for reactions
eodReportSchema.virtual('reactions', {
  ref: 'Reaction',
  localField: '_id',
  foreignField: 'eodReport',
});

// Virtual for comments
eodReportSchema.virtual('comments', {
  ref: 'Comment',
  localField: '_id',
  foreignField: 'eodReport',
});

// Ensure one report per user per date
eodReportSchema.index({ user: 1, date: 1 }, { unique: true });

// Text index for search
eodReportSchema.index({
  tasksCompleted: 'text',
  tasksInProgress: 'text',
  blockers: 'text',
  tomorrowPlan: 'text',
  notes: 'text',
});

module.exports = mongoose.model('EODReport', eodReportSchema);

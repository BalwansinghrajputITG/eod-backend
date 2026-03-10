const Comment = require('../models/Comment');
const EODReport = require('../models/EODReport');

// @desc    Add comment to EOD report
// @route   POST /api/comments/:eodId
exports.addComment = async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Comment text is required' });
    }

    const eodReport = await EODReport.findById(req.params.eodId);
    if (!eodReport) {
      return res.status(404).json({ success: false, message: 'EOD report not found' });
    }

    const comment = await Comment.create({
      eodReport: req.params.eodId,
      user: req.user.id,
      text,
    });

    const populatedComment = await Comment.findById(comment._id).populate('user', 'name avatar');

    res.status(201).json({ success: true, data: populatedComment });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Get comments for EOD report
// @route   GET /api/comments/:eodId
exports.getComments = async (req, res) => {
  try {
    const comments = await Comment.find({ eodReport: req.params.eodId })
      .populate('user', 'name avatar')
      .sort({ createdAt: 1 });

    res.status(200).json({ success: true, data: comments });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Delete comment
// @route   DELETE /api/comments/:id
exports.deleteComment = async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.id);

    if (!comment) {
      return res.status(404).json({ success: false, message: 'Comment not found' });
    }

    // Only comment owner or manager can delete
    if (comment.user.toString() !== req.user.id && req.user.role !== 'manager') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    await comment.deleteOne();

    res.status(200).json({ success: true, message: 'Comment deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

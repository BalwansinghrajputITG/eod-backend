const Reaction = require('../models/Reaction');
const EODReport = require('../models/EODReport');

// @desc    Add or update reaction
// @route   POST /api/reactions/:eodId
exports.addReaction = async (req, res) => {
  try {
    const { type } = req.body;

    if (!type) {
      return res.status(400).json({ success: false, message: 'Reaction type is required' });
    }

    const validTypes = ['ok', 'not-ok', 'good', 'excellent', 'pending', 'needs-improvement'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid reaction type' });
    }

    const eodReport = await EODReport.findById(req.params.eodId);

    if (!eodReport) {
      return res.status(404).json({ success: false, message: 'EOD report not found' });
    }

    // Upsert: update if exists, create if not
    const reaction = await Reaction.findOneAndUpdate(
      { eodReport: req.params.eodId, user: req.user.id },
      { type },
      { new: true, upsert: true, runValidators: true }
    ).populate('user', 'name');

    // Get all reactions for this report
    const reactions = await Reaction.find({ eodReport: req.params.eodId }).populate('user', 'name');

    res.status(200).json({ success: true, data: reactions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Remove reaction
// @route   DELETE /api/reactions/:eodId
exports.removeReaction = async (req, res) => {
  try {
    await Reaction.findOneAndDelete({
      eodReport: req.params.eodId,
      user: req.user.id,
    });

    const reactions = await Reaction.find({ eodReport: req.params.eodId }).populate('user', 'name');

    res.status(200).json({ success: true, data: reactions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get reactions for a report
// @route   GET /api/reactions/:eodId
exports.getReactions = async (req, res) => {
  try {
    const reactions = await Reaction.find({ eodReport: req.params.eodId }).populate('user', 'name');

    // Group by type
    const grouped = {};
    reactions.forEach((r) => {
      if (!grouped[r.type]) {
        grouped[r.type] = [];
      }
      grouped[r.type].push({ user: r.user, id: r._id });
    });

    res.status(200).json({ success: true, data: reactions, grouped });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

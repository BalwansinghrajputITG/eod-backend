const express = require('express');
const router = express.Router();
const Message = require('../models/Message');
const { protect } = require('../middleware/auth');

// GET /api/chat/history — last 50 messages
router.get('/history', protect, async (req, res) => {
  try {
    const messages = await Message.find()
      .populate('user', 'name role')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: messages.reverse() });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;

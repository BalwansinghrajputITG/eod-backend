const EODReport = require('../models/EODReport');
const User = require('../models/User');
const Reaction = require('../models/Reaction');
const Comment = require('../models/Comment');
const { sendEODSubmittedEmail } = require('../utils/email');
const { sendSlackNotification } = require('../utils/slack');
const fs = require('fs');
const path = require('path');

// Parse "YYYY-MM-DD" as UTC noon to avoid timezone shift in any timezone.
// UTC noon ensures ±12h timezone offsets never change the calendar day.
const parseLocalDate = (dateStr) => {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
};

// @desc    Create EOD report
// @route   POST /api/eod
exports.createEOD = async (req, res) => {
  try {
    const { date, tasksCompleted, tasksInProgress, blockers, tomorrowPlan, notes, status } = req.body;

    // Parse as local date to avoid timezone shift
    const reportDate = parseLocalDate(date);

    // Prevent future date submissions
    const today = new Date();
    const todayUTCNoon = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0));
    if (reportDate > todayUTCNoon) {
      return res.status(400).json({
        success: false,
        message: 'Cannot submit EOD report for a future date',
      });
    }

    // Check if report already exists for this date
    const existing = await EODReport.findOne({ user: req.user.id, date: reportDate });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'EOD report already exists for this date. Please edit the existing report.',
      });
    }

    // Handle file attachments
    const attachments = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        attachments.push({
          filename: file.filename,
          originalName: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          path: `/uploads/${file.filename}`,
        });
      }
    }

    const report = await EODReport.create({
      user: req.user.id,
      date: reportDate,
      tasksCompleted,
      tasksInProgress,
      blockers,
      tomorrowPlan,
      notes,
      status: status || 'submitted',
      attachments,
    });

    const populatedReport = await EODReport.findById(report._id)
      .populate('user', 'name email department')
      .populate({ path: 'reactions', populate: { path: 'user', select: 'name' } })
      .populate({ path: 'comments', populate: { path: 'user', select: 'name' } });

    // Send notifications in background (don't block response)
    if (status !== 'draft') {
      const managers = await User.find({ role: 'manager', isActive: true }).select('email');
      const managerEmails = managers.map((m) => m.email);
      sendEODSubmittedEmail(req.user, report, managerEmails).catch((err) => console.error('Email notification failed:', err.message));
      sendSlackNotification(req.user, report).catch((err) => console.error('Slack notification failed:', err.message));
    }

    // Emit real-time event to all connected clients
    const io = req.app.get('io');
    if (io) {
      io.emit('eod:new', populatedReport);
    }

    res.status(201).json({ success: true, data: populatedReport });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'EOD report already exists for this date',
      });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Get all EOD reports (with filters)
// @route   GET /api/eod
exports.getEODs = async (req, res) => {
  try {
    const { date, startDate, endDate, userId, search, page = 1, limit = 20 } = req.query;

    const query = {};

    // Members see only their own reports, managers see all
    if (req.user.role !== 'manager') {
      query.user = req.user.id;
    } else if (userId) {
      query.user = userId;
    }

    // Date filters - use UTC date range to match stored UTC noon dates
    if (date) {
      const [y, m, d] = String(date).split('-').map(Number);
      const dayStart = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
      const dayEnd = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
      query.date = { $gte: dayStart, $lte: dayEnd };
    } else if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const [y, m, d] = String(startDate).split('-').map(Number);
        query.date.$gte = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
      }
      if (endDate) {
        const [y, m, d] = String(endDate).split('-').map(Number);
        query.date.$lte = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
      }
    }

    // Text search — also search by user name
    if (search) {
      const matchingUsers = await User.find({
        name: { $regex: search, $options: 'i' },
      }).select('_id');
      const matchingUserIds = matchingUsers.map((u) => u._id);

      if (matchingUserIds.length > 0) {
        query.$or = [
          { $text: { $search: search } },
          { user: { $in: matchingUserIds } },
        ];
      } else {
        query.$text = { $search: search };
      }
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [reports, total] = await Promise.all([
      EODReport.find(query)
        .populate('user', 'name email department avatar')
        .populate({ path: 'reactions', populate: { path: 'user', select: 'name' } })
        .populate({ path: 'comments', populate: { path: 'user', select: 'name avatar' } })
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      EODReport.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      data: reports,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Get single EOD report
// @route   GET /api/eod/:id
exports.getEOD = async (req, res) => {
  try {
    const report = await EODReport.findById(req.params.id)
      .populate('user', 'name email department avatar')
      .populate({ path: 'reactions', populate: { path: 'user', select: 'name' } })
      .populate({ path: 'comments', populate: { path: 'user', select: 'name avatar' } });

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    // Members can only view their own reports
    if (req.user.role !== 'manager' && report.user._id.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Update EOD report
// @route   PUT /api/eod/:id
exports.updateEOD = async (req, res) => {
  try {
    let report = await EODReport.findById(req.params.id);

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    // Only owner can update
    if (report.user.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this report' });
    }

    const { tasksCompleted, tasksInProgress, blockers, tomorrowPlan, notes, status } = req.body;

    // Handle new file attachments
    if (req.files && req.files.length > 0) {
      const newAttachments = req.files.map((file) => ({
        filename: file.filename,
        originalName: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        path: `/uploads/${file.filename}`,
      }));
      report.attachments.push(...newAttachments);
    }

    if (tasksCompleted !== undefined) report.tasksCompleted = tasksCompleted;
    if (tasksInProgress !== undefined) report.tasksInProgress = tasksInProgress;
    if (blockers !== undefined) report.blockers = blockers;
    if (tomorrowPlan !== undefined) report.tomorrowPlan = tomorrowPlan;
    if (notes !== undefined) report.notes = notes;
    if (status !== undefined) report.status = status;

    await report.save();

    const updatedReport = await EODReport.findById(report._id)
      .populate('user', 'name email department avatar')
      .populate({ path: 'reactions', populate: { path: 'user', select: 'name' } })
      .populate({ path: 'comments', populate: { path: 'user', select: 'name avatar' } });

    // Emit real-time update event
    const io = req.app.get('io');
    if (io) {
      io.emit('eod:updated', updatedReport);
    }

    res.status(200).json({ success: true, data: updatedReport });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// @desc    Delete EOD report
// @route   DELETE /api/eod/:id
exports.deleteEOD = async (req, res) => {
  try {
    const report = await EODReport.findById(req.params.id);

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    // Only owner or manager can delete
    if (report.user.toString() !== req.user.id && req.user.role !== 'manager') {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this report' });
    }

    // Delete associated files
    for (const attachment of report.attachments) {
      const filePath = path.join(__dirname, '..', 'uploads', attachment.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    // Delete related reactions and comments
    await Reaction.deleteMany({ eodReport: report._id });
    await Comment.deleteMany({ eodReport: report._id });

    await report.deleteOne();

    res.status(200).json({ success: true, message: 'Report deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Delete attachment from EOD report
// @route   DELETE /api/eod/:id/attachment/:attachmentId
exports.deleteAttachment = async (req, res) => {
  try {
    const report = await EODReport.findById(req.params.id);

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    if (report.user.toString() !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const attachment = report.attachments.id(req.params.attachmentId);
    if (!attachment) {
      return res.status(404).json({ success: false, message: 'Attachment not found' });
    }

    // Delete file from disk
    const filePath = path.join(__dirname, '..', 'uploads', attachment.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    attachment.deleteOne();
    await report.save();

    res.status(200).json({ success: true, message: 'Attachment deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Get EOD dates for calendar (dates that have reports)
// @route   GET /api/eod/calendar/:year/:month
exports.getCalendarDates = async (req, res) => {
  try {
    const { year, month } = req.params;
    const y = Number(year);
    const m = Number(month);
    const startDate = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const endDate = new Date(Date.UTC(y, m - 1, lastDay, 23, 59, 59));

    const query = { date: { $gte: startDate, $lte: endDate } };

    if (req.user.role !== 'manager') {
      query.user = req.user.id;
    }

    const reports = await EODReport.find(query)
      .select('date user status')
      .populate('user', 'name');

    const dateMap = {};
    reports.forEach((r) => {
      const dateKey = r.date.toISOString().split('T')[0];
      if (!dateMap[dateKey]) {
        dateMap[dateKey] = [];
      }
      dateMap[dateKey].push({
        userId: r.user._id,
        userName: r.user.name,
        status: r.status,
        reportId: r._id,
      });
    });

    res.status(200).json({ success: true, data: dateMap });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

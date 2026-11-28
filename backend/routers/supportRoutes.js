import express from 'express';

const router = express.Router();

router.get('/messages', (req, res) => {
  return res.status(200).json({
    success: true,
    messages: [],
    unreadCount: 0
  });
});

export default router;import express from 'express';
import { getChats } from '../controllers/chatController.js';

const router = express.Router();

// GET /api/support/messages
router.get('/messages', async (req, res, next) => {
  try {
    // Option A: If you want it backed by existing chats, pass through to getChats
    return getChats(req, res, next);
  } catch (error) {
    return res.status(200).json({
      success: true,
      messages: [],
      unreadCount: 0
    });
  }
});

export default router;
const express = require('express');
const Review = require('../models/Review');

const router = express.Router();

// GET /api/reviews/summary
router.get('/summary', async (req, res) => {
  try {
    const result = await Review.aggregate([
      {
        $group: {
          _id: null,
          totalReviews: { $sum: 1 },
          averageRating: { $avg: '$rating' },
        },
      },
    ]);

    if (result.length === 0) {
      return res.json({
        totalReviews: 0,
        averageRating: 0,
      });
    }

    res.json({
      totalReviews: result[0].totalReviews,
      averageRating: Math.round(result[0].averageRating * 10) / 10,
    });
  } catch (error) {
    console.error('Error fetching review summary:', error.message);
    res.status(500).json({ message: 'Server error while fetching review summary' });
  }
});

// GET /api/reviews
router.get('/', async (req, res) => {
  try {
    const reviews = await Review.find().sort({ createdAt: -1 });
    res.json(reviews);
  } catch (error) {
    console.error('Error fetching reviews:', error.message);
    res.status(500).json({ message: 'Server error while fetching reviews' });
  }
});

// POST /api/reviews
router.post('/', async (req, res) => {
  try {
    const { name, rating, comment } = req.body;

    if (name === undefined || rating === undefined || comment === undefined) {
      return res.status(400).json({
        message: 'Please provide name, rating, and comment',
      });
    }

    const review = await Review.create({ name, rating, comment });
    res.status(201).json(review);
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({ message: messages.join('. ') });
    }

    console.error('Error creating review:', error.message);
    res.status(500).json({ message: 'Server error while creating review' });
  }
});

module.exports = router;

const express = require('express');
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// GET /api/fields?q=query - List of sports fields (searchable)
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;
    let query = `SELECT f.id, f.name, s.name as sport, f.address, f.created_at 
                 FROM fields f 
                 JOIN sports s ON f.sport_id = s.id`;
    let params = [];

    if (q) {
      query += ' WHERE LOWER(f.name) LIKE LOWER($1) OR LOWER(s.name) LIKE LOWER($1) OR LOWER(f.address) LIKE LOWER($1)';
      params.push(`%${q}%`);
    }

    query += ' ORDER BY f.name';

    const result = await db.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get fields error:', error);
    res.status(500).json({ error: 'Failed to fetch fields' });
  }
});

// GET /api/fields/:id - Field details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await db.query(
      `SELECT f.id, f.name, s.name as sport, f.address, f.created_at 
       FROM fields f 
       JOIN sports s ON f.sport_id = s.id 
       WHERE f.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Field not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get field error:', error);
    res.status(500).json({ error: 'Failed to fetch field' });
  }
});

// GET /api/fields/:id/slots?date=YYYY-MM-DD - Get availability for a specific date
router.get('/:id/slots', async (req, res) => {
  try {
    const { id } = req.params;
    const { date } = req.query;

    if (!date) {
      return res.status(400).json({ error: 'Date parameter is required (YYYY-MM-DD)' });
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }

    // Verify field exists
    const fieldCheck = await db.query('SELECT id FROM fields WHERE id = $1', [id]);
    if (fieldCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Field not found' });
    }

    // Generate standard slots (09:00-21:00, 2-hour intervals) - IN MEMORY, NOT IN DB
    const standardSlots = [
      { start_time: '09:00:00', end_time: '11:00:00' },
      { start_time: '11:00:00', end_time: '13:00:00' },
      { start_time: '13:00:00', end_time: '15:00:00' },
      { start_time: '15:00:00', end_time: '17:00:00' },
      { start_time: '17:00:00', end_time: '19:00:00' },
      { start_time: '19:00:00', end_time: '21:00:00' }
    ];

    // Fetch existing bookings from database
    const bookingsResult = await db.query(
      `SELECT start_time, end_time, id as booking_id, user_id
       FROM bookings
       WHERE field_id = $1 AND booking_date = $2
       ORDER BY start_time`,
      [id, date]
    );

    const bookings = bookingsResult.rows;

    // Merge slots with bookings
    const slots = standardSlots.map(slot => {
      const booking = bookings.find(b => 
        b.start_time === slot.start_time && b.end_time === slot.end_time
      );

      if (booking) {
        return {
          start_time: slot.start_time,
          end_time: slot.end_time,
          is_available: false,
          booking_id: booking.booking_id,
          user_id: booking.user_id
        };
      } else {
        return {
          start_time: slot.start_time,
          end_time: slot.end_time,
          is_available: true,
          booking_id: null,
          user_id: null
        };
      }
    });

    res.json(slots);
  } catch (error) {
    console.error('Get slots error:', error);
    res.status(500).json({ error: 'Failed to fetch slots' });
  }
});

// POST /api/fields/:id/bookings - Book a slot (authenticated)
router.post('/:id/bookings', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { date, start_time, end_time } = req.body;
    const userId = req.user.id;

    // Validation
    if (!date || !start_time || !end_time) {
      return res.status(400).json({ error: 'date, start_time, and end_time are required' });
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }

    // Validate official time slots (09:00-21:00, 2-hour intervals)
    const validSlots = [
      { start: '09:00:00', end: '11:00:00' },
      { start: '11:00:00', end: '13:00:00' },
      { start: '13:00:00', end: '15:00:00' },
      { start: '15:00:00', end: '17:00:00' },
      { start: '17:00:00', end: '19:00:00' },
      { start: '19:00:00', end: '21:00:00' }
    ];

    const isValidSlot = validSlots.some(slot => 
      slot.start === start_time && slot.end === end_time
    );

    if (!isValidSlot) {
      return res.status(400).json({ 
        error: 'Invalid time slot. Must be one of: 09:00-11:00, 11:00-13:00, 13:00-15:00, 15:00-17:00, 17:00-19:00, 19:00-21:00' 
      });
    }

    // Verify field exists
    const fieldCheck = await db.query('SELECT id FROM fields WHERE id = $1', [id]);
    if (fieldCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Field not found' });
    }

    // Check if slot is in the past
    const slotDateTime = new Date(`${date}T${start_time}`);
    if (slotDateTime < new Date()) {
      return res.status(400).json({ error: 'Cannot book past time slots' });
    }

    // Check if slot already booked
    const existingBooking = await db.query(
      `SELECT id FROM bookings 
       WHERE field_id = $1 AND booking_date = $2 AND start_time = $3`,
      [id, date, start_time]
    );

    if (existingBooking.rows.length > 0) {
      return res.status(409).json({ error: 'Time slot already booked' });
    }

    // Create booking
    const result = await db.query(
      `INSERT INTO bookings (user_id, field_id, booking_date, start_time, end_time) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING id, created_at`,
      [userId, id, date, start_time, end_time]
    );

    res.status(201).json({
      message: 'Booking created successfully',
      booking: {
        id: result.rows[0].id,
        field_id: parseInt(id),
        date: date,
        start_time: start_time,
        end_time: end_time,
        user_id: userId,
        created_at: result.rows[0].created_at
      }
    });
  } catch (error) {
    console.error('Create booking error:', error);
    res.status(500).json({ error: 'Failed to create booking' });
  }
});

// DELETE /api/fields/:id/bookings/:bookingId - Cancel a booking (authenticated)
router.delete('/:id/bookings/:bookingId', authenticateToken, async (req, res) => {
  try {
    const { id, bookingId } = req.params;
    const userId = req.user.id;

    // Check if booking exists and belongs to user
    const result = await db.query(
      `SELECT id, user_id, field_id, booking_date, start_time, end_time
       FROM bookings
       WHERE id = $1 AND field_id = $2`,
      [bookingId, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = result.rows[0];

    // Check if user owns the booking
    if (booking.user_id !== userId) {
      return res.status(403).json({ error: 'You can only cancel your own bookings' });
    }

    // Check if booking is in the future
    const slotDateTime = new Date(`${booking.booking_date.toISOString().split('T')[0]}T${booking.start_time}`);
    if (slotDateTime < new Date()) {
      return res.status(400).json({ error: 'Cannot cancel past bookings' });
    }

    // Delete booking
    await db.query('DELETE FROM bookings WHERE id = $1', [bookingId]);

    res.json({ message: 'Booking cancelled successfully' });
  } catch (error) {
    console.error('Delete booking error:', error);
    res.status(500).json({ error: 'Failed to cancel booking' });
  }
});

module.exports = router;

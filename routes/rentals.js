const express = require('express');
const db = require('../database');
const router = express.Router();

// Rent a film to a customer
router.post('/rent', async (req, res) => {
  try {
    const { filmId, customerId, staffId } = req.body;

    // Validate required fields
    if (!filmId || !customerId || !staffId) {
      return res.status(400).json({ error: 'Film ID, Customer ID, and Staff ID are required' });
    }

    // Check if customer exists
    const [customerRows] = await db.execute(
      'SELECT customer_id FROM customer WHERE customer_id = ?',
      [customerId]
    );
    if (customerRows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Check if staff exists
    const [staffRows] = await db.execute(
      'SELECT staff_id FROM staff WHERE staff_id = ?',
      [staffId]
    );
    if (staffRows.length === 0) {
      return res.status(404).json({ error: 'Staff member not found' });
    }

    // Find available inventory for the film
    const [inventoryRows] = await db.execute(`
      SELECT inventory_id 
      FROM inventory 
      WHERE film_id = ? AND inventory_id NOT IN (
        SELECT inventory_id FROM rental WHERE return_date IS NULL
      )
      LIMIT 1
    `, [filmId]);

    if (inventoryRows.length === 0) {
      return res.status(400).json({ error: 'No available copies of this film' });
    }

    const inventoryId = inventoryRows[0].inventory_id;

    // Create rental record
    const [result] = await db.execute(`
      INSERT INTO rental (rental_date, inventory_id, customer_id, staff_id)
      VALUES (NOW(), ?, ?, ?)
    `, [inventoryId, customerId, staffId]);

    res.json({
      message: 'Film rented successfully',
      rentalId: result.insertId,
      inventoryId: inventoryId
    });
  } catch (error) {
    console.error('Error creating rental:', error);
    res.status(500).json({ error: 'Failed to rent film' });
  }
});

// Get rental history for a customer
router.get('/customer/:customerId', async (req, res) => {
  try {
    const customerId = req.params.customerId;

    const [rows] = await db.execute(`
      SELECT 
        r.rental_id,
        r.rental_date,
        r.return_date,
        f.title,
        f.rental_rate,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name
      FROM rental r
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film f ON i.film_id = f.film_id
      JOIN staff s ON r.staff_id = s.staff_id
      WHERE r.customer_id = ?
      ORDER BY r.rental_date DESC
    `, [customerId]);

    res.json(rows);
  } catch (error) {
    console.error('Error fetching rental history:', error);
    res.status(500).json({ error: 'Failed to fetch rental history' });
  }
});

// Return a film
router.put('/return/:rentalId', async (req, res) => {
  try {
    const rentalId = req.params.rentalId;

    // Check if rental exists and is not already returned
    const [rentalRows] = await db.execute(`
      SELECT rental_id, return_date 
      FROM rental 
      WHERE rental_id = ?
    `, [rentalId]);

    if (rentalRows.length === 0) {
      return res.status(404).json({ error: 'Rental not found' });
    }

    if (rentalRows[0].return_date) {
      return res.status(400).json({ error: 'Film already returned' });
    }

    // Update return date
    await db.execute(`
      UPDATE rental 
      SET return_date = NOW() 
      WHERE rental_id = ?
    `, [rentalId]);

    res.json({ message: 'Film returned successfully' });
  } catch (error) {
    console.error('Error returning film:', error);
    res.status(500).json({ error: 'Failed to return film' });
  }
});

// Get available customers for rental
router.get('/customers', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        customer_id,
        first_name,
        last_name,
        email,
        active
      FROM customer 
      WHERE active = 1
      ORDER BY last_name, first_name
    `);

    res.json(rows);
  } catch (error) {
    console.error('Error fetching customers:', error);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Get available staff for rental
router.get('/staff', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        staff_id,
        first_name,
        last_name,
        email
      FROM staff 
      ORDER BY last_name, first_name
    `);

    res.json(rows);
  } catch (error) {
    console.error('Error fetching staff:', error);
    res.status(500).json({ error: 'Failed to fetch staff' });
  }
});

module.exports = router;

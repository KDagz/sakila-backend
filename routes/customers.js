const express = require('express');
const db = require('../database');
const router = express.Router();

// Get all customers with pagination and search
router.get('/', async (req, res) => {
  try {
    const rawPage = parseInt(req.query.page);
    const rawLimit = parseInt(req.query.limit);
    const search = req.query.search || '';
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
    const offset = (page - 1) * limit;

    let whereClause = '';
    let queryParams = [];

    if (search.trim()) {
      const searchTerm = `%${search}%`;
      whereClause = `WHERE c.customer_id LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ?`;
      queryParams = [searchTerm, searchTerm, searchTerm];
    }

    // Get customers with pagination
    const [rows] = await db.execute(`
      SELECT 
        c.customer_id,
        c.first_name,
        c.last_name,
        c.email,
        c.active,
        c.create_date,
        a.address,
        a.district,
        ci.city,
        co.country,
        a.postal_code,
        a.phone
      FROM customer c
      LEFT JOIN address a ON c.address_id = a.address_id
      LEFT JOIN city ci ON a.city_id = ci.city_id
      LEFT JOIN country co ON ci.country_id = co.country_id
      ${whereClause}
      ORDER BY c.last_name, c.first_name
      LIMIT ${limit} OFFSET ${offset}
    `, queryParams);

    // Get total count for pagination
    const [countRows] = await db.execute(`
      SELECT COUNT(*) as total 
      FROM customer c 
      ${whereClause}
    `, queryParams);

    const total = countRows[0].total;

    res.json({
      customers: rows,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching customers:', error);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Get customer by ID with full details
router.get('/:id', async (req, res) => {
  try {
    const customerId = req.params.id;

    // Get customer details
    const [customerRows] = await db.execute(`
      SELECT 
        c.customer_id,
        c.first_name,
        c.last_name,
        c.email,
        c.active,
        c.create_date,
        a.address,
        a.district,
        ci.city,
        co.country,
        a.postal_code,
        a.phone
      FROM customer c
      LEFT JOIN address a ON c.address_id = a.address_id
      LEFT JOIN city ci ON a.city_id = ci.city_id
      LEFT JOIN country co ON ci.country_id = co.country_id
      WHERE c.customer_id = ?
    `, [customerId]);

    if (customerRows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Get rental history
    const [rentalRows] = await db.execute(`
      SELECT 
        r.rental_id,
        r.rental_date,
        r.return_date,
        f.title,
        f.rental_rate,
        CONCAT(s.first_name, ' ', s.last_name) as staff_name,
        CASE 
          WHEN r.return_date IS NULL THEN 'Rented'
          ELSE 'Returned'
        END as status
      FROM rental r
      JOIN inventory i ON r.inventory_id = i.inventory_id
      JOIN film f ON i.film_id = f.film_id
      JOIN staff s ON r.staff_id = s.staff_id
      WHERE r.customer_id = ?
      ORDER BY r.rental_date DESC
    `, [customerId]);

    const customer = customerRows[0];
    customer.rental_history = rentalRows;

    res.json(customer);
  } catch (error) {
    console.error('Error fetching customer details:', error);
    res.status(500).json({ error: 'Failed to fetch customer details' });
  }
});

// Create new customer
router.post('/', async (req, res) => {
  try {
    const {
      first_name,
      last_name,
      email,
      address,
      district,
      city,
      country,
      postal_code,
      phone
    } = req.body;

    // Validate required fields
    if (!first_name || !last_name || !email) {
      return res.status(400).json({ error: 'First name, last name, and email are required' });
    }

    // Start transaction
    await db.execute('START TRANSACTION');

    try {
      // Get or create country
      let [countryRows] = await db.execute('SELECT country_id FROM country WHERE country = ?', [country]);
      let countryId;
      
      if (countryRows.length === 0) {
        const [countryResult] = await db.execute('INSERT INTO country (country) VALUES (?)', [country]);
        countryId = countryResult.insertId;
      } else {
        countryId = countryRows[0].country_id;
      }

      // Get or create city
      let [cityRows] = await db.execute('SELECT city_id FROM city WHERE city = ? AND country_id = ?', [city, countryId]);
      let cityId;
      
      if (cityRows.length === 0) {
        const [cityResult] = await db.execute('INSERT INTO city (city, country_id) VALUES (?, ?)', [city, countryId]);
        cityId = cityResult.insertId;
      } else {
        cityId = cityRows[0].city_id;
      }

      // Create address
      const [addressResult] = await db.execute(`
        INSERT INTO address (address, district, city_id, postal_code, phone)
        VALUES (?, ?, ?, ?, ?)
      `, [address, district, cityId, postal_code, phone]);

      const addressId = addressResult.insertId;

      // Create customer
      const [customerResult] = await db.execute(`
        INSERT INTO customer (store_id, first_name, last_name, email, address_id, active)
        VALUES (1, ?, ?, ?, ?, 1)
      `, [first_name, last_name, email, addressId]);

      await db.execute('COMMIT');

      res.status(201).json({
        message: 'Customer created successfully',
        customer_id: customerResult.insertId
      });
    } catch (error) {
      await db.execute('ROLLBACK');
      throw error;
    }
  } catch (error) {
    console.error('Error creating customer:', error);
    res.status(500).json({ error: 'Failed to create customer' });
  }
});

// Update customer
router.put('/:id', async (req, res) => {
  try {
    const customerId = req.params.id;
    const {
      first_name,
      last_name,
      email,
      address,
      district,
      city,
      country,
      postal_code,
      phone,
      active
    } = req.body;

    // Validate required fields
    if (!first_name || !last_name || !email) {
      return res.status(400).json({ error: 'First name, last name, and email are required' });
    }

    // Check if customer exists
    const [customerRows] = await db.execute('SELECT address_id FROM customer WHERE customer_id = ?', [customerId]);
    if (customerRows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const addressId = customerRows[0].address_id;

    // Start transaction
    await db.execute('START TRANSACTION');

    try {
      // Get or create country
      let [countryRows] = await db.execute('SELECT country_id FROM country WHERE country = ?', [country]);
      let countryId;
      
      if (countryRows.length === 0) {
        const [countryResult] = await db.execute('INSERT INTO country (country) VALUES (?)', [country]);
        countryId = countryResult.insertId;
      } else {
        countryId = countryRows[0].country_id;
      }

      // Get or create city
      let [cityRows] = await db.execute('SELECT city_id FROM city WHERE city = ? AND country_id = ?', [city, countryId]);
      let cityId;
      
      if (cityRows.length === 0) {
        const [cityResult] = await db.execute('INSERT INTO city (city, country_id) VALUES (?, ?)', [city, countryId]);
        cityId = cityResult.insertId;
      } else {
        cityId = cityRows[0].city_id;
      }

      // Update address
      await db.execute(`
        UPDATE address 
        SET address = ?, district = ?, city_id = ?, postal_code = ?, phone = ?
        WHERE address_id = ?
      `, [address, district, cityId, postal_code, phone, addressId]);

      // Update customer
      await db.execute(`
        UPDATE customer 
        SET first_name = ?, last_name = ?, email = ?, active = ?
        WHERE customer_id = ?
      `, [first_name, last_name, email, active ? 1 : 0, customerId]);

      await db.execute('COMMIT');

      res.json({ message: 'Customer updated successfully' });
    } catch (error) {
      await db.execute('ROLLBACK');
      throw error;
    }
  } catch (error) {
    console.error('Error updating customer:', error);
    res.status(500).json({ error: 'Failed to update customer' });
  }
});

// Delete customer
router.delete('/:id', async (req, res) => {
  try {
    const customerId = req.params.id;

    // Check if customer exists
    const [customerRows] = await db.execute('SELECT customer_id FROM customer WHERE customer_id = ?', [customerId]);
    if (customerRows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Check if customer has active rentals
    const [rentalRows] = await db.execute(`
      SELECT COUNT(*) as active_rentals 
      FROM rental 
      WHERE customer_id = ? AND return_date IS NULL
    `, [customerId]);

    if (rentalRows[0].active_rentals > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete customer with active rentals. Please return all rented films first.' 
      });
    }

    // Start transaction
    await db.execute('START TRANSACTION');

    try {
      // Get address_id for cleanup
      const [addressRows] = await db.execute('SELECT address_id FROM customer WHERE customer_id = ?', [customerId]);
      const addressId = addressRows[0].address_id;

      // Delete customer
      await db.execute('DELETE FROM customer WHERE customer_id = ?', [customerId]);

      // Delete address (cascade will handle other related records)
      await db.execute('DELETE FROM address WHERE address_id = ?', [addressId]);

      await db.execute('COMMIT');

      res.json({ message: 'Customer deleted successfully' });
    } catch (error) {
      await db.execute('ROLLBACK');
      throw error;
    }
  } catch (error) {
    console.error('Error deleting customer:', error);
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

module.exports = router;

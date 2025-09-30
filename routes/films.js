const express = require('express');
const db = require('../database');
const router = express.Router();

// Get top 5 rented films
router.get('/top-rented', async (req, res) => {
  try {
    const [rows] = await db.execute(`
      SELECT 
        f.film_id,
        f.title,
        f.description,
        f.release_year,
        f.rating,
        f.rental_rate,
        COUNT(r.rental_id) as rental_count
      FROM film f
      LEFT JOIN inventory i ON f.film_id = i.film_id
      LEFT JOIN rental r ON i.inventory_id = r.inventory_id
      GROUP BY f.film_id, f.title, f.description, f.release_year, f.rating, f.rental_rate
      ORDER BY rental_count DESC
      LIMIT 5
    `);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching top rented films:', error);
    res.status(500).json({ error: 'Failed to fetch top rented films' });
  }
});

// Get film by ID with full details
router.get('/:id', async (req, res) => {
  try {
    const filmId = req.params.id;
    
    // Get film details
    const [filmRows] = await db.execute(`
      SELECT 
        f.*,
        l.name as language,
        GROUP_CONCAT(DISTINCT c.name) as categories,
        GROUP_CONCAT(DISTINCT CONCAT(a.first_name, ' ', a.last_name)) as actors
      FROM film f
      LEFT JOIN language l ON f.language_id = l.language_id
      LEFT JOIN film_category fc ON f.film_id = fc.film_id
      LEFT JOIN category c ON fc.category_id = c.category_id
      LEFT JOIN film_actor fa ON f.film_id = fa.film_id
      LEFT JOIN actor a ON fa.actor_id = a.actor_id
      WHERE f.film_id = ?
      GROUP BY f.film_id
    `, [filmId]);

    if (filmRows.length === 0) {
      return res.status(404).json({ error: 'Film not found' });
    }

    // Get inventory count
    const [inventoryRows] = await db.execute(`
      SELECT COUNT(*) as available_count
      FROM inventory 
      WHERE film_id = ? AND inventory_id NOT IN (
        SELECT inventory_id FROM rental WHERE return_date IS NULL
      )
    `, [filmId]);

    const film = filmRows[0];
    film.available_count = inventoryRows[0].available_count;

    res.json(film);
  } catch (error) {
    console.error('Error fetching film details:', error);
    res.status(500).json({ error: 'Failed to fetch film details' });
  }
});

// Search films by name, actor, or genre
router.get('/search/:query', async (req, res) => {
  try {
    const query = req.params.query;
    const searchTerm = `%${query}%`;

    const [rows] = await db.execute(`
      SELECT DISTINCT
        f.film_id,
        f.title,
        f.description,
        f.release_year,
        f.rating,
        f.rental_rate,
        GROUP_CONCAT(DISTINCT c.name) as categories,
        GROUP_CONCAT(DISTINCT CONCAT(a.first_name, ' ', a.last_name)) as actors
      FROM film f
      LEFT JOIN film_category fc ON f.film_id = fc.film_id
      LEFT JOIN category c ON fc.category_id = c.category_id
      LEFT JOIN film_actor fa ON f.film_id = fa.film_id
      LEFT JOIN actor a ON fa.actor_id = a.actor_id
      WHERE f.title LIKE ? 
         OR f.description LIKE ?
         OR a.first_name LIKE ? 
         OR a.last_name LIKE ?
         OR c.name LIKE ?
      GROUP BY f.film_id, f.title, f.description, f.release_year, f.rating, f.rental_rate
      ORDER BY f.title
    `, [searchTerm, searchTerm, searchTerm, searchTerm, searchTerm]);

    res.json(rows);
  } catch (error) {
    console.error('Error searching films:', error);
    res.status(500).json({ error: 'Failed to search films' });
  }
});

// Get all films with pagination
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    const [rows] = await db.execute(`
      SELECT 
        f.film_id,
        f.title,
        f.description,
        f.release_year,
        f.rating,
        f.rental_rate,
        GROUP_CONCAT(DISTINCT c.name) as categories
      FROM film f
      LEFT JOIN film_category fc ON f.film_id = fc.film_id
      LEFT JOIN category c ON fc.category_id = c.category_id
      GROUP BY f.film_id, f.title, f.description, f.release_year, f.rating, f.rental_rate
      ORDER BY f.title
      LIMIT ? OFFSET ?
    `, [limit, offset]);

    // Get total count
    const [countRows] = await db.execute('SELECT COUNT(*) as total FROM film');
    const total = countRows[0].total;

    res.json({
      films: rows,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching films:', error);
    res.status(500).json({ error: 'Failed to fetch films' });
  }
});

module.exports = router;
